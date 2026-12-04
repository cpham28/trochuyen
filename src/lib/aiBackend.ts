import { auth } from './firebase';
import { AI_BACKEND_URL, HAS_AI_BACKEND } from './config';

/**
 * Gọi backend token (Cloudflare Worker).
 *
 * Worker giữ `GEMINI_API_KEY` và `AGORA_APP_CERTIFICATE` ở server, app chỉ
 * nhận token ngắn hạn. Xác thực bằng Firebase ID token của user hiện tại.
 *
 * Endpoint:
 *   POST /ai-token     { topicId?, deviceId? }  → { token, expiresAt, vip }
 *   POST /agora-token  { channel }              → { appId, token, uid }
 */

/** Lỗi từ backend, giữ `code` để nơi gọi hiển thị đúng thông báo. */
export class AiBackendError extends Error {
  code: string;

  constructor(code: string, message?: string) {
    super(message || code);
    this.name = 'AiBackendError';
    this.code = code;
  }
}

async function currentIdToken(): Promise<string | null> {
  const user = auth()?.currentUser;
  if (!user) return null;
  try {
    return await user.getIdToken();
  } catch {
    return null;
  }
}

async function post<T>(path: string, body: unknown): Promise<T> {
  if (!HAS_AI_BACKEND) {
    throw new AiBackendError('failed-precondition', 'Chưa cấu hình AI backend.');
  }
  const idToken = await currentIdToken();
  const res = await fetch(`${AI_BACKEND_URL}${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
    },
    body: JSON.stringify(body),
  });

  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const code = typeof data.error === 'string' ? data.error : `http-${res.status}`;
    const message = typeof data.message === 'string' ? data.message : undefined;
    throw new AiBackendError(code, message);
  }
  return data as T;
}

export interface AiTokenResponse {
  token: string;
  expiresAt: number;
  vip: boolean;
}

/** Xin ephemeral token Gemini Live cho 1 cuộc gọi AI. */
export function requestAiToken(params: {
  topicId?: string;
  guest: boolean;
  deviceId?: string;
}): Promise<AiTokenResponse> {
  return post<AiTokenResponse>('/ai-token', {
    topicId: params.topicId,
    deviceId: params.deviceId,
  });
}

export interface AgoraTokenResponse {
  appId: string;
  token: string;
  uid: number;
}

/** Xin Agora RTC token cho cuộc gọi với agent. */
export function requestAgoraToken(channel: string): Promise<AgoraTokenResponse> {
  return post<AgoraTokenResponse>('/agora-token', { channel });
}
