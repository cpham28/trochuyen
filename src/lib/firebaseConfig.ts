/**
 * ⚠️ CẤU HÌNH FIREBASE — điền thông tin từ Firebase Console của bạn.
 *
 * Cách lấy: Firebase Console → Project settings → Your apps → Web app →
 * SDK setup and configuration → Config → copy các giá trị vào đây.
 *
 * Tài khoản miễn phí: https://console.firebase.google.com
 */
export const firebaseConfig = {
  apiKey: 'YOUR_API_KEY',
  authDomain: 'YOUR_PROJECT.firebaseapp.com',
  projectId: 'YOUR_PROJECT_ID',
  storageBucket: 'YOUR_PROJECT.appspot.com',
  messagingSenderId: 'YOUR_SENDER_ID',
  appId: 'YOUR_APP_ID',
  // (Tuỳ chọn) reCAPTCHA v3 site key cho App Check — chỉ dùng cho web.
  // Lấy từ Firebase Console → App Check → Register app (Web).
  appCheckKey: 'YOUR_RECAPTCHA_SITE_KEY',
};

/** Kiểm tra cấu hình đã được điền chưa. */
export const isFirebaseConfigured = firebaseConfig.projectId !== 'YOUR_PROJECT_ID';
