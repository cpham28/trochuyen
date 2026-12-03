import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  startAfter,
  updateDoc,
  where,
  limit,
  Timestamp,
  type QueryDocumentSnapshot,
  type DocumentData,
} from 'firebase/firestore';
import { firestore } from './firebase';
import type { CallDoc, ChatMessage, UserProfile } from '../types';
import { QUEUE_TIMEOUT_MINUTES } from './config';

/**
 * Service cuộc gọi — quản lý vòng đời cuộc gọi Firestore
 * (hàng chờ, kết nối agent, kết thúc, lịch sử).
 */

/** Tạo cuộc gọi AI mới (guest hoặc member). */
export async function createAiCall(params: {
  clientId: string;
  clientName: string;
  clientVip: boolean;
  guest: boolean;
  topicId?: string;
}): Promise<string> {
  const db = firestore();
  if (!db) throw new Error('Chưa cấu hình Firebase');
  const call: Partial<CallDoc> = {
    type: 'ai',
    topicId: params.topicId ?? undefined,
    clientId: params.clientId,
    clientName: params.clientName,
    clientVip: params.clientVip,
    guest: params.guest,
    status: 'active',
    createdAt: Date.now(),
    startedAt: Date.now(),
    transcript: [],
  };
  const ref = await addDoc(collection(db, 'calls'), call);
  return ref.id;
}

/** Tạo cuộc gọi gặp agent — vào hàng chờ. */
export async function createAgentCall(params: {
  clientId: string;
  clientName: string;
  clientVip: boolean;
  guest: boolean;
  topicId?: string;
  queueType: 'common' | 'vip-private';
  requestedAgentId?: string | null;
  requestedAgentCode?: string | null;
}): Promise<string> {
  const db = firestore();
  if (!db) throw new Error('Chưa cấu hình Firebase');
  const call: Partial<CallDoc> = {
    type: 'human',
    topicId: params.topicId ?? undefined,
    clientId: params.clientId,
    clientName: params.clientName,
    clientVip: params.clientVip,
    guest: params.guest,
    status: 'waiting',
    queueType: params.queueType,
    requestedAgentId: params.requestedAgentId ?? null,
    requestedAgentCode: params.requestedAgentCode ?? null,
    agentId: null,
    agentName: null,
    createdAt: Date.now(),
    transcript: [],
  };
  const ref = await addDoc(collection(db, 'calls'), call);
  return ref.id;
}

/** Lắng nghe realtime một cuộc gọi. */
export function watchCall(
  callId: string,
  onChange: (call: CallDoc | null) => void,
  onError?: (e: Error) => void,
): () => void {
  const db = firestore();
  if (!db) {
    onChange(null);
    return () => {};
  }
  return onSnapshot(
    doc(db, 'calls', callId),
    (snap) => {
      if (!snap.exists()) onChange(null);
      else onChange({ ...(snap.data() as CallDoc), id: snap.id } as CallDoc);
    },
    (err) => onError?.(err),
  );
}

/** Agent nhận cuộc gọi đang chờ. */
export async function acceptCall(callId: string, agent: UserProfile): Promise<boolean> {
  const db = firestore();
  if (!db) throw new Error('Chưa cấu hình Firebase');
  const ref = doc(db, 'calls', callId);
  const snap = await getDoc(ref);
  if (!snap.exists()) return false;
  const call = snap.data() as CallDoc;
  if (call.status !== 'waiting') return false;
  await updateDoc(ref, {
    status: 'active',
    agentId: agent.uid,
    agentName: agent.displayName,
    startedAt: Date.now(),
  });
  await updateDoc(doc(db, 'users', agent.uid), {
    isBusy: true,
    activeCallId: callId,
  });
  return true;
}

/** Kết thúc cuộc gọi. */
export async function endCall(callId: string, endedBy: string): Promise<void> {
  const db = firestore();
  if (!db) throw new Error('Chưa cấu hình Firebase');
  const ref = doc(db, 'calls', callId);
  const snap = await getDoc(ref);
  const call = snap.exists() ? (snap.data() as CallDoc) : null;
  const now = Date.now();
  const patch: Record<string, unknown> = {
    status: 'ended',
    endedAt: now,
    endedBy,
  };
  if (call?.startedAt) {
    patch.durationSec = Math.round((now - call.startedAt) / 1000);
  }
  await updateDoc(ref, patch);
  // Giải phóng trạng thái agent
  if (call?.agentId) {
    await updateDoc(doc(db, 'users', call.agentId), {
      isBusy: false,
      activeCallId: null,
    });
  }
}

/** Hủy hàng chờ (user rút lui). */
export async function cancelWaitingCall(callId: string): Promise<void> {
  const db = firestore();
  if (!db) return;
  await updateDoc(doc(db, 'calls', callId), {
    status: 'missed',
    endedAt: Date.now(),
    endedBy: 'client-cancel',
  });
}

