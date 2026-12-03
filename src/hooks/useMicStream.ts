import { AudioManager, AudioRecorder } from 'react-native-audio-api';
import { useCallback, useEffect, useRef, useState } from 'react';
import { MIC_SAMPLE_RATE } from '../lib/config';
import { float32ToPcm16Buffer, resamplePcm16 } from '../lib/pcm';

/** Nếu quá lâu không nhận buffer mic → coi như stream chết và khởi động lại. */
const MIC_STALL_MS = 2500;
/** Số mẫu mỗi buffer: 1600 mẫu @16 kHz = 100 ms. */
const MIC_BUFFER_SAMPLES = 1600;

/**
 * Thu mic realtime bằng `AudioRecorder` của react-native-audio-api.
 *
 * Vì sao không dùng `expo-audio` AudioStream:
 * - AudioStream dùng `AudioSource.MIC` (mic thô, KHÔNG khử vọng). Khi AI phát
 *   ra loa, mic thu lại giọng AI → Gemini tưởng người dùng nói, ngắt lời AI
 *   hoặc trả lời chính nó. Đây là nguyên nhân hội thoại bị đứt.
 * - `androidInputPreset: 'voiceCommunication'` bật chuỗi AEC/NS của hệ điều
 *   hành, còn `iosVoiceProcessing` bật voice-processing I/O của Apple.
 *
 * Ngoài ra hook có watchdog: nếu Android làm `AudioRecord` chết khi đổi route
 * audio (ví dụ lúc bắt đầu phát giọng AI), recorder sẽ tự được tạo lại.
 */
export function useMicStream(
  onChunk: (buffer: ArrayBuffer, sampleRate: number) => void,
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

  const recorderRef = useRef<AudioRecorder | null>(null);
  const lastBufferAtRef = useRef(0);
  const wantStreamingRef = useRef(false);
  const restartingRef = useRef(false);
  const [isStreaming, setIsStreaming] = useState(false);

  /** Gắn callback nhận PCM vào một recorder. */
  const attach = useCallback((recorder: AudioRecorder) => {
    recorder.onAudioReady(
      {
        sampleRate: MIC_SAMPLE_RATE,
        bufferLength: MIC_BUFFER_SAMPLES,
        channelCount: 1,
      },
      (event) => {
        const floats = event.buffer.getChannelData(0);
        if (!floats || floats.length === 0) return;

        // buffer.sampleRate là rate THỰC TẾ thiết bị trả về, có thể khác 16 kHz.
        const rate = event.buffer.sampleRate || MIC_SAMPLE_RATE;
        const pcm = float32ToPcm16Buffer(floats);
        const data = rate === MIC_SAMPLE_RATE ? pcm : resamplePcm16(pcm, rate, MIC_SAMPLE_RATE);

        lastBufferAtRef.current = Date.now();
        chunkRef.current(data, MIC_SAMPLE_RATE);
      },
    );
    recorder.onError((error) => {
      console.warn('[Mic] recorder error:', error?.message ?? error);
    });
  }, []);

  const createRecorder = useCallback(() => {
    const recorder = new AudioRecorder({
      // Bật AEC/NS của Android (Oboe InputPreset.VoiceCommunication).
      androidInputPreset: 'voiceCommunication',
      // Bật voice-processing I/O của iOS (AEC + NS + AGC).
      iosVoiceProcessing: true,
    });
    attach(recorder);
    return recorder;
  }, [attach]);

  const start = useCallback(async () => {
    // Đã thu rồi thì không tạo thêm recorder (tránh 2 stream cùng chiếm mic).
    if (wantStreamingRef.current && recorderRef.current) return true;

    const permission = await AudioManager.requestRecordingPermissions().catch(
      () => 'Denied' as const,
    );
    if (permission !== 'Granted') {
      console.warn('[Mic] chưa được cấp quyền ghi âm:', permission);
      return false;
    }

    try {
      const recorder = createRecorder();
      const result = await recorder.start();
      if (result.status !== 'success') {
        console.warn('[Mic] recorder start lỗi:', result.message);
        return false;
      }
      recorderRef.current = recorder;
      lastBufferAtRef.current = Date.now();
      wantStreamingRef.current = true;
      setIsStreaming(true);
      return true;
    } catch (e) {
      console.warn('[Mic] không start được recorder:', e);
      return false;
    }
  }, [createRecorder]);

  const stop = useCallback(() => {
    wantStreamingRef.current = false;
    setIsStreaming(false);

    const recorder = recorderRef.current;
    recorderRef.current = null;
    if (!recorder) return;

    try {
      recorder.clearOnAudioReady();
      recorder.clearOnError();
    } catch {
      // ignore
    }
    recorder.stop().catch(() => {});
  }, []);

  // Watchdog: phát hiện mic "chết" (không còn buffer) và khởi động lại.
  useEffect(() => {
    if (!isStreaming) return;

    const timer = setInterval(async () => {
      if (!wantStreamingRef.current || restartingRef.current) return;
      const age = Date.now() - lastBufferAtRef.current;
      if (age < MIC_STALL_MS) return;

      restartingRef.current = true;
      console.warn('[Mic] không có buffer trong', age, 'ms — khởi động lại recorder');

      const oldRecorder = recorderRef.current;
      recorderRef.current = null;
      try {
        oldRecorder?.clearOnAudioReady();
        oldRecorder?.clearOnError();
        await oldRecorder?.stop();
      } catch {
        // ignore
      }

      try {
        const recorder = createRecorder();
        const result = await recorder.start();
        if (result.status !== 'success') {
          console.warn('[Mic] khởi động lại lỗi:', result.message);
          return;
        }
        if (wantStreamingRef.current) {
          recorderRef.current = recorder;
          lastBufferAtRef.current = Date.now();
        } else {
          recorder.stop().catch(() => {});
        }
      } catch (e) {
        console.warn('[Mic] khởi động lại thất bại:', e);
      } finally {
        restartingRef.current = false;
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [isStreaming, createRecorder]);

  // Dọn recorder khi unmount
  useEffect(
    () => () => {
      wantStreamingRef.current = false;
      const recorder = recorderRef.current;
      recorderRef.current = null;
      try {
        recorder?.clearOnAudioReady();
        recorder?.clearOnError();
      } catch {
        // ignore
      }
      recorder?.stop().catch(() => {});
    },
    [],
  );

  return { start, stop, isStreaming };
}
