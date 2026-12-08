import { useState, useEffect, useRef, useCallback } from 'react';
import { httpsCallable } from 'firebase/functions';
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
  DEV_GEMINI_API_KEY,
  HAS_DEV_GEMINI_KEY,
  HAS_AI_BACKEND,
} from '../lib/config';
import { firebaseReady, functions } from '../lib/firebase';
import type { Topic, UserProfile } from '../types';

export type AiCallPhase = 'idle' | 'connecting' | 'connected' | 'error' | 'ended';

interface UseAiCallParams {
  topic: Topic;
  user: UserProfile | null; // null = guest
}

/** Hội thoại mô phỏng khi chạy chế độ demo (chưa cấu hình backend). */
/** Prompt nội bộ để AI chủ động mở lời (không hiển thị cho người dùng). */
function buildGreetingPrompt(topic: Topic): string {
  return `Bạn đang bắt đầu một cuộc gọi thoại. Hãy mở lời trước như một người thật đang gặp người dùng, đúng cảm xúc và tính cách của chủ đề "${topic.name}". Chào tự nhiên, linh hoạt (có thể hỏi thăm hoặc chia sẻ một câu cảm nhận), không dùng câu mẫu sáo rỗng, không giới thiệu dài. Chỉ 1-2 câu ngắn rồi để người dùng đáp lại.`;
}

function buildMockGreeting(topic: Topic): string {
  const byId: Record<string, string> = {
    vui: 'Ê chào bạn! Nay có chuyện gì vui kể mình nghe với, mình đang hóng đây.',
    buon: 'Chào bạn... mình ở đây với bạn. Hôm nay lòng bạn đang nặng chuyện gì vậy?',
    'tinh-yeu': 'Chào bạn nha. Dạo này chuyện trái tim sao rồi, kể mình nghe với.',
    'gia-dinh': 'Chào bạn, mình đây. Dạo này chuyện ở nhà có điều gì làm bạn để tâm không?',
    'tu-van-tinh-cam': 'Chào bạn, mình ở đây cùng bạn. Bạn đang vướng chuyện gì, cứ nói từ từ nhé.',
    'nghe-nghiep': 'Chào bạn. Chuyện công việc dạo này thế nào, có gì đang khiến bạn suy nghĩ không?',
    'hoc-tap': 'Chào bạn! Dạo này việc học thế nào, có gì làm bạn áp lực không?',
    'suc-khoe': 'Chào bạn. Dạo này cơ thể và tinh thần bạn thấy sao rồi?',
  };
  return byId[topic.id] ?? `Chào bạn, mình đang ở đây. Có điều gì về ${topic.name.toLowerCase()} bạn muốn chia sẻ không?`;
}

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
export function useAiCall({ topic, user }: UseAiCallParams) {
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
  const startRef = useRef<((resume?: boolean) => Promise<void>) | null>(null);
  const phaseRef = useRef<AiCallPhase>('idle');
  const mockTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  /** Đã gửi prompt mở lời trong phiên này chưa (tránh chào lặp khi reconnect). */
  const greetedRef = useRef(false);
  const greetingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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
    if (!cid || !firebaseReady) return;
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
        const text = index === 0 ? buildMockGreeting(topic) : MOCK_AI_LINES[(index - 1) % MOCK_AI_LINES.length];
        index += 1;
        setTranscripts((prev) => [...prev, { from: 'ai', text }]);
        setAiSpeaking(true);
        later(2600, () => setAiSpeaking(false));
        later(5200, pushLine);
      };
      later(1200, pushLine);
    });
  }, []);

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
          setError('Không lấy được token AI. Thử lại sau.');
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

    const speakingStyle = topic.aiSpeakingStyle?.trim() || AI_SPEAKING_STYLE;
    const client = new GeminiLiveClient(
      {
        token: devLive ? '' : token,
        apiKey: devLive ? token : undefined,
        systemInstruction: `${topic.aiPersona}\n\n${speakingStyle}`,
        voiceName: topic.aiVoice || DEFAULT_AI_VOICE,
        languageCode: AI_LANGUAGE_CODE,
        events: {
          onReady: () => {
            setPhase('connected');
            // AI chủ động mở lời hỏi thăm trước — chỉ gửi một lần mỗi phiên.
            if (!greetedRef.current) {
              greetedRef.current = true;
              setGreeting(true);
              if (greetingTimerRef.current) clearTimeout(greetingTimerRef.current);
              greetingTimerRef.current = setTimeout(() => {
                greetingTimerRef.current = null;
                setGreeting(false);
              }, 15000);
              clientRef.current?.sendUserText(buildGreetingPrompt(topic));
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
  }, [guest, demoMode, devLive, topic, user, runMockSession, startMic, teardown, stopGreeting]);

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
