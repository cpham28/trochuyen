import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  setDoc,
  serverTimestamp,
} from 'firebase/firestore';
import { auth, firestore, firebaseReady } from './firebase';
import type { UserProfile, UserRole } from '../types';

let cachedProfile: UserProfile | null = null;

export function getCachedProfile(): UserProfile | null {
  return cachedProfile;
}

function profileFromAuth(user: User, role: UserRole = 'client'): UserProfile {
  return {
    uid: user.uid,
    displayName: user.displayName || (user.email ? user.email.split('@')[0] : 'Bạn mới'),
    email: user.email ?? undefined,
    role,
    vip: false,
  };
}

/** Tạo document users/{uid} nếu chưa có. */
async function ensureUserDoc(user: User, role: UserRole = 'client'): Promise<UserProfile> {
  const db = firestore();
  if (!db) throw new Error('Firestore chưa sẵn sàng');
  const ref = doc(db, 'users', user.uid);
  const snap = await getDoc(ref);
  if (!snap.exists()) {
    const profile: Partial<UserProfile> = {
      uid: user.uid,
      displayName: user.displayName || (user.email ? user.email.split('@')[0] : 'Bạn mới'),
      email: user.email ?? undefined,
      role,
      vip: false,
      createdAt: Date.now(),
    };
    await setDoc(ref, profile);
    return { ...profile, uid: user.uid } as UserProfile;
  }
  return snap.data() as UserProfile;
}

/** Đồng bộ profile Firestore best-effort — không chặn đăng nhập nếu Firestore lỗi. */
async function syncUserDoc(user: User, role: UserRole = 'client'): Promise<UserProfile> {
  try {
    const profile = await ensureUserDoc(user, role);
    cachedProfile = profile;
    return profile;
  } catch (e) {
    console.warn('[auth] Không đồng bộ được hồ sơ Firestore, dùng profile tạm:', e);
    const fallback = profileFromAuth(user, role);
    cachedProfile = fallback;
    return fallback;
  }
}

/** Đăng ký tài khoản mới (mặc định là client). */
export async function registerAccount(
  email: string,
  password: string,
  displayName: string,
): Promise<void> {
  if (!firebaseReady) throw new Error('Chưa cấu hình Firebase');
  const a = auth();
  if (!a) throw new Error('Auth chưa sẵn sàng');
  const cred = await createUserWithEmailAndPassword(a, email, password);
  try {
    await updateProfile(cred.user, { displayName });
  } catch (e) {
    console.warn('[auth] Không cập nhật được displayName:', e);
  }
  await syncUserDoc({ ...cred.user, displayName } as User, 'client');
}

/** Đăng nhập. */
export async function loginAccount(email: string, password: string): Promise<void> {
  if (!firebaseReady) throw new Error('Chưa cấu hình Firebase');
  const a = auth();
  if (!a) throw new Error('Auth chưa sẵn sàng');
  const cred = await signInWithEmailAndPassword(a, email, password);
  await syncUserDoc(cred.user, 'client');
}

/** Đăng xuất. */
export async function logout(): Promise<void> {
  cachedProfile = null;
  const a = auth();
  if (a) await signOut(a);
}

/** Lắng nghe trạng thái đăng nhập; trả về hủy lắng nghe. */
export function watchAuth(
  onChange: (user: UserProfile | null) => void,
): () => void {
  const a = auth();
  if (!a || !firebaseReady) {
    onChange(null);
    return () => {};
  }
  return onAuthStateChanged(a, async (user) => {
    if (!user) {
      cachedProfile = null;
      onChange(null);
      return;
    }
    try {
      const profile = await ensureUserDoc(user, 'client');
      cachedProfile = profile;
      onChange(profile);
    } catch {
      // fallback: profile tối thiểu từ auth user
      const fallback: UserProfile = {
        uid: user.uid,
        displayName: user.displayName || 'Bạn',
        email: user.email ?? undefined,
        role: 'client',
        vip: false,
      };
      cachedProfile = fallback;
      onChange(fallback);
    }
  });
}

/** Làm mới hồ sơ (ví dụ sau khi admin gán VIP). */
export async function refreshProfile(uid: string): Promise<UserProfile | null> {
  const db = firestore();
  if (!db) return null;
  const snap = await getDoc(doc(db, 'users', uid));
  if (!snap.exists()) return null;
  const profile = snap.data() as UserProfile;
  cachedProfile = profile;
  return profile;
}

export { serverTimestamp };
