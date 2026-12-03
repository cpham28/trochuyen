import {
  doc,
  getDoc,
  getDocs,
  updateDoc,
  collection,
  query,
  where,
  limit,
} from 'firebase/firestore';
import { firestore, firebaseReady } from './firebase';
import type { UserProfile } from '../types';
import { AGENT_OFFLINE_AFTER_SECONDS } from './config';

/** Sinh mã agent dạng AG-XXXX (4 số). */
export function generateAgentCode(): string {
  const n = Math.floor(1000 + Math.random() * 9000);
  return `AG-${n}`;
}

/** Agent có đang online không (dựa vào isOnline + lastSeen). */
export function isAgentOnline(profile: UserProfile, nowMs = Date.now()): boolean {
  if (!profile.isOnline) return false;
  const last = profile.lastSeen ?? 0;
  return nowMs - last < AGENT_OFFLINE_AFTER_SECONDS * 1000;
}

/** Trạng thái hiển thị của agent. */
export function agentDisplayStatus(profile: UserProfile): 'online' | 'busy' | 'offline' {
  if (!isAgentOnline(profile)) return 'offline';
  if (profile.isBusy) return 'busy';
  return 'online';
}

/** Tìm agent theo mã (AG-xxxx). */
export async function findAgentByCode(code: string): Promise<UserProfile | null> {
  const db = firestore();
  if (!db) return null;
  const normalized = code.trim().toUpperCase();
  const q = query(collection(db, 'users'), where('agentCode', '==', normalized), limit(1));
  const snap = await getDocs(q);
  if (snap.empty) return null;
  return snap.docs[0].data() as UserProfile;
}

/** Lấy profile agent theo uid. */
export async function getAgent(uid: string): Promise<UserProfile | null> {
  const db = firestore();
  if (!db) return null;
  const snap = await getDoc(doc(db, 'users', uid));
  if (!snap.exists()) return null;
  return snap.data() as UserProfile;
}

/**
 * Cập nhật trạng thái trực tuyến của agent (dùng cho toggle + heartbeat).
 * Rules chỉ cho agent tự sửa các key isOnline/lastSeen trên hồ sơ mình.
 */
export async function setAgentOnline(uid: string, online: boolean): Promise<void> {
  const db = firestore();
  if (!db) return;
  await updateDoc(doc(db, 'users', uid), {
    isOnline: online,
    lastSeen: Date.now(),
  });
}

/** Danh sách agent online (dùng khi VIP duyệt chọn agent). */
export async function listOnlineAgents(max = 30): Promise<UserProfile[]> {
  const db = firestore();
  if (!db || !firebaseReady) return [];
  const q = query(
    collection(db, 'users'),
    where('role', '==', 'agent'),
    where('isOnline', '==', true),
    limit(max),
  );
  const snap = await getDocs(q);
  const now = Date.now();
  const agents = snap.docs
    .map((d) => d.data() as UserProfile)
    .filter((a) => isAgentOnline(a, now));
  // Online trước, VIP trước
  agents.sort((a, b) => Number(a.isBusy ?? false) - Number(b.isBusy ?? false));
  return agents.slice(0, max);
}
