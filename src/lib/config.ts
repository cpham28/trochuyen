/**
 * Cấu hình chung của app — chỉnh sửa các giá trị tại đây.
 */

/** Model Gemini Live dùng cho cuộc gọi AI (đàm thoại realtime). */
export const GEMINI_LIVE_MODEL = 'gemini-4-live';

/** Giọng nói mặc định của AI (Gemini Live prebuilt voice). */
export const DEFAULT_AI_VOICE = 'Aoede';

/** Ngôn ngữ giọng AI. */
export const AI_LANGUAGE_CODE = 'vi-VN';

/** Chỉ dẫn cách nói chung, ghép sau persona của từng chủ đề. */
export const AI_SPEAKING_STYLE =
  'Cách nói: giọng tự nhiên, ấm áp, truyền cảm, nhịp chậm rãi vừa phải, ngắt nghỉ tự nhiên. Trả lời ngắn gọn 1-2 câu, như người Việt đang trò chuyện thật. ' +
  'Lắng nghe, đồng cảm, không phán xét, không vội khuyên. Khi có dấu hiệu nguy cấp/tự hại: thể hiện lo lắng, gợi ý kết nối người hỗ trợ thật hoặc đường dây 111.';

/** Cách nói trung tính hơn khi người dùng tắt "Giọng cảm xúc". */
export const AI_NEUTRAL_SPEAKING_STYLE =
  'Cách nói: giọng rõ ràng, bình tĩnh và tự nhiên, nhịp đều vừa phải, ít nhấn nhá cảm xúc. Trả lời ngắn gọn 1-3 câu, trò chuyện như người thật. ' +
  'Nguyên tắc cốt lõi: lắng nghe trước, không vội cho lời khuyên; không phán xét, không so sánh; vẫn thể hiện sự quan tâm và tôn trọng ("mình nghe thấy...", "mình hiểu..."). ' +
  'Không nói "bạn nên...", không hỏi "tại sao bạn lại...", không nói "đừng nghĩ như vậy". ' +
  'Khi người dùng chia sẻ điều khó khăn: xác nhận cảm xúc trước, chậm rãi, nhẹ nhàng. ' +
  'Khi có dấu hiệu nguy cấp/tự hại: thể hiện lo lắng và đồng cảm, gợi ý kết nối người hỗ trợ thật hoặc đường dây 111, KHÔNG chặn cuộc trò chuyện đột ngột.';

/** Giới hạn cuộc gọi AI cho khách chưa đăng nhập (phút). */
export const GUEST_CALL_LIMIT_MINUTES = 10;

/** Số cuộc gọi AI tối đa mỗi ngày cho khách (theo thiết bị). */
export const GUEST_DAILY_CALL_LIMIT = 3;

/** Thời gian hết hạn của ephemeral token cho user đã đăng nhập (phút). */
export const MEMBER_TOKEN_MINUTES = 30;

/** Thời gian chờ tối đa trong hàng chờ gặp care agent (phút) trước khi bị đánh dấu "missed". */
export const QUEUE_TIMEOUT_MINUTES = 5;

/** Agent bị coi là offline nếu lastSeen lâu hơn (giây). */
export const AGENT_OFFLINE_AFTER_SECONDS = 90;

/** Tần suất agent gửi heartbeat online (giây). */
export const AGENT_HEARTBEAT_INTERVAL_SECONDS = 30;

/** Sample rate mic gửi lên Gemini (Hz). */
export const MIC_SAMPLE_RATE = 16000;

/** Sample rate audio AI trả về (Hz) — theo spec Gemini Live. */
export const AI_AUDIO_SAMPLE_RATE = 24000;

/**
 * API key Gemini dùng CHO CHẾ ĐỘ DEV khi chưa cấu hình Firebase.
 * Đặt trong `.env` (đã gitignore): EXPO_PUBLIC_GEMINI_API_KEY=...
 *
 * ⚠️ Key nằm trong bundle JS nên chỉ dùng để phát triển trên máy.
 * Production phải dùng backend cấp ephemeral token (Worker `/ai-token`).
 */
export const DEV_GEMINI_API_KEY = (process.env.EXPO_PUBLIC_GEMINI_API_KEY ?? '').trim();

/** Cờ báo đã có key dev hay chưa. */
export const HAS_DEV_GEMINI_KEY = DEV_GEMINI_API_KEY.length > 0;

/**
 * URL backend token (Cloudflare Worker). Đặt trong `.env`:
 * EXPO_PUBLIC_AI_BACKEND_URL=https://trochuyen-api.<account>.workers.dev
 *
 * Worker cấp ephemeral token Gemini + Agora token, giữ bí mật API key.
 *
 * Có URL fallback công khai vì `eas update` KHÔNG đọc `env` trong `eas.json`
 * (chỉ `eas build` đọc) — bản OTA thiếu biến sẽ mất backend và app rơi về
 * Cloud Functions (chưa deploy) với lỗi "Không lấy được token AI".
 * URL Worker không phải secret nên fallback an toàn; API key vẫn chỉ nằm ở Worker.
 */
const CONFIGURED_AI_BACKEND_URL = (process.env.EXPO_PUBLIC_AI_BACKEND_URL ?? '')
  .trim()
  .replace(/\/+$/, '');

export const AI_BACKEND_URL =
  CONFIGURED_AI_BACKEND_URL || 'https://trochuyen-api.trochuyen-api.workers.dev';

/** Cờ báo đã cấu hình backend token. */
export const HAS_AI_BACKEND = AI_BACKEND_URL.length > 0;
