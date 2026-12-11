import { useCallback, useEffect, useState } from 'react';
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { voiceSampleSource } from '@/data/voices';

export interface VoicePreviewController {
  /** ID giọng đang phát (null nếu không phát). */
  activeId: string | null;
  /** ID giọng đang tải audio. */
  loadingId: string | null;
  isPlaying: (id: string) => boolean;
  isLoading: (id: string) => boolean;
  /** Phát/dừng audio mẫu của một giọng. */
  toggle: (id: string) => void;
  /** Dừng phát (dùng khi đóng sheet / chọn giọng). */
  stop: () => void;
}

/**
 * Phát audio mẫu để nghe thử "chất giọng" trước khi chọn.
 *
 * Audio mẫu là file bundle sẵn (sinh bởi `scripts/gen-voice-samples.mjs`) nên
 * phát offline, không tốn token và không ảnh hưởng phiên gọi AI.
 */
export function useVoicePreview(): VoicePreviewController {
  const player = useAudioPlayer(null);
  const status = useAudioPlayerStatus(player);
  const [activeId, setActiveId] = useState<string | null>(null);

  // iOS: cho phép phát cả khi gạt công tắc im lặng; không trộn với nhạc nền.
  useEffect(() => {
    setAudioModeAsync({ playsInSilentMode: true, interruptionMode: 'doNotMix' }).catch(() => {});
  }, []);

  const stop = useCallback(() => {
    try {
      player.pause();
    } catch {
      // bỏ qua — player có thể đã release
    }
    setActiveId(null);
  }, [player]);

  const toggle = useCallback(
    (id: string) => {
      const source = voiceSampleSource(id);
      if (!source) return;

      if (activeId === id && status.playing) {
        stop();
        return;
      }

      try {
        player.replace(source);
        player.play();
        setActiveId(id);
      } catch (e) {
        console.warn('[useVoicePreview] không phát được mẫu:', e);
        setActiveId(null);
      }
    },
    [activeId, player, status.playing, stop],
  );

  // Khi phát xong, status.playing tự chuyển false nên nút trở lại "nghe thử";
  // không cần setState trong effect (tránh cascading render).

  const isPlaying = useCallback(
    (id: string) => activeId === id && status.playing,
    [activeId, status.playing],
  );

  const isLoading = useCallback(
    (id: string) => activeId === id && !status.isLoaded,
    [activeId, status.isLoaded],
  );

  return {
    activeId,
    loadingId: activeId && !status.isLoaded ? activeId : null,
    isPlaying,
    isLoading,
    toggle,
    stop,
  };
}
