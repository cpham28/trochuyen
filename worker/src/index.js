/**
 * Backend token cho app Trò Chuyện — Cloudflare Worker.
 *
 * Thay thế Cloud Functions (project chưa bật Blaze):
 *   POST /ai-token     → cấp ephemeral token Gemini Live
 *   POST /agora-token  → cấp Agora RTC token cho cuộc gọi với agent
 *   GET  /health       → kiểm tra sống
 *
 * Bảo mật:
 *  - GEMINI_API_KEY, AGORA_APP_CERTIFICATE nằm ở Worker secrets, không vào app.
 *  - Xác thực Firebase ID token bằng Identity Toolkit (Google kiểm tra chữ ký/hạn).
 *  - Quyền đọc Firestore dùng chính ID token của user → rules quyết định.
 *  - Khách chưa đăng nhập: đếm lượt theo deviceId trong KV (3 lượt/ngày).
 */

import { RtcTokenBuilder, RtcRole } from 'agora-token';

const DEFAULT_MODEL = 'gemini-4-live';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Access-Control-Max-Age': '86400',
};

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS });
    }

    try {
      if (url.pathname === '/health') {
        return json({ ok: true, model: modelOf(env) });
      }
      if (url.pathname === '/ai-token') {
        if (request.method !== 'POST') return json({ error: 'method-not-allowed' }, 405);
        return await handleAiToken(request, env);
      }
      if (url.pathname === '/agora-token') {
        if (request.method !== 'POST') return json({ error: 'method-not-allowed' }, 405);
        return await handleAgoraToken(request, env);
      }
      return json({ error: 'not-found' }, 404);
    } catch (err) {
      console.error('unhandled', err);
      return json({ error: 'internal', message: String(err?.message ?? err) }, 500);
    }
  },
};

function modelOf(env) {
  return env.GEMINI_LIVE_MODEL || DEFAULT_MODEL;
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', ...CORS },
  });
}

function num(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

/** Lấy ID token từ header Authorization (nếu có). */
function bearer(request) {
  const raw = request.headers.get('Authorization') ?? '';
  return raw.startsWith('Bearer ') ? raw.slice(7).trim() : '';
}

/**
 * Xác thực Firebase ID token.
 * Dùng Identity Toolkit: Google tự kiểm tra chữ ký, hạn, audience.
 * Trả về { localId } hoặc null.
 */
async function verifyIdToken(idToken, env) {
  if (!idToken || !env.FIREBASE_API_KEY) return null;
  const res = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(env.FIREBASE_API_KEY)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
    },
  );
  if (!res.ok) return null;
  const data = await res.json().catch(() => null);
  const user = data?.users?.[0];
  return user?.localId ? { localId: user.localId } : null;
}

/** Đọc 1 document Firestore với quyền của chính user (rules áp dụng). */
async function firestoreGet(path, idToken, env) {
  const res = await fetch(
    `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/${path}`,
    { headers: { Authorization: `Bearer ${idToken}` } },
  );
  if (!res.ok) return null;
  return await res.json();
}

/** Cộng 1 lượt gọi AI của khách; trả về false nếu đã hết hạn mức. */
async function consumeGuestQuota(deviceId, env) {
  const limit = num(env.GUEST_DAILY_CALL_LIMIT, 3);
  const kv = env.GUEST_USAGE;
  if (!kv) {
    // KV chưa cấu hình → chưa chặn được (chỉ dùng khi dev).
    console.warn('GUEST_USAGE KV chưa được bind — bỏ qua hạn mức khách');
    return true;
  }
  const day = new Date().toISOString().slice(0, 10);
  const key = `usage:${deviceId}:${day}`;
  const used = Number(await kv.get(key)) || 0;
  if (used >= limit) return false;
  await kv.put(key, String(used + 1), { expirationTtl: 60 * 60 * 48 });
  return true;
}

