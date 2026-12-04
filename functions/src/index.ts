import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { defineSecret } from 'firebase-functions/params';
import { getFirestore } from 'firebase-admin/firestore';
import { initializeApp } from 'firebase-admin/app';
import { onSchedule } from 'firebase-functions/v2/scheduler';

initializeApp();

const GEMINI_API_KEY = defineSecret('GEMINI_API_KEY');
const AGORA_APP_ID = defineSecret('AGORA_APP_ID');
const AGORA_APP_CERTIFICATE = defineSecret('AGORA_APP_CERTIFICATE');

const GEMINI_LIVE_MODEL = 'gemini-4-live';
const GUEST_CALL_LIMIT_MINUTES = 10;
const GUEST_DAILY_CALL_LIMIT = 3;
const MEMBER_TOKEN_MINUTES = 30;
const QUEUE_TIMEOUT_MINUTES = 5;

/**
 * Cấp ephemeral token Gemini Live cho một cuộc gọi AI.
 * - Guest (không auth): gửi deviceId — server đếm lượt trong collection
 *   `guestUsage` (3 lượt/ngày/thiết bị), token 10 phút.
 *   Lưu ý: đây là giới hạn "best effort" phase 1 — khách có thể xoá app data
 *   để đổi deviceId. Cân nhắc App Check + fingerprint sau này.
 * - Member/VIP: token 30 phút.
 * Token bị khóa config: model + AUDIO only — client không thể đổi
 * system instruction qua token.
 */
export const issueAiToken = onCall(
  { secrets: [GEMINI_API_KEY], region: 'asia-southeast1' },
  async (request) => {
    const auth = request.auth;
    const db = getFirestore();

    let minutes: number;
    let isVip = false;

    if (!auth) {
      // ---- Guest: giới hạn theo deviceId, đếm server-side ----
      const deviceId = String(request.data?.deviceId ?? '').trim();
      if (!/^[A-Za-z0-9_-]{8,64}$/.test(deviceId)) {
        throw new HttpsError('invalid-argument', 'Thiếu deviceId hợp lệ cho khách.');
      }
      const todayKey = new Date().toISOString().slice(0, 10); // YYYY-MM-DD (UTC)
      const usageRef = db.collection('guestUsage').doc(`${deviceId}:${todayKey}`);
      try {
        await db.runTransaction(async (tx) => {
          const snap = await tx.get(usageRef);
          const count = Number(snap.data()?.count ?? 0);
          if (count >= GUEST_DAILY_CALL_LIMIT) {
            throw new HttpsError(
              'resource-exhausted',
              'Bạn đã dùng hết lượt gọi AI miễn phí hôm nay.',
            );
          }
          tx.set(usageRef, { count: count + 1, updatedAt: Date.now() }, { merge: true });
        });
      } catch (e) {
        if (e instanceof HttpsError) throw e;
        throw new HttpsError('internal', 'Không kiểm tra được hạn mức khách.');
      }
      minutes = GUEST_CALL_LIMIT_MINUTES;
    } else {
      // ---- Member/VIP ----
      const userSnap = await db.collection('users').doc(auth.uid).get();
      const user = userSnap.data();
      if (!user) {
        throw new HttpsError('failed-precondition', 'Hồ sơ người dùng chưa tồn tại.');
      }
      isVip = user?.vip === true;
      minutes = MEMBER_TOKEN_MINUTES;
    }

    const apiKey = GEMINI_API_KEY.value();
    const expireTime = new Date(Date.now() + minutes * 60 * 1000).toISOString();
    const newSessionExpireTime = new Date(Date.now() + 60 * 1000).toISOString();

    const body = {
      uses: 1,
      expireTime,
      newSessionExpireTime,
      bidiGenerateContentSetup: {
        model: `models/${GEMINI_LIVE_MODEL}`,
        sessionResumption: {},
        generationConfig: {
          responseModalities: ['AUDIO'],
        },
      },
    };

    const res = await fetch('https://generativelanguage.googleapis.com/v1beta/auth_tokens', {
      method: 'POST',
      headers: {
        'x-goog-api-key': apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      throw new HttpsError('internal', `Gemini token error: ${res.status}`);
    }
    const data = (await res.json()) as { name?: string };

    return {
      token: data.name,
      expiresAt: Date.now() + minutes * 60 * 1000,
      vip: isVip,
    };
  },
);

/**
 * Cấp Agora RTC token cho cuộc gọi client ↔ agent.
 * Channel = "tc-{callId}". Chỉ cấp khi call tồn tại và user là
 * client của call đó hoặc agent đã nhận call.
 */
export const issueAgoraToken = onCall(
  { secrets: [AGORA_APP_ID, AGORA_APP_CERTIFICATE], region: 'asia-southeast1' },
  async (request) => {
    const auth = request.auth;
    if (!auth) {
      throw new HttpsError('unauthenticated', 'Cần đăng nhập.');
    }
    const callId = String(request.data?.channel ?? '');
    if (!callId.startsWith('tc-')) {
      throw new HttpsError('invalid-argument', 'Channel không hợp lệ.');
    }

    const db = getFirestore();
    const callSnap = await db.collection('calls').doc(callId.slice(3)).get();
    const call = callSnap.data();
    if (!call) {
      throw new HttpsError('not-found', 'Cuộc gọi không tồn tại.');
    }
    const isParticipant = call.clientId === auth.uid || call.agentId === auth.uid;
    if (!isParticipant) {
      throw new HttpsError('permission-denied', 'Bạn không thuộc cuộc gọi này.');
    }

    // Mỗi bên một uid cố định để tránh conflict voice trong cùng channel
    const uid = call.clientId === auth.uid ? 1 : 2;

    const appId = AGORA_APP_ID.value();
    const appCertificate = AGORA_APP_CERTIFICATE.value();

    const { RtcTokenBuilder, RtcRole } = await import('agora-token');
    const token = RtcTokenBuilder.buildTokenWithUid(
      appId,
      appCertificate,
      callId,
      uid,
      RtcRole.PUBLISHER,
      Math.floor(Date.now() / 1000) + 3600,
      Math.floor(Date.now() / 1000) + 3600,
    );
    return { appId, token, uid };
  },
);

/**
 * Cập nhật lastSeen cho agent khi heartbeat.
 */
export const agentHeartbeat = onCall({ region: 'asia-southeast1' }, async (request) => {
  const auth = request.auth;
  if (!auth) throw new HttpsError('unauthenticated', 'Cần đăng nhập.');
  const db = getFirestore();
  const ref = db.collection('users').doc(auth.uid);
  const snap = await ref.get();
  if (snap.data()?.role !== 'agent') {
    throw new HttpsError('permission-denied', 'Chỉ agent.');
  }
  await ref.update({ isOnline: true, lastSeen: Date.now() });
  return { ok: true };
});

/**
 * Tự đánh dấu cuộc gọi "missed" khi chờ quá lâu (chạy mỗi phút).
 */
export const cleanupStaleCalls = onSchedule(
  { schedule: 'every 1 minutes', region: 'asia-southeast1' },
  async () => {
    const db = getFirestore();
    const cutoff = Date.now() - QUEUE_TIMEOUT_MINUTES * 60 * 1000;
    const snap = await db
      .collection('calls')
      .where('type', '==', 'human')
      .where('status', '==', 'waiting')
      .where('createdAt', '<', cutoff)
      .get();
    if (snap.empty) return;
    const batch = db.batch();
    snap.forEach((d) => {
      batch.update(d.ref, { status: 'missed', endedAt: Date.now(), endedBy: 'timeout' });
    });
    await batch.commit();
  },
);
