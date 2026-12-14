import { useCallback, useEffect, useRef, useState } from 'react';
import { getEmotionVoiceEnabled, setEmotionVoiceEnabled } from '../lib/emotionVoicePreference';

/**
 * Lựa chọn "giọng cảm xúc" của người dùng (lưu AsyncStorage theo uid/deviceId).
 *
 * - true  (mặc định): AI nói truyền cảm, nhấn nhá tự nhiên theo chủ đề.
 * - false: AI nói bình tĩnh, đều và trung tính hơn (vẫn ấm, không robot).
 *
 * `ready=false` khi đang đọc lần đầu — màn gọi nên chờ ready rồi mới start
 * để không mở phiên với sai cấu hình.
 */
export function useEmotionVoicePreference(scope: string | undefined) {
  const key = scope?.trim() ?? '';
  const [enabled, setEnabledState] = useState<boolean>(true);
  /** Phạm vi đã đọc xong — tự động "chưa ready" khi đổi uid/device. */
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  /** Lựa chọn người dùng bấm khi scope chưa sẵn sàng: sẽ persist khi có key. */
  const pendingRef = useRef<boolean | null>(null);
  /** Đánh dấu người dùng đã chọn tay — bỏ qua kết quả đọc chậm của lần đầu. */
  const userSelectedRef = useRef(false);

  useEffect(() => {
    // Chưa biết uid/deviceId thật -> chờ, không đọc bucket "default".
    if (!key) return;
    let alive = true;
    userSelectedRef.current = false;
    (async () => {
      const pending = pendingRef.current;
      if (pending !== null) {
        pendingRef.current = null;
        await setEmotionVoiceEnabled(key, pending).catch(() => {});
        if (!alive) return;
        setEnabledState(pending);
        setLoadedKey(key);
        return;
      }
      const value = await getEmotionVoiceEnabled(key);
      // Người dùng vừa chọn tay trong lúc đang đọc -> không ghi đè lựa chọn đó.
      if (!alive || userSelectedRef.current) return;
      setEnabledState(value);
      setLoadedKey(key);
    })();
    return () => {
      alive = false;
    };
  }, [key]);

  const setEnabled = useCallback(
    (value: boolean) => {
      userSelectedRef.current = true;
      setEnabledState(value);
      if (!key) {
        // Chưa có scope thật: giữ tạm, sẽ persist khi scope resolve.
        pendingRef.current = value;
        return;
      }
      pendingRef.current = null;
      setLoadedKey(key);
      setEmotionVoiceEnabled(key, value).catch(() => {});
    },
    [key],
  );

  return { emotionVoiceEnabled: enabled, setEmotionVoiceEnabled: setEnabled, ready: key !== '' && loadedKey === key };
}
