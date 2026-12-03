import { collection, getDocs, query, where, orderBy } from 'firebase/firestore';
import type { Topic } from '../types';
import { firestore, firebaseReady } from './firebase';
import { DEFAULT_TOPICS } from './topics';

/**
 * Service chủ đề: đọc danh sách chủ đề từ Firestore; nếu chưa cấu hình
 * Firebase hoặc lỗi mạng thì dùng dữ liệu seed local.
 */
export async function loadTopics(): Promise<Topic[]> {
  if (!firebaseReady) return DEFAULT_TOPICS;
  try {
    const db = firestore();
    if (!db) return DEFAULT_TOPICS;
    const snap = await getDocs(
      query(collection(db, 'topics'), where('active', '==', true), orderBy('order', 'asc')),
    );
    if (snap.empty) return DEFAULT_TOPICS;
    const topics = snap.docs.map((d) => ({ ...(d.data() as Topic), id: d.id }));
    return topics.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  } catch {
    return DEFAULT_TOPICS;
  }
}