/** Cấp ephemeral token Gemini Live (dùng 1 lần, hết hạn ngắn). */
async function handleAiToken(request, env) {
  const body = await request.json().catch(() => ({}));
  const idToken = bearer(request);

  let minutes = num(env.GUEST_CALL_LIMIT_MINUTES, 10);
  let vip = false;

  if (idToken) {
    const user = await verifyIdToken(idToken, env);
    if (!user) return json({ error: 'unauthenticated' }, 401);

    const profile = await firestoreGet(`users/${user.localId}`, idToken, env);
    if (!profile) {
      return json({ error: 'failed-precondition', message: 'Hồ sơ người dùng chưa tồn tại.' }, 412);
    }
    vip = profile.fields?.vip?.booleanValue === true;
    minutes = num(env.MEMBER_TOKEN_MINUTES, 30);
  } else {
    const deviceId = String(body.deviceId ?? '').trim();
    if (!/^[A-Za-z0-9_-]{8,64}$/.test(deviceId)) {
      return json({ error: 'invalid-argument', message: 'Thiếu deviceId hợp lệ cho khách.' }, 400);
    }
    const allowed = await consumeGuestQuota(deviceId, env);
    if (!allowed) {
      return json(
        { error: 'resource-exhausted', message: 'Bạn đã dùng hết lượt gọi AI miễn phí hôm nay.' },
        429,
      );
    }
  }

  if (!env.GEMINI_API_KEY) {
    return json({ error: 'failed-precondition', message: 'Worker chưa có GEMINI_API_KEY.' }, 500);
  }

  const now = Date.now();
  const payload = {
    uses: 1,
    expireTime: new Date(now + minutes * 60 * 1000).toISOString(),
    // Token chỉ dùng được trong 60s đầu kể từ lúc cấp.
    newSessionExpireTime: new Date(now + 60 * 1000).toISOString(),
    bidiGenerateContentSetup: {
      model: `models/${modelOf(env)}`,
      sessionResumption: {},
      generationConfig: { responseModalities: ['AUDIO'] },
    },
  };

  const res = await fetch('https://generativelanguage.googleapis.com/v1beta/auth_tokens', {
    method: 'POST',
    headers: {
      'x-goog-api-key': env.GEMINI_API_KEY,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    console.error('gemini token error', res.status, detail.slice(0, 300));
    return json({ error: 'upstream', status: res.status }, 502);
  }

  const data = await res.json();
  if (!data?.name) return json({ error: 'upstream', message: 'Thiếu token' }, 502);

  return json({ token: data.name, expiresAt: now + minutes * 60 * 1000, vip });
}

/** Cấp Agora RTC token cho 1 cuộc gọi đã tồn tại. */
async function handleAgoraToken(request, env) {
  const idToken = bearer(request);
  if (!idToken) return json({ error: 'unauthenticated' }, 401);

  const user = await verifyIdToken(idToken, env);
  if (!user) return json({ error: 'unauthenticated' }, 401);

  const body = await request.json().catch(() => ({}));
  const channel = String(body.channel ?? '');
  if (!channel.startsWith('tc-') || channel.length > 128) {
    return json({ error: 'invalid-argument', message: 'Channel không hợp lệ.' }, 400);
  }

  // Rules chỉ cho client/agent của cuộc gọi đọc document này.
  const call = await firestoreGet(`calls/${channel.slice(3)}`, idToken, env);
  if (!call) {
    return json({ error: 'permission-denied', message: 'Bạn không thuộc cuộc gọi này.' }, 403);
  }

  if (!env.AGORA_APP_ID || !env.AGORA_APP_CERTIFICATE) {
    return json({ error: 'failed-precondition', message: 'Worker chưa có cấu hình Agora.' }, 500);
  }

  const clientId = call.fields?.clientId?.stringValue;
  const uid = clientId === user.localId ? 1 : 2;
  const now = Math.floor(Date.now() / 1000);

  const token = RtcTokenBuilder.buildTokenWithUid(
    env.AGORA_APP_ID,
    env.AGORA_APP_CERTIFICATE,
    channel,
    uid,
    RtcRole.PUBLISHER,
    now + 3600,
    now + 3600,
  );

  return json({ appId: env.AGORA_APP_ID, token, uid });
}
