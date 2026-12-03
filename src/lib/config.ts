/**
 * Cấu hình chung của app — chỉnh sửa các giá trị tại đây.
 */

/** Model Gemini Live dùng cho cuộc gọi AI (đàm thoại realtime). */
export const GEMINI_LIVE_MODEL = 'gemini-3.8-live';

/** Giọng nói mặc định của AI (xem danh sách voice trong README). */
export const DEFAULT_AI_VOICE = 'Aoede';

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
