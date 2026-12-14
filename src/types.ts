/** Vai trò người dùng trong hệ thống. */
export type UserRole = 'client' | 'agent' | 'admin';

/** Cấp độ người dùng: khách (chưa đăng nhập) / thành viên / VIP. */
export type UserTier = 'guest' | 'member' | 'vip';

/** Loại cuộc gọi: gọi với AI hoặc gọi với care agent (người thật). */
export type CallType = 'ai' | 'human';

/** Trạng thái cuộc gọi. */
export type CallStatus = 'waiting' | 'active' | 'ended' | 'missed';

/** Loại hàng chờ gặp agent. */
export type QueueType = 'common' | 'vip-private';

/** Chủ đề trò chuyện. */
export interface Topic {
  id: string;
  name: string;
  emoji: string;
  color: string;
  description: string;
  /** Nhóm: cảm xúc / ngành nghề... */
  group: string;
  /** Tính cách AI cho chủ đề này (system instruction tiếng Việt). */
  aiPersona: string;
  /** Giọng AI (Gemini voice name) — dùng làm override/fallback. */
  aiVoice: string;
  /** Profile giọng mặc định cho chủ đề (xem `src/data/voices.ts`). */
  voiceProfileId?: string;
  /** Cách nói riêng cho chủ đề (nếu có). Bỏ trống để dùng AI_SPEAKING_STYLE mặc định. */
  aiSpeakingStyle?: string;
  active: boolean;
  order: number;
}

/** Hồ sơ người dùng trong Firestore. */
export interface UserProfile {
  uid: string;
  displayName: string;
  email?: string;
  role: UserRole;
  vip: boolean;
  vipSince?: number;
  /** Mã agent dạng AG-1234 (chỉ agent). */
  agentCode?: string;
  /** Danh sách topicId agent chuyên hỗ trợ. */
  specialties?: string[];
  isOnline?: boolean;
  isBusy?: boolean;
  activeCallId?: string | null;
  lastSeen?: number;
  createdAt?: number;
  /** Tr?ng th?i duy?t agent (m?c ??nh coi nh? approved ?? t??ng th?ch). */
  agentStatus?: 'pending' | 'approved' | 'suspended';
}

/** Document cuộc gọi trong Firestore. */
export interface CallDoc {
  type: CallType;
  topicId?: string;
  clientId: string;
  clientName: string;
  clientVip: boolean;
  guest: boolean;
  agentId?: string | null;
  agentName?: string | null;
  status: CallStatus;
  queueType?: QueueType;
  /** Agent mà VIP chỉ định chọn. */
  requestedAgentId?: string | null;
  requestedAgentCode?: string | null;
  createdAt: number;
  startedAt?: number | null;
  endedAt?: number | null;
  durationSec?: number | null;
  endedBy?: string | null;
  /** Bản ghi hội thoại dạng text (AI call hoặc human call). */
  transcript?: TranscriptLine[];
}

/** Một dòng hội thoại. */
export interface TranscriptLine {
  from: 'client' | 'ai' | 'agent' | 'system';
  text: string;
  at: number;
}

/** Tin nhắn chat text song song trong cuộc gọi. */
export interface ChatMessage {
  id?: string;
  sender: 'client' | 'agent' | 'system';
  text: string;
  createdAt: number;
}

/** Token cấp phát cho một cuộc gọi AI. */
export interface AiCallToken {
  callId: string;
  token: string;
  /** Thời điểm hết hạn epoch ms. */
  expiresAt: number;
}

/** Báo cáo vi phạm/sự cố trong cuộc gọi. */
export interface CallReport {
  id?: string;
  callId: string;
  callType: CallType | 'group';
  reporterUid?: string | null;
  reporterDeviceId?: string | null;
  reportedUserId?: string | null;
  topicId?: string | null;
  reason: string;
  note?: string;
  transcriptSnapshot?: TranscriptLine[];
  elapsedSec?: number;
  status: 'open' | 'reviewed' | 'actioned';
  createdAt: number;
}

/** Nhật ký tâm trạng sau cuộc gọi. */
export interface MoodLog {
  id?: string;
  uid?: string | null;
  deviceId?: string | null;
  callId?: string | null;
  topicId?: string | null;
  mood: 'great' | 'okay' | 'sad' | 'anxious' | 'tired';
  note?: string;
  createdAt: number;
}

/** Câu nói/hội thoại được người dùng lưu lại. */
export interface SavedQuote {
  id?: string;
  uid: string;
  callId?: string | null;
  topicId?: string | null;
  from: TranscriptLine['from'];
  text: string;
  createdAt: number;
}

/** Bộ nhớ nhẹ về người dùng (opt-in). */
export interface UserMemory {
  uid: string;
  enabled: boolean;
  nickname?: string;
  concerns?: string;
  preferences?: string;
  updatedAt: number;
}

/** Sự kiện an toàn được ghi nhận. */
export interface SafetyEvent {
  id?: string;
  callId?: string | null;
  uid?: string | null;
  deviceId?: string | null;
  kind: 'crisis' | 'moderation' | 'report';
  level: 'low' | 'medium' | 'high';
  reason: string;
  matchedText?: string;
  createdAt: number;
}
