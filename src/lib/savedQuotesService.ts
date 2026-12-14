import { addDoc, collection, deleteDoc, doc, getDocs, limit, orderBy, query, where } from 'firebase/firestore';
import { firestore } from './firebase';
import type { SavedQuote } from '../types';

export async function saveQuote(quote: Omit<SavedQuote, 'id' | 'createdAt'>): Promise<string | null> {
  const db = firestore();
  if (!db) return null;
  const ref = await addDoc(collection(db, 'savedQuotes'), { ...quote, createdAt: Date.now() });
  return ref.id;
}

export async function loadSavedQuotes(uid: string, max = 50): Promise<SavedQuote[]> {
  const db = firestore();
  if (!db) return [];
  const q = query(collection(db, 'savedQuotes'), where('uid', '==', uid), orderBy('createdAt', 'desc'), limit(max));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ ...(d.data() as SavedQuote), id: d.id }));
}

export async function deleteSavedQuote(id: string): Promise<void> {
  const db = firestore();
  if (!db) return;
  await deleteDoc(doc(db, 'savedQuotes', id));
}
