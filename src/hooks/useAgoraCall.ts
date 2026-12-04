import { useCallback, useEffect, useRef, useState } from 'react';
import { createAgoraRtcEngine, type IRtcEngine, type RtcConnection } from 'react-native-agora';
import { requestAgoraToken } from '@/lib/aiBackend';
import { HAS_AI_BACKEND } from '@/lib/config';

/**
 * Hook gọi audio realtime giữa client và care agent bằng Agora RTC.
 *
 * Lưu ý kiến trúc: token Agora phải được cấp từ server (Cloud Function
 * `issueAgoraToken`) — không nhúng App Certificate vào app.
 * Khi chưa cấu hình Agora, hook chạy ở chế độ UI-demo (không audio thật).
 */
export function useAgoraCall(params: {
  callId: string;
  channelId: string;
  isAgent: boolean;
  onEnded?: () => void;
}) {
  const { channelId, onEnded } = params;
  const engineRef = useRef<IRtcEngine | null>(null);
  const [joined, setJoined] = useState(false);
  const [remoteJoined, setRemoteJoined] = useState(false);
  const [muted, setMuted] = useState(false);
  const [speakerOn, setSpeakerOn] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);

  useEffect(() => {
    const t = joined ? setInterval(() => setElapsedSec((s) => s + 1), 1000) : null;
    return () => {
      if (t) clearInterval(t);
    };
  }, [joined]);

  const teardown = useCallback(() => {
    try {
      engineRef.current?.leaveChannel();
      engineRef.current?.release();
    } catch {
      // ignore
    }
    engineRef.current = null;
    setJoined(false);
    setRemoteJoined(false);
  }, []);

  useEffect(() => teardown, [teardown]);

  /** Lấy cấu hình Agora (appId + token) từ backend. */
  const fetchAgoraConfig = useCallback(async (): Promise<{ appId: string; token: string; uid: number } | null> => {
    try {
      // Backend riêng (Cloudflare Worker) — ưu tiên khi đã cấu hình.
      if (HAS_AI_BACKEND) {
        return await requestAgoraToken(channelId);
      }
      const { httpsCallable } = await import('firebase/functions');
      const { functions, firebaseReady: ready } = await import('@/lib/firebase');
      if (!ready || !functions()) return null;
      const fn = httpsCallable(functions()!, 'issueAgoraToken');
      const res = await fn({ channel: channelId });
      return res.data as { appId: string; token: string; uid: number };
    } catch {
      return null;
    }
  }, [channelId]);

  const join = useCallback(async () => {
    setError(null);
    const config = await fetchAgoraConfig();
    if (!config) {
      setError('Chưa cấu hình Agora — cuộc gọi chỉ chạy ở chế độ demo.');
      setJoined(true); // vẫn cho UI demo
      return;
    }
    const engine = createAgoraRtcEngine();
    engineRef.current = engine;
    engine.initialize({ appId: config.appId });
    engine.enableAudio();
    // 2 chiều nói chuyện = profile communication
    engine.setChannelProfile(0); // CHANNEL_PROFILE_COMMUNICATION
    engine.addListener('onJoinChannelSuccess', (_connection: RtcConnection, _elapsed: number) => {
      setJoined(true);
    });
    engine.addListener('onUserJoined', (_connection: RtcConnection, _uid: number, _elapsed: number) => {
      setRemoteJoined(true);
    });
    engine.addListener('onUserOffline', (_connection: RtcConnection, _uid: number, _reason: number) => {
      setRemoteJoined(false);
      onEnded?.();
    });
    engine.addListener('onError', (_err: number, msg: string) => {
      setError('Lỗi cuộc gọi: ' + msg);
    });
    engine.joinChannel(config.token, channelId, config.uid ?? 0, { autoSubscribeAudio: true });
  }, [channelId, onEnded, fetchAgoraConfig]);

  const toggleMute = useCallback(() => {
    const next = !muted;
    engineRef.current?.muteLocalAudioStream(next);
    setMuted(next);
  }, [muted]);

  const toggleSpeaker = useCallback(() => {
    const next = !speakerOn;
    engineRef.current?.setEnableSpeakerphone(next);
    setSpeakerOn(next);
  }, [speakerOn]);

  const leave = useCallback(() => {
    teardown();
    onEnded?.();
  }, [teardown, onEnded]);

  return {
    joined,
    remoteJoined,
    muted,
    speakerOn,
    error,
    elapsedSec,
    join,
    leave,
    toggleMute,
    toggleSpeaker,
  };
}
