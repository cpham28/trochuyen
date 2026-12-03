import AsyncStorage from '@react-native-async-storage/async-storage';
import { GUEST_DAILY_CALL_LIMIT } from './config';

const DEVICE_ID_KEY = 'trochuyen.deviceId';
const GUEST_CALLS_KEY = 'trochuyen.guestCalls'; // { date: 'YYYY-MM-DD', count: number }

/** Sinh ID ngẫu nhiên (không phụ thuộc crypto native). */
function randomId(): string {
  let out = '';
  const chars = 'abcdef0123456789';
  for (let i = 0; i < 24; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

/** Lấy ID thiết bị dùng nhận diện khách (guest). */
export async function getDeviceId(): Promise<string> {
  let id = await AsyncStorage.getItem(DEVICE_ID_KEY);
  if (!id) {
    id = 'guest-' + randomId();
    await AsyncStorage.setItem(DEVICE_ID_KEY, id);
  }
  return id;
}

function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate(),
  ).padStart(2, '0')}`;
}

interface GuestUsage {
  date: string;
  count: number;
}

async function readUsage(): Promise<GuestUsage> {
  try {
    const raw = await AsyncStorage.getItem(GUEST_CALLS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as GuestUsage;
      if (parsed.date === today()) return parsed;
    }
  } catch {
    // ignore
  }
  return { date: today(), count: 0 };
}

async function writeUsage(usage: GuestUsage): Promise<void> {
  await AsyncStorage.setItem(GUEST_CALLS_KEY, JSON.stringify(usage));
}

/** Số cuộc gọi AI khách đã dùng trong hôm nay. */
export async function getGuestCallCount(): Promise<number> {
  return (await readUsage()).count;
}

/** Ghi nhận thêm 1 cuộc gọi AI của khách. */
export async function recordGuestCall(): Promise<void> {
  const usage = await readUsage();
  usage.count += 1;
  await writeUsage(usage);
}

/** Còn bao nhiêu cuộc gọi AI cho khách hôm nay. */
export async function getGuestRemainingCalls(): Promise<number> {
  const used = await getGuestCallCount();
  return Math.max(0, GUEST_DAILY_CALL_LIMIT - used);
}
