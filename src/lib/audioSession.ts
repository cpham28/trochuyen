import { AudioManager } from 'react-native-audio-api';

/**
 * Quản lý audio session cho cuộc gọi AI.
 *
 * Cả mic (AudioRecorder) và loa (AudioContext) đều dùng chung
 * react-native-audio-api, nên chỉ cần một session duy nhất:
 * - Cho phép vừa thu vừa phát.
 * - Route ra loa ngoài (không phải tai nghe thoại).
 * - Ưu tiên đường truyền "voice" để hệ điều hành bật khử vọng (AEC/NS),
 *   tránh việc mic thu lại chính giọng AI rồi gửi ngược lên Gemini.
 */
export async function startAiAudioSession(): Promise<void> {
  try {
    AudioManager.setSystemOptions({
      android: { mode: 'inCommunication', communicationDevice: 'speaker' },
      ios: {
        category: 'playAndRecord',
        mode: 'voiceChat',
        options: ['defaultToSpeaker', 'allowBluetoothHFP'],
      },
    });
  } catch (e) {
    console.warn('[AudioSession] setSystemOptions lỗi:', e);
  }

  try {
    await AudioManager.setAudioSessionActivity(true);
  } catch (e) {
    console.warn('[AudioSession] không kích hoạt được session:', e);
  }
}

/** Tắt session khi kết thúc cuộc gọi để nhả loa/mic cho app khác. */
export async function stopAiAudioSession(): Promise<void> {
  try {
    await AudioManager.setAudioSessionActivity(false);
  } catch {
    // ignore
  }
}
