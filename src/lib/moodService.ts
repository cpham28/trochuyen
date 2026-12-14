import { addDoc, collection, getDocs, limit, orderBy, query, where } from 'firebase/firestore';
import { firestore } from './firebase';
import type { MoodLog } from '../types';

export async function saveMoodLog(log: Omit<MoodLog, 'id' | 'createdAt'>): Promise<string | null> {
  const db = firestore();
  if (!db) return null;
  const ref = await addDoc(collection(db, 'moodLogs'), { ...log, createdAt: Date.now() });
  return ref.id;
}

export async function loadMoodLogs(uid: string, max = 20): Promise<MoodLog[]> {
  const db = firestore();
  if (!db) return [];
  const q = query(collection(db, 'moodLogs'), where('uid', '==', uid), orderBy('createdAt', 'desc'), limit(max));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ ...(d.data() as MoodLog), id: d.id }));
}
