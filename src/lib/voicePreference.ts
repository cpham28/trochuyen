import AsyncStorage from '@react-native-async-storage/async-storage';
import { AUTO_VOICE, getVoiceProfile } from '../data/voices';

const PREFIX = 'trochuyen.voicePref';

/** Khóa lưu lựa chọn giọng theo tài khoản/thiết bị. */
function storageKey(scope?: string): string {
  return `${PREFIX}.${scope?.trim() || 'default'}`;
}

/** Đọc lựa chọn giọng. Trả về `auto` nếu chưa chọn hoặc lỗi. */
export async function getVoicePreference(scope?: string): Promise<string> {
  try {
    const raw = await AsyncStorage.getItem(storageKey(scope));
    if (!raw) return AUTO_VOICE;
    if (raw === AUTO_VOICE || getVoiceProfile(raw)) return raw;
  } catch {
    // bỏ qua, dùng mặc định
  }
  return AUTO_VOICE;
}

/** Lưu lựa chọn giọng (`auto` hoặc profile ID). */
export async function setVoicePreference(scope: string | undefined, value: string): Promise<void> {
  try {
    if (value === AUTO_VOICE) {
      await AsyncStorage.setItem(storageKey(scope), AUTO_VOICE);
    } else if (getVoiceProfile(value)) {
      await AsyncStorage.setItem(storageKey(scope), value);
    }
  } catch {
    // lỗi lưu không chặn cuộc gọi
  }
}
