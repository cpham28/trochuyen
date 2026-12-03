import { onSnapshot, doc } from 'firebase/firestore';
import { firestore, firebaseReady } from './firebase';
import type { UserProfile } from '../types';

/**
 * Lắng nghe realtime hồ sơ người dùng — dùng để cập nhật VIP/role
 * ngay lập tức khi admin thay đổi trong Firebase Console.
 */
export function listenToProfile(
  uid: string,
  onChange: (profile: UserProfile | null) => void,
): () => void {
  const db = firestore();
  if (!db || !firebaseReady) {
    onChange(null);
    return () => {};
  }
  return onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      if (!snap.exists()) onChange(null);
      else onChange({ ...(snap.data() as UserProfile), uid: snap.id });
    },
    () => onChange(null),
  );
}
