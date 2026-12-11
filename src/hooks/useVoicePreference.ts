import { useCallback, useEffect, useRef, useState } from 'react';
import { AUTO_VOICE } from '../data/voices';
import { getVoicePreference, setVoicePreference } from '../lib/voicePreference';

/**
 * Lựa chọn giọng AI của người dùng (lưu AsyncStorage theo uid/deviceId).
 *
 * `ready=false` khi đang đọc lần đầu — màn gọi nên chờ ready rồi mới start
 * để không mở phiên với sai giọng.
 *
 * Khi scope chưa sẵn sàng (guest chưa load xong deviceId), hook KHÔNG đọc/ghi
 * vào bucket "default" tạm để tránh ghi sai chỗ rồi bị reset khi scope thật
 * xuất hiện.
 */
export function useVoicePreference(scope: string | undefined) {
  const key = scope?.trim() ?? '';
  const [preference, setPreferenceState] = useState<string>(AUTO_VOICE);
  /** Phạm vi đã đọc xong — tự động "chưa ready" khi đổi uid/device. */
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  /** Lựa chọn người dùng bấm khi scope chưa sẵn sàng: sẽ persist khi có key. */
  const pendingRef = useRef<string | null>(null);
  /** Đánh dấu người dùng đã chọn tay — bỏ qua kết quả đọc chậm của lần đầu. */
  const userSelectedRef = useRef(false);

  useEffect(() => {
    // Chưa biết uid/deviceId thật -> chờ, không đọc bucket "default".
    if (!key) return;
    let alive = true;
    // Scope mới: cho phép nạp giá trị đã lưu của scope này.
    userSelectedRef.current = false;
    (async () => {
      const pending = pendingRef.current;
      if (pending !== null) {
        // Người dùng đã chọn trước khi scope resolve: lưu vào scope thật.
        pendingRef.current = null;
        await setVoicePreference(key, pending).catch(() => {});
        if (!alive) return;
        setPreferenceState(pending);
        setLoadedKey(key);
        return;
      }
      const value = await getVoicePreference(key);
      // Người dùng vừa chọn tay trong lúc đang đọc -> không ghi đè lựa chọn đó.
      if (!alive || userSelectedRef.current) return;

      // Di trú lựa chọn cũ từng bị lưu nhầm vào bucket "default" (khi scope
      // chưa resolve) sang scope thật, để không mất lựa chọn đã chọn trước đây.
      let resolved = value;
      if (resolved === AUTO_VOICE && key !== 'default') {
        const legacy = await getVoicePreference('default');
        if (legacy !== AUTO_VOICE) {
          await setVoicePreference(key, legacy).catch(() => {});
          resolved = legacy;
        }
      }
      if (!alive || userSelectedRef.current) return;

      setPreferenceState(resolved);
      setLoadedKey(key);
    })();
    return () => {
      alive = false;
    };
  }, [key]);

  const setPreference = useCallback(
    (value: string) => {
      userSelectedRef.current = true;
      setPreferenceState(value);
      if (!key) {
        // Chưa có scope thật: giữ tạm, sẽ persist khi scope resolve.
        pendingRef.current = value;
        return;
      }
      pendingRef.current = null;
      setLoadedKey(key);
      setVoicePreference(key, value).catch(() => {});
    },
    [key],
  );

  return { preference, setPreference, ready: key !== '' && loadedKey === key };
}
