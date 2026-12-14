import { useState, useEffect, useRef, useCallback } from 'react';
import { httpsCallable } from 'firebase/functions';
import { createAudioPlayer } from 'expo-audio';
import { AiAudioPlayer } from '../lib/aiAudioPlayer';
import { GeminiLiveClient } from '../lib/geminiLive';
import { startAiAudioSession, stopAiAudioSession } from '../lib/audioSession';
import { useMicStream } from './useMicStream';
import { getDeviceId, recordGuestCall, getGuestRemainingCalls } from '../lib/guestSession';
import { createAiCall, appendTranscript, endCall } from '../lib/callsService';
import { requestAiToken, AiBackendError } from '../lib/aiBackend';
import {
  GEMINI_LIVE_MODEL,
  DEFAULT_AI_VOICE,
  AI_LANGUAGE_CODE,
  AI_SPEAKING_STYLE,
  AI_NEUTRAL_SPEAKING_STYLE,
  DEV_GEMINI_API_KEY,
  HAS_DEV_GEMINI_KEY,
  HAS_AI_BACKEND,
} from '../lib/config';
import { firebaseReady, functions } from '../lib/firebase';
import { loadUserMemory, memoryToPrompt } from '../lib/memoryService';
import { getNoSaveTranscript } from '../lib/privacySettings';
import { voiceSampleSource, type VoiceProfile } from '../data/voices';
import { buildGreetingPrompt, pickGreeting } from '../data/greetings';
import type { Topic, UserProfile } from '../types';

export type AiCallPhase = 'idle' | 'connecting' | 'connected' | 'error' | 'ended';

interface UseAiCallParams {
  topic: Topic;
  user: UserProfile | null; // null = guest
  /** Giọng đã chọn cho phiên gọi này (mặc định theo chủ đề). */
  voiceProfile?: VoiceProfile | null;
  /** Bật giọng truyền cảm (mặc định true). */
  emotionVoiceEnabled?: boolean;
}

/** Hội thoại mô phỏng khi chạy chế độ demo (chưa cấu hình backend). */
const MOCK_AI_LINES = [
  'Nghe bạn kể vậy, mình thấy chuyện này thật không dễ dàng chút nào.',
  'Bạn cứ kể thêm cho mình nghe, mình đang lắng nghe đây.',
  'Mình hiểu cảm giác đó. Ai từng trải qua cũng thấy mệt mỏi mà.',
  'Còn điều gì khiến bạn bận tâm không? Mình sẵn sàng nghe thêm.',
  'Cảm ơn bạn đã tin tưởng chia sẻ. Hẹn gặp bạn lần sau nhé!',
];

/**
 * Hook quản lý trọn vẹn một cuộc gọi AI:
 * - Xin ephemeral token qua Cloud Function `issueAiToken` (không nhúng API key)
 * - Kết nối WebSocket Gemini Live, stream mic → AI, phát audio AI → loa
 * - Transcript realtime, giới hạn guest (client + server)
 * - Khi chưa cấu hình Firebase: chạy phiên demo mô phỏng để thử UI
 */
