import { deleteDoc, doc, getDoc, setDoc } from 'firebase/firestore';
import { firestore } from './firebase';
import type { UserMemory } from '../types';

export async function loadUserMemory(uid: string): Promise<UserMemory | null> {
  const db = firestore();
  if (!db) return null;
  const snap = await getDoc(doc(db, 'userMemory', uid));
  if (!snap.exists()) return null;
  return snap.data() as UserMemory;
}

export async function saveUserMemory(uid: string, memory: Omit<UserMemory, 'uid' | 'updatedAt'>): Promise<void> {
  const db = firestore();
  if (!db) return;
  await setDoc(doc(db, 'userMemory', uid), { ...memory, uid, updatedAt: Date.now() }, { merge: true });
}

export async function clearUserMemory(uid: string): Promise<void> {
  const db = firestore();
  if (!db) return;
  await deleteDoc(doc(db, 'userMemory', uid));
}

export function memoryToPrompt(memory: UserMemory | null | undefined): string {
  if (!memory?.enabled) return '';
  const parts: string[] = [];
  if (memory.nickname?.trim()) parts.push(`Người dùng muốn được gọi: ${memory.nickname.trim()}`);
  if (memory.concerns?.trim()) parts.push(`Điều đang lo lắng: ${memory.concerns.trim()}`);
  if (memory.preferences?.trim()) parts.push(`Điều nên lưu ý khi trò chuyện: ${memory.preferences.trim()}`);
  if (!parts.length) return '';
  return `\n\nThông tin người dùng đã cho phép ghi nhớ (chỉ dùng để trò chuyện phù hợp hơn):\n- ${parts.join('\n- ')}`;
}
