import AsyncStorage from '@react-native-async-storage/async-storage';

const PREFIX = 'trochuyen.emotionVoice';

function storageKey(scope?: string): string {
  return `${PREFIX}.${scope?.trim() || 'default'}`;
}

/** Đọc lựa chọn "giọng cảm xúc". Mặc định BẬT (true) để giữ hành vi hiện tại. */
export async function getEmotionVoiceEnabled(scope?: string): Promise<boolean> {
  try {
    const raw = await AsyncStorage.getItem(storageKey(scope));
    if (raw === '1') return true;
    if (raw === '0') return false;
  } catch {
    // bỏ qua, dùng mặc định
  }
  return true;
}

/** Lưu lựa chọn "giọng cảm xúc". */
export async function setEmotionVoiceEnabled(scope: string | undefined, value: boolean): Promise<void> {
  try {
    await AsyncStorage.setItem(storageKey(scope), value ? '1' : '0');
  } catch {
    // lỗi lưu không chặn cuộc gọi
  }
}
