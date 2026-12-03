import { initializeApp, getApps, getApp } from 'firebase/app';
import { initializeAuth, getAuth, type Auth, getReactNativePersistence } from '@firebase/auth';
import { getFirestore, type Firestore } from 'firebase/firestore';
import { getFunctions, type Functions } from 'firebase/functions';
import { initializeAppCheck, ReCaptchaV3Provider } from 'firebase/app-check';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { firebaseConfig, isFirebaseConfigured } from './firebaseConfig';

let app: ReturnType<typeof initializeApp> | null = null;
let authDb: Auth | null = null;
let db: Firestore | null = null;
let fns: Functions | null = null;

/** Khởi tạo Firebase (chỉ 1 lần). Chưa cấu hình → giữ null và app chạy ở chế độ demo. */
export function initFirebase(): void {
  if (!isFirebaseConfigured || app) return;
  app = getApps().length ? getApp() : initializeApp(firebaseConfig);
  try {
    authDb = initializeAuth(app, {
      persistence: getReactNativePersistence(AsyncStorage),
    });
  } catch {
    authDb = getAuth(app);
  }
  db = getFirestore(app);
  fns = getFunctions(app, 'asia-southeast1');
  // App Check (web): chỉ bật nếu có appCheckKey trong config; native bỏ qua
  const cfg = firebaseConfig as { appCheckKey?: string };
  if (typeof window !== 'undefined' && cfg.appCheckKey && cfg.appCheckKey !== 'YOUR_RECAPTCHA_SITE_KEY') {
    try {
      initializeAppCheck(app, {
        provider: new ReCaptchaV3Provider(cfg.appCheckKey),
        isTokenAutoRefreshEnabled: true,
      });
    } catch {
      // bỏ qua — App Check không bắt buộc ở phase hiện tại
    }
  }
}

initFirebase();

/** Auth instance (null nếu chưa cấu hình Firebase). */
export function auth(): Auth | null {
  return authDb;
}

/** Firestore instance (null nếu chưa cấu hình Firebase). */
export function firestore(): Firestore | null {
  return db;
}

/** Cloud Functions instance (null nếu chưa cấu hình Firebase). */
export function functions(): Functions | null {
  return fns;
}

export const firebaseReady = isFirebaseConfigured;
