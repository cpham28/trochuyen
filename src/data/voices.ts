import type { AudioSource } from 'expo-audio';
import type { Topic } from '../types';
import { VOICE_SAMPLE_SOURCES } from './voiceSamples.generated';

/**
 * Giọng AI theo chủ đề.
 *
 * Danh sách lấy từ Gemini Extended Voice Library, lọc `vi-VN` + `type=prebuilt`.
 * Chạy `node scripts/list-voices.mjs` để xem lại catalog và cập nhật ID khi cần.
 *
 * - `low`   = trầm
 * - `medium`= ấm / trung
 * - `high`  = cao
 *
 * Gemini 4 Live hiện chỉ có giọng nam ở pitch `low`, nên các profile nam đều
 * là giọng trầm; giọng nữ có đủ trầm/ấm/cao.
 *
 * Ở chế độ "tự động", mỗi phiên gọi chọn ngẫu nhiên một giọng trong nhóm hợp
 * chủ đề (có cả nam lẫn nữ) — xem `VOICE_POOL_BY_TOPIC` + `pickSessionVoice`.
 *
 * Audio mẫu để "nghe thử" (VoicePicker) nằm ở `assets/voices/` và được sinh bởi
 * `scripts/gen-voice-samples.mjs` (dùng `npm run gen:voice-samples`). Map asset
 * nằm trong `voiceSamples.generated.ts` — chạy lại script khi thêm/đổi giọng.
 */
export type VoiceGender = 'male' | 'female';
export type VoicePitch = 'low' | 'medium' | 'high';

export interface VoiceProfile {
  /** ID nội bộ dùng trong seed/lưu lựa chọn. */
  id: string;
  /** Tên hiển thị ngắn. */
  name: string;
  /** Nhãn cao độ tiếng Việt. */
  pitchLabel: string;
  gender: VoiceGender;
  pitch: VoicePitch;
  /** Mô tả ngắn cho người dùng. */
  description: string;
  /** Voice name của Gemini (Extended Library). */
  geminiVoiceName: string;
}

/** Lựa chọn "theo chủ đề" thay vì một giọng cố định. */
export const AUTO_VOICE = 'auto';

export const VOICE_PROFILES: VoiceProfile[] = [
  {
    id: 'nam-tram-am',
    name: 'Nam trầm ấm',
    pitchLabel: 'Trầm',
    gender: 'male',
    pitch: 'low',
    description: '40 tuổi, ấm và gần gũi như một người bạn thân.',
    geminiVoiceName: 'vi-vn-assistant-5',
  },
  {
    id: 'nam-tram-chac',
    name: 'Nam trầm chắc',
    pitchLabel: 'Trầm',
    gender: 'male',
    pitch: 'low',
    description: 'Tự tin, rõ ràng, đáng tin — hợp chuyện công việc.',
    geminiVoiceName: 'vi-vn-advisor-2',
  },
  {
    id: 'nam-tre',
    name: 'Nam trẻ thân thiện',
    pitchLabel: 'Trầm',
    gender: 'male',
    pitch: 'low',
    description: '38 tuổi, thoải mái, khích lệ như anh trai đồng hành.',
    geminiVoiceName: 'vi-vn-tutor-4',
  },
  {
    id: 'nu-tram-diu',
    name: 'Nữ trầm dịu',
    pitchLabel: 'Trầm',
    gender: 'female',
    pitch: 'low',
    description: 'Ấm, đồng cảm, trấn an — hợp khi người nghe đang mệt.',
    geminiVoiceName: 'vi-vn-csagent-6',
  },
  {
    id: 'nu-tu-van',
    name: 'Nữ ấm tư vấn',
    pitchLabel: 'Ấm',
    gender: 'female',
    pitch: 'medium',
    description: 'Điềm tĩnh, an ủi người đang căng thẳng.',
    geminiVoiceName: 'vi-vn-advisor-3',
  },
  {
    id: 'nu-am',
    name: 'Nữ ấm thân mật',
    pitchLabel: 'Ấm',
    gender: 'female',
    pitch: 'medium',
    description: '37 tuổi, nhẹ nhàng, thư thái như bạn thân tâm sự.',
    geminiVoiceName: 'vi-vn-assistant-2',
  },
  {
    id: 'nu-cao',
    name: 'Nữ cao tươi',
    pitchLabel: 'Cao',
    gender: 'female',
    pitch: 'high',
    description: '24 tuổi, trò chuyện tươi và hóm nhẹ.',
    geminiVoiceName: 'vi-vn-assistant-8',
  },
];

const VOICE_BY_ID = new Map(VOICE_PROFILES.map((v) => [v.id, v]));
const VOICE_BY_NAME = new Map(VOICE_PROFILES.map((v) => [v.geminiVoiceName, v]));

/** Giọng mặc định cho từng chủ đề (seed + fallback). */
export const DEFAULT_VOICE_BY_TOPIC: Record<string, string> = {
  vui: 'nu-cao',
  buon: 'nu-tram-diu',
  'tinh-yeu': 'nu-am',
  'gia-dinh': 'nam-tram-am',
  'tu-van-tinh-cam': 'nu-tu-van',
  'nghe-nghiep': 'nam-tram-chac',
  'hoc-tap': 'nam-tre',
  'suc-khoe': 'nu-am',
};