/** Danh sách cuộc gọi chờ cho agent (ưu tiên VIP + hàng chờ riêng). */
export function watchAgentQueue(
  agent: Pick<UserProfile, 'uid'>,
  onChange: (calls: (CallDoc & { id: string })[]) => void,
  onError?: (e: Error) => void,
): () => void {
  const db = firestore();
  if (!db) {
    onChange([]);
    return () => {};
  }
  const cutoff = Date.now() - QUEUE_TIMEOUT_MINUTES * 60 * 1000;
  const q = query(
    collection(db, 'calls'),
    where('type', '==', 'human'),
    where('status', '==', 'waiting'),
    where('createdAt', '>=', cutoff),
    orderBy('createdAt', 'asc'),
    limit(50),
  );
  return onSnapshot(
    q,
    (snap) => {
      const calls = snap.docs.map((d) => ({ ...(d.data() as CallDoc), id: d.id }));
      // Sắp xếp: VIP chọn mình > VIP chung > thường chọn mình > thường
      calls.sort((a, b) => agentRank(a, agent.uid) - agentRank(b, agent.uid));
      onChange(calls);
    },
    (err) => onError?.(err),
  );
}

function agentRank(call: CallDoc & { id: string }, agentUid: string): number {
  const requestedMe = call.requestedAgentId === agentUid;
  if (call.clientVip && requestedMe) return 0;
  if (call.clientVip) return 1;
  if (requestedMe) return 2;
  return 3;
}

/** Lịch sử cuộc gọi của user (trang đầu). */
export async function loadCallHistory(uid: string, max = 20): Promise<(CallDoc & { id: string })[]> {
  const page = await loadCallHistoryPage(uid, null, max);
  return page.items;
}

/** Lịch sử cuộc gọi của user — phân trang theo cursor. */
export async function loadCallHistoryPage(
  uid: string,
  cursor: QueryDocumentSnapshot<DocumentData> | null,
  max = 20,
): Promise<{ items: (CallDoc & { id: string })[]; cursor: QueryDocumentSnapshot<DocumentData> | null }> {
  const db = firestore();
  if (!db) return { items: [], cursor: null };
  let q = query(
    collection(db, 'calls'),
    where('clientId', '==', uid),
    orderBy('createdAt', 'desc'),
    limit(max),
  );
  if (cursor) q = query(q, startAfter(cursor));
  const snap = await getDocs(q);
  const items = snap.docs.map((d) => ({ ...(d.data() as CallDoc), id: d.id }));
  const nextCursor = snap.docs.length ? snap.docs[snap.docs.length - 1] : null;
  return { items, cursor: nextCursor };
}

/** Gắn transcript vào cuộc gọi. */
export async function appendTranscript(
  callId: string,
  line: { from: 'client' | 'ai' | 'agent' | 'system'; text: string; at: number },
): Promise<void> {
  const db = firestore();
  if (!db) return;
  const ref = doc(db, 'calls', callId);
  // Dùng transaction để tránh lost update khi flush định kỳ + hangUp cùng lúc
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) return;
    const current = (snap.data() as CallDoc).transcript ?? [];
    const next = [...current, line].slice(-400);
    tx.update(ref, { transcript: next });
  }).catch(() => {
    // ignore — không làm gián đoạn cuộc gọi
  });
}

/** Lấy số vị trí trong hàng chờ của user. */
export async function getQueuePosition(callId: string): Promise<number> {
  const db = firestore();
  if (!db) return 1;
  const snap = await getDoc(doc(db, 'calls', callId));
  if (!snap.exists()) return 1;
  const me = snap.data() as CallDoc;
  const q = query(
    collection(db, 'calls'),
    where('type', '==', 'human'),
    where('status', '==', 'waiting'),
    orderBy('createdAt', 'asc'),
    limit(100),
  );
  const all = await getDocs(q);
  let ahead = 0;
  for (const d of all.docs) {
    const other = d.data() as CallDoc;
    if (d.id === callId) continue;
    const otherRank = other.clientVip ? 0 : 1;
    const myRank = me.clientVip ? 0 : 1;
    if (otherRank < myRank) ahead++;
    else if (otherRank === myRank && other.createdAt < me.createdAt) ahead++;
  }
  return ahead + 1;
}

export { Timestamp };

/** Gửi tin nhắn chat text song song trong cuộc gọi. */
export async function sendChatMessage(
  callId: string,
  sender: 'client' | 'agent',
  text: string,
): Promise<void> {
  const db = firestore();
  if (!db) return;
  await addDoc(collection(db, 'calls', callId, 'messages'), {
    sender,
    text,
    createdAt: Date.now(),
  });
}

/** Lắng nghe chat text song song trong cuộc gọi (realtime). */
export function watchChatMessages(
  callId: string,
  onChange: (msgs: ChatMessage[]) => void,
): () => void {
  const db = firestore();
  if (!db) {
    onChange([]);
    return () => {};
  }
  const q = query(
    collection(db, 'calls', callId, 'messages'),
    orderBy('createdAt', 'asc'),
    limit(200),
  );
  return onSnapshot(
    q,
    (snap) => onChange(snap.docs.map((d) => ({ ...(d.data() as ChatMessage), id: d.id }))),
    () => onChange([]),
  );
}