export function useAiCall({ topic, user, voiceProfile, emotionVoiceEnabled = true }: UseAiCallParams) {
  const [phase, setPhase] = useState<AiCallPhase>('idle');
  const [error, setError] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [aiSpeaking, setAiSpeaking] = useState(false);
  /** AI đang ở lượt mở lời đầu tiên (để UI hiện "AI đang chào…"). */
  const [greeting, setGreeting] = useState(false);
  const [callId, setCallId] = useState<string | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [limitReached, setLimitReached] = useState(false);
  const [transcripts, setTranscripts] = useState<{ from: 'client' | 'ai'; text: string }[]>([]);
  const clientRef = useRef<GeminiLiveClient | null>(null);
  const playerRef = useRef<AiAudioPlayer | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const transcriptBufferRef = useRef<{ client: string; ai: string }>({ client: '', ai: '' });
  const callIdRef = useRef<string | null>(null);
  const autoRetriedRef = useRef(false);
  const guestRecordedRef = useRef(false);
  /** Đánh dấu AI vừa kết thúc lượt để transcript kế tiếp mở bong bóng mới. */
  const aiTurnClosedRef = useRef(false);
  const noSaveRef = useRef(false);
  const startRef = useRef<((resume?: boolean) => Promise<void>) | null>(null);
  const phaseRef = useRef<AiCallPhase>('idle');
  const mockTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  /** Đã gửi prompt mở lời trong phiên này chưa (tránh chào lặp khi reconnect). */
  const greetedRef = useRef(false);
  const greetingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const openingPlayerRef = useRef<ReturnType<typeof createAudioPlayer> | null>(null);

  const demoMode = !firebaseReady && !HAS_DEV_GEMINI_KEY;
  // Dev live: chưa có Firebase nhưng có EXPO_PUBLIC_GEMINI_API_KEY → gọi thẳng Gemini.
  const devLive = !firebaseReady && HAS_DEV_GEMINI_KEY;
  const guest = !user;

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  // Đồng hồ đếm giờ (chỉ chạy khi đã kết nối)
  useEffect(() => {
    if (phase === 'connected') {
      timerRef.current = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    } else {
      if (timerRef.current) clearInterval(timerRef.current);
      timerRef.current = null;
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [phase]);

  // Flush transcript định kỳ vào Firestore (chỉ khi đã cấu hình)
  const flushTranscript = useCallback(async () => {
    const buf = transcriptBufferRef.current;
    const cid = callIdRef.current;
    if (!cid || !firebaseReady || noSaveRef.current) return;
    if (!buf.client && !buf.ai) return;
    const lines: { from: 'client' | 'ai'; text: string; at: number }[] = [];
    if (buf.client) lines.push({ from: 'client', text: buf.client, at: Date.now() });
    if (buf.ai) lines.push({ from: 'ai', text: buf.ai, at: Date.now() });
    transcriptBufferRef.current = { client: '', ai: '' };
    await Promise.all(lines.map((line) => appendTranscript(cid, line).catch(() => {})));
  }, []);

  useEffect(() => {
    const flusher = setInterval(() => {
      // Chỉ flush khi đang trong cuộc gọi để tránh request thừa
      if (phaseRef.current === 'connected' && callIdRef.current) {
        flushTranscript().catch(() => {});
      }
    }, 5000);
    return () => clearInterval(flusher);
  }, [flushTranscript]);

  const { start: startMic, stop: stopMic } = useMicStream((buffer, sampleRate) => {
    clientRef.current?.sendAudioChunk(buffer, sampleRate);
  });

  const clearMockTimers = useCallback(() => {
    for (const t of mockTimersRef.current) clearTimeout(t);
    mockTimersRef.current = [];
  }, []);

  /** Kết thúc trạng thái "AI đang chào" (xóa timer an toàn nếu còn). */
  const stopGreeting = useCallback(() => {
    if (greetingTimerRef.current) clearTimeout(greetingTimerRef.current);
    greetingTimerRef.current = null;
    setGreeting(false);
  }, []);

  const teardown = useCallback(() => {
    clearMockTimers();
    stopGreeting();
    const opening = openingPlayerRef.current;
    openingPlayerRef.current = null;
    if (opening) {
      try {
        opening.pause();
        opening.remove();
      } catch {
        // ignore
      }
    }
    stopMic();
    clientRef.current?.close();
    clientRef.current = null;
    playerRef.current?.dispose();
    playerRef.current = null;
  }, [stopMic, clearMockTimers, stopGreeting]);

  useEffect(
    () => () => {
      teardown();
      stopAiAudioSession().catch(() => {});
    },
    [teardown],
  );

  /** Phiên demo: mô phỏng AI nói để trải nghiệm UI khi chưa có backend. */
  const runMockSession = useCallback(() => {
    setPhase('connecting');
    const later = (ms: number, fn: () => void) => {
      mockTimersRef.current.push(setTimeout(fn, ms));
    };
    later(900, () => {
      setPhase('connected');
      let index = 0;
      const pushLine = () => {
        const text =
          index === 0
            ? pickGreeting(topic.id, user?.displayName)
            : MOCK_AI_LINES[(index - 1) % MOCK_AI_LINES.length];
        index += 1;
        setTranscripts((prev) => [...prev, { from: 'ai', text }]);
        setAiSpeaking(true);
        later(2600, () => setAiSpeaking(false));
        later(5200, pushLine);
      };
      later(1200, pushLine);
    });
  }, [topic.id, user?.displayName]);

  const start = useCallback(async (resumeRequested: boolean = false) => {
    setError(null);
    setLimitReached(false);
    const resume = resumeRequested || !!callIdRef.current;
    autoRetriedRef.current = false;
    teardown();
    if (!resume) {
      setElapsedSec(0);
      aiTurnClosedRef.current = false;
      greetedRef.current = false;
      setGreeting(false);
      noSaveRef.current = await getNoSaveTranscript().catch(() => false);
    }
    setPhase('connecting');
    if (!resume) setTranscripts([]);

    // Giới hạn guest (đếm client; server đếm lại khi cấp token) — bỏ qua khi reconnect
    // hoặc khi chạy dev-live (chưa có backend để đếm).
    if (guest && !resume && !devLive) {
      const remaining = await getGuestRemainingCalls();
      if (remaining <= 0) {
        setLimitReached(true);
        setPhase('error');
        setError('Bạn đã dùng hết lượt gọi AI miễn phí hôm nay. Đăng ký để tiếp tục!');
        return;
      }
    }

    // ---- Chế độ demo: chưa cấu hình backend và cũng không có API key dev ----
    if (demoMode) {
      if (guest && !guestRecordedRef.current) {
        await recordGuestCall();
        guestRecordedRef.current = true;
      }
      runMockSession();
      return;
    }

    // Bật audio session dùng chung cho thu mic + phát giọng AI (AEC, loa ngoài).
    await startAiAudioSession();

    // Phát mẫu giọng local (chất lượng y như file mẫu) làm câu mở đầu.
    // Chỉ ở phiên mới (không phải reconnect) và khi có mẫu.
    let localGreetingPlayed = false;
    if (!resume) {
      const sample = voiceSampleSource(voiceProfile?.id);
      if (sample) {
        try {
          const opening = createAudioPlayer(sample);
          openingPlayerRef.current = opening as any;
          opening.play();
          localGreetingPlayed = true;
          // Chờ mẫu phát xong (tối đa 6s) rồi dọn player.
          await new Promise<void>((resolve) => {
            const done = () => {
              openingPlayerRef.current = null;
              try {
                opening.remove();
              } catch {
                // ignore
              }
              resolve();
            };
            const timeout = setTimeout(done, 6000);
            try {
              const sub = (opening as any).addListener?.('playbackStatusUpdate', (status: any) => {
                if (status?.didJustFinish || (status?.isLoaded && !status?.playing && (status?.currentTime ?? 0) > 0)) {
                  clearTimeout(timeout);
                  try {
                    sub?.remove?.();
                  } catch {
                    // ignore
                  }
                  done();
                }
              });
            } catch {
              // dùng timeout
            }
          });
        } catch (e) {
          console.warn('[useAiCall] không phát được mẫu mở đầu:', e);
          localGreetingPlayed = false;
        }
      }
    }

    // Nếu người dùng đã kết thúc trong lúc phát mẫu mở đầu thì dừng.
    if (phaseRef.current === 'ended' || phaseRef.current === 'idle') return;

    // ---- Token: dev-live dùng API key trực tiếp, production xin ephemeral token ----
    let token = '';
    if (devLive) {
      token = DEV_GEMINI_API_KEY;
    } else if (HAS_AI_BACKEND) {
      // Backend riêng (Cloudflare Worker) — không phụ thuộc Cloud Functions.
      try {
        const deviceId = guest ? await getDeviceId() : undefined;
        const result = await requestAiToken({ topicId: topic.id, guest, deviceId });
        token = result.token;
      } catch (e) {
        const code = e instanceof AiBackendError ? e.code : '';
        if (code === 'resource-exhausted') {
          setLimitReached(true);
          setError('Bạn đã dùng hết lượt gọi AI miễn phí hôm nay. Đăng ký để tiếp tục!');
        } else if (code === 'unauthenticated' || code === 'failed-precondition') {
          setError('Không gọi được hệ thống AI. Vui lòng thử lại sau.');
        } else if (code === 'upstream') {
          setError('AI đang quá tải hoặc tạm hết quota. Thử lại sau ít phút.');
        } else if (!(e instanceof AiBackendError)) {
          setError('Không kết nối được máy chủ AI. Kiểm tra mạng rồi thử lại.');
        } else {
          setError('Không lấy được token AI. Thử lại sau.');
        }
        setPhase('error');
        return;
      }
    } else {
      try {
        const deviceId = guest ? await getDeviceId() : undefined;
        const issueToken = httpsCallable(functions()!, 'issueAiToken');
        const result = await issueToken({ topicId: topic.id, guest, deviceId });
        token = (result.data as { token: string }).token;
      } catch (e) {
        const code = (e as { code?: string })?.code ?? '';
        if (code.includes('resource-exhausted')) {
          setLimitReached(true);
          setError('Bạn đã dùng hết lượt gọi AI miễn phí hôm nay. Đăng ký để tiếp tục!');
        } else if (code.includes('permission-denied')) {
          setError('Không gọi được hệ thống AI. Kiểm tra Cloud Functions đã deploy chưa.');
        } else {
          setError('Bản cập nhật thiếu cấu hình AI backend. Hãy cập nhật ứng dụng.');
        }
        setPhase('error');
        return;
      }
    }

    // ---- Tạo document cuộc gọi (lưu lịch sử) — chỉ member/VIP; guest không persist (rules); reconnect giữ nguyên callId ----
    if (!guest && !resume && firebaseReady) {
      try {
        const clientId = user?.uid ?? (await getDeviceId());
        const id = await createAiCall({
          clientId,
          clientName: user?.displayName ?? 'Khách',
          clientVip: user?.vip ?? false,
          guest,
          topicId: topic.id,
        });
        callIdRef.current = id;
        setCallId(id);
      } catch {
        // Firestore lỗi vẫn cho phép gọi tiếp
      }
    }
    if (guest && !guestRecordedRef.current && firebaseReady) {
      await recordGuestCall();
      guestRecordedRef.current = true;
    }

    // ---- Kết nối Gemini Live ----
    const player = new AiAudioPlayer(setAiSpeaking);
    playerRef.current = player;

    const speakingStyle = emotionVoiceEnabled
      ? (topic.aiSpeakingStyle?.trim() || AI_SPEAKING_STYLE)
      : AI_NEUTRAL_SPEAKING_STYLE;
    let memoryPrompt = '';
    if (user?.uid && firebaseReady) {
      try {
        const memory = await loadUserMemory(user.uid);
        memoryPrompt = memoryToPrompt(memory);
      } catch {
        // ignore memory load errors
      }
    }
    const client = new GeminiLiveClient(
      {
        token: devLive ? '' : token,
        apiKey: devLive ? token : undefined,
        systemInstruction: `${topic.aiPersona}\n\n${speakingStyle}${memoryPrompt}`,
        voiceName: voiceProfile?.geminiVoiceName || topic.aiVoice || DEFAULT_AI_VOICE,
        languageCode: AI_LANGUAGE_CODE,
        events: {
          onReady: () => {
            setPhase('connected');
            // AI chủ động mở lời hỏi thăm trước — chỉ gửi một lần mỗi phiên.
            if (!greetedRef.current) {
              greetedRef.current = true;
              if (localGreetingPlayed) {
                // Đã phát câu chào bằng mẫu local (chất lượng mẫu) -> không để Gemini chào lại.
                stopGreeting();
              } else {
                setGreeting(true);
                if (greetingTimerRef.current) clearTimeout(greetingTimerRef.current);
                greetingTimerRef.current = setTimeout(() => {
                  greetingTimerRef.current = null;
                  setGreeting(false);
                }, 15000);
                clientRef.current?.sendUserText(
                  buildGreetingPrompt(topic, user?.displayName, { emotional: emotionVoiceEnabled }),
                );
              }
            }
            startMic().then((ok) => {
              if (!ok) {
                setError('Không truy cập được micro. Kiểm tra quyền micro cho app.');
              }
            });
          },
          onAudio: (b64) => playerRef.current?.enqueue(b64),
          onInterrupted: () => {
            playerRef.current?.clear();
            aiTurnClosedRef.current = true;
            stopGreeting();
          },
          onTurnComplete: () => {
            aiTurnClosedRef.current = true;
            stopGreeting();
          },
          onOutputTranscript: (text) => {
            transcriptBufferRef.current.ai += text;
            // Sau khi AI kết thúc lượt trước, transcript mới phải mở bong bóng mới
            // thay vì nối vào câu cũ.
            const startNewBubble = aiTurnClosedRef.current;
            aiTurnClosedRef.current = false;
            setTranscripts((prev) => {
              const last = prev[prev.length - 1];
              if (!startNewBubble && last?.from === 'ai') {
                return [...prev.slice(0, -1), { from: 'ai', text: last.text + text }];
              }
              return [...prev, { from: 'ai', text }];
            });
          },
          onInputTranscript: (text) => {
            transcriptBufferRef.current.client += text;
            setTranscripts((prev) => {
              const last = prev[prev.length - 1];
              if (last?.from === 'client') {
                return [...prev.slice(0, -1), { from: 'client', text: last.text + text }];
              }
              return [...prev, { from: 'client', text }];
            });
          },
          onError: (msg) => {
            stopGreeting();
            setError(msg);
            setPhase('error');
          },
          onClose: () => {
            if (phaseRef.current === 'connected' || phaseRef.current === 'connecting') {
              // Tự thử kết nối lại 1 lần khi mất kết nối giữa chừng
              if (!autoRetriedRef.current) {
                autoRetriedRef.current = true;
                setPhase('connecting');
                setTimeout(() => {
                  startRef.current?.(true).catch(() => setPhase('ended'));
                }, 1500);
                return;
              }
              setPhase('ended');
            }
          },
        },
      },
      GEMINI_LIVE_MODEL,
    );
    clientRef.current = client;
    client.connect();
  }, [guest, demoMode, devLive, topic, user, voiceProfile, emotionVoiceEnabled, runMockSession, startMic, teardown, stopGreeting]);

  useEffect(() => {
    startRef.current = start;
  }, [start]);

  const hangUp = useCallback(async () => {
    const cid = callIdRef.current;
    callIdRef.current = null;
    guestRecordedRef.current = false;
    autoRetriedRef.current = false;
    // Flush transcript còn lại trước khi kết thúc để không mất dữ liệu
    await flushTranscript().catch(() => {});
    teardown();
    await stopAiAudioSession();
    setPhase('ended');
    if (cid && firebaseReady) {
      try {
        await endCall(cid, user?.uid ?? 'guest');
      } catch {
        // ignore
      }
    }
  }, [teardown, user, flushTranscript]);

  const toggleMute = useCallback(() => {
    setMuted((m) => {
      const next = !m;
      if (next) {
        stopMic();
        clientRef.current?.sendAudioStreamEnd();
      } else {
        startMic().catch(() => {});
      }
      return next;
    });
  }, [startMic, stopMic]);

  return {
    phase,
    error,
    muted,
    aiSpeaking,
    greeting,
    callId,
    elapsedSec,
    limitReached,
    transcripts,
    demoMode,
    devLive,
    start,
    hangUp,
    toggleMute,
  };
}
