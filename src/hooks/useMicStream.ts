import { useAudioStream, requestRecordingPermissionsAsync } from 'expo-audio';
import { useCallback, useEffect, useRef } from 'react';

/**
 * Hook bắt audio mic realtime (PCM int16 16kHz mono) và gửi lên Gemini Live.
 *
 * expo-audio SDK 58: `useAudioStream(options)` trả về `{ stream, isStreaming }`.
 * Gọi `start()` sau khi xin quyền ghi âm; các buffer PCM đến qua `onBuffer`
 * (AudioStreamBuffer: { data: ArrayBuffer, sampleRate, channels }).
 */
export function useMicStream(
  onChunk: (buffer: ArrayBuffer) => void,
): {
  start: () => Promise<boolean>;
  stop: () => void;
  isStreaming: boolean;
} {
  // Giữ callback mới nhất trong ref — cập nhật qua effect, không ghi ref khi render
  const chunkRef = useRef(onChunk);
  useEffect(() => {
    chunkRef.current = onChunk;
  }, [onChunk]);

  const { stream, isStreaming } = useAudioStream({
    sampleRate: 16000,
    channels: 1,
    encoding: 'int16',
    onBuffer: (buffer) => {
      // buffer.data: PCM16 little-endian mono — gửi thẳng cho Gemini
      chunkRef.current(buffer.data);
    },
  });

  // Giữ stream trong ref để start/stop có identity ổn định (không phụ thuộc render)
  const streamRef = useRef(stream);
  useEffect(() => {
    streamRef.current = stream;
  }, [stream]);

  const start = useCallback(async () => {
    const perm = await requestRecordingPermissionsAsync();
    if (!perm.granted) return false;
    try {
      await streamRef.current?.start();
    } catch {
      // stream đã chạy hoặc thiết bị không hỗ trợ — bỏ qua
    }
    return true;
  }, []);

  const stop = useCallback(() => {
    try {
      streamRef.current?.stop();
    } catch {
      // ignore
    }
  }, []);

  return { start, stop, isStreaming };
}
