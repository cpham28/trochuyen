import { useCallback, useEffect, useState } from 'react';
import { AUTO_VOICE } from '../data/voices';
import { getVoicePreference, setVoicePreference } from '../lib/voicePreference';

/**
 * Lựa chọn giọng AI của người dùng (lưu AsyncStorage theo uid/deviceId).
 *
 * `ready=false` khi đang đọc lần đầu — màn gọi nên chờ ready rồi mới start
 * để không mở phiên với sai giọng.
 */
export function useVoicePreference(scope: string | undefined) {
  const key = scope?.trim() || 'default';
  const [preference, setPreferenceState] = useState<string>(AUTO_VOICE);
  /** Phạm vi đã đọc xong — tự động "chưa ready" khi đổi uid/device. */
  const [loadedKey, setLoadedKey] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    getVoicePreference(scope).then((value) => {
      if (!alive) return;
      setPreferenceState(value);
      setLoadedKey(key);
    });
    return () => {
      alive = false;
    };
  }, [scope, key]);

  const setPreference = useCallback(
    (value: string) => {
      setPreferenceState(value);
      setLoadedKey(key);
      setVoicePreference(scope, value).catch(() => {});
    },
    [scope, key],
  );

  return { preference, setPreference, ready: loadedKey === key };
}