/**
 * Nhóm giọng hợp với từng chủ đề, trộn nam/nữ để mỗi phiên ở chế độ
 * "tự động" có thể mở lời bằng giọng khác nhau (không phải lúc nào cũng nữ).
 */
export const VOICE_POOL_BY_TOPIC: Record<string, string[]> = {
  vui: ['nu-cao', 'nu-am', 'nam-tre'],
  buon: ['nu-tram-diu', 'nu-tu-van', 'nam-tram-am'],
  'tinh-yeu': ['nu-am', 'nu-cao', 'nam-tre'],
  'gia-dinh': ['nam-tram-am', 'nu-am', 'nu-tu-van'],
  'tu-van-tinh-cam': ['nu-tu-van', 'nu-tram-diu', 'nam-tram-chac'],
  'nghe-nghiep': ['nam-tram-chac', 'nam-tram-am', 'nu-tu-van'],
  'hoc-tap': ['nam-tre', 'nu-cao', 'nu-am'],
  'suc-khoe': ['nu-am', 'nu-tram-diu', 'nam-tram-am'],
};

/** Giọng vừa dùng ở phiên trước, theo chủ đề — tránh lặp liền kề. */
const lastVoiceByTopic: Record<string, string> = {};

/** Tập giọng hợp chủ đề (ưu tiên voiceProfileId admin đặt trên Firestore). */
function voicePoolForTopic(
  topic: Pick<Topic, 'id' | 'aiVoice' | 'voiceProfileId'> | null | undefined,
): VoiceProfile[] {
  const ids: string[] = [];
  if (topic) {
    if (topic.voiceProfileId) ids.push(topic.voiceProfileId);
    ids.push(...(VOICE_POOL_BY_TOPIC[topic.id] ?? []));
    const fallbackId = DEFAULT_VOICE_BY_TOPIC[topic.id];
    if (fallbackId) ids.push(fallbackId);
    if (topic.aiVoice) ids.push(topic.aiVoice);
  }
  if (ids.length === 0) ids.push('nu-am', 'nam-tram-am');

  const seen = new Set<string>();
  const pool: VoiceProfile[] = [];
  for (const id of ids) {
    const profile = getVoiceProfile(id);
    if (!profile || seen.has(profile.id)) continue;
    seen.add(profile.id);
    pool.push(profile);
  }
  return pool;
}

/**
 * Chọn giọng cho **một phiên gọi**.
 *
 * - Người dùng đã chọn tay → luôn dùng đúng giọng đó.
 * - Chế độ tự động → random trong nhóm giọng hợp chủ đề (nam/nữ), tránh
 *   lặp lại giọng vừa dùng ở phiên trước.
 */
export function pickSessionVoice(
  topic: Pick<Topic, 'id' | 'aiVoice' | 'voiceProfileId'> | null | undefined,
  preference?: string | null,
): VoiceProfile {
  const chosen = getVoiceProfile(preference);
  if (chosen) return chosen;

  const pool = voicePoolForTopic(topic);
  if (pool.length === 0) return getVoiceProfile('nu-am') ?? VOICE_PROFILES[0];

  const key = topic?.id ?? 'default';
  const lastId = lastVoiceByTopic[key];
  const candidates = pool.length > 1 ? pool.filter((v) => v.id !== lastId) : pool;
  const pick = candidates[Math.floor(Math.random() * candidates.length)];
  lastVoiceByTopic[key] = pick.id;
  return pick;
}

export function getVoiceProfile(id: string | null | undefined): VoiceProfile | null {
  if (!id || id === AUTO_VOICE) return null;
  return VOICE_BY_ID.get(id) ?? VOICE_BY_NAME.get(id) ?? null;
}

/**
 * Asset audio mẫu để nghe thử giọng (bundle sẵn, sinh bởi
 * `scripts/gen-voice-samples.mjs`). Trả về `null` nếu chưa có mẫu.
 */
export function voiceSampleSource(id: string | null | undefined): AudioSource | null {
  if (!id) return null;
  return VOICE_SAMPLE_SOURCES[id] ?? null;
}

/**
 * Chọn giọng thực tế cho một chủ đề.
 *
 * Thứ tự ưu tiên:
 * 1. Người dùng chọn tay (`preference` là profile ID)
 * 2. `topic.voiceProfileId`
 * 3. Mặc định theo `topic.id`
 * 4. `topic.aiVoice` cũ (nếu khớp voice name/profile ID)
 * 5. Giọng mặc định của app
 */
export function resolveVoiceProfile(
  topic: Pick<Topic, 'id' | 'aiVoice' | 'voiceProfileId'> | null | undefined,
  preference?: string | null,
): VoiceProfile {
  const chosen = getVoiceProfile(preference);
  if (chosen) return chosen;

  if (topic) {
    const fromTopic = getVoiceProfile(topic.voiceProfileId);
    if (fromTopic) return fromTopic;

    const fromDefaultMap = getVoiceProfile(DEFAULT_VOICE_BY_TOPIC[topic.id]);
    if (fromDefaultMap) return fromDefaultMap;

    const fromLegacy = getVoiceProfile(topic.aiVoice);
    if (fromLegacy) return fromLegacy;
  }

  return getVoiceProfile('nu-am') ?? VOICE_PROFILES[0];
}

/** Nhóm giọng theo giới tính để render UI. */
export function voicesByGender(gender: VoiceGender): VoiceProfile[] {
  return VOICE_PROFILES.filter((v) => v.gender === gender);
}
