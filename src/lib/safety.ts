import type { TranscriptLine } from '../types';

export const CRISIS_HOTLINES = [
  { label: 'Đường dây nóng tâm lý 111', phone: '111', note: 'Miễn phí, 24/7 (Việt Nam)' },
  { label: 'Cấp cứu', phone: '115', note: 'Khi có nguy hiểm khẩn cấp' },
];

const CRISIS_PATTERNS: RegExp[] = [
  /tự\s*tử/i,
  /tự\s*sát/i,
  /muốn\s*chết/i,
  /không\s*muốn\s*sống/i,
  /muốn\s*biến\s*mất/i,
  /kết\s*thúc\s*tất\s*cả/i,
  /tự\s*làm\s*đau/i,
  /tự\s*hại/i,
  /cắt\s*tay/i,
  /uống\s*thuốc\s*(ngủ|độc|quá\s*liều)/i,
  /nhảy\s*(lầu|cầu|sông)/i,
  /không\s*còn\s*lý\s*do\s*sống/i,
  /sống\s*không\s*còn\s*ý\s*nghĩa/i,
];

const MODERATION_PATTERNS: { pattern: RegExp; reason: string; level: 'low' | 'medium' | 'high' }[] = [
  { pattern: /lừa\s*đảo|chuyển\s*khoản|mã\s*otp|số\s*thẻ/i, reason: 'scam', level: 'medium' },
  { pattern: /đánh\s*bom|chất\s*nổ|vũ\s*khí/i, reason: 'violence', level: 'high' },
  { pattern: /giết\s*người|đâm\s*chết/i, reason: 'violence', level: 'high' },
  { pattern: /khiêu\s*dâm\s*trẻ\s*em/i, reason: 'abuse', level: 'high' },
];

export type SafetyFinding = {
  kind: 'crisis' | 'moderation';
  level: 'low' | 'medium' | 'high';
  reason: string;
  matchedText?: string;
};

export function detectSafetyIssue(text: string): SafetyFinding | null {
  const normalized = (text || '').trim();
  if (!normalized) return null;

  for (const p of CRISIS_PATTERNS) {
    const m = normalized.match(p);
    if (m) {
      return { kind: 'crisis', level: 'high', reason: 'self_harm_intent', matchedText: m[0] };
    }
  }

  for (const item of MODERATION_PATTERNS) {
    const m = normalized.match(item.pattern);
    if (m) {
      return { kind: 'moderation', level: item.level, reason: item.reason, matchedText: m[0] };
    }
  }

  return null;
}

export function recentTranscriptSnapshot(lines: TranscriptLine[], max = 12): TranscriptLine[] {
  return lines.slice(-max).map((l) => ({ ...l, text: l.text.slice(0, 500) }));
}

export const SAFETY_DISCLAIMER =
  'AI chỉ lắng nghe và hỗ trợ cảm xúc, không thay thế chuyên gia y tế/sức khỏe tâm thần. Nếu bạn hoặc ai đó đang gặp nguy hiểm, hãy liên hệ ngay số khẩn cấp địa phương.';

export const TRANSCRIPT_CONSENT_TEXT =
  'Cuộc trò chuyện có thể được lưu transcript để bạn xem lại và cải thiện chất lượng hỗ trợ. Bạn có thể xoá dữ liệu trong mục Hồ sơ.';
