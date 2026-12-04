/**
 * ⚠️ CẤU HÌNH FIREBASE — điền thông tin từ Firebase Console của bạn.
 *
 * Cách lấy: Firebase Console → Project settings → Your apps → Web app →
 * SDK setup and configuration → Config → copy các giá trị vào đây.
 *
 * Tài khoản miễn phí: https://console.firebase.google.com
 */
export const firebaseConfig = {
  apiKey: 'AIzaSyCaqT7duoe8fxI4c7zkstbgURTKV_xHGpo',
  authDomain: 'talk-4b4b0.firebaseapp.com',
  projectId: 'talk-4b4b0',
  storageBucket: 'talk-4b4b0.firebasestorage.app',
  messagingSenderId: '19272400044',
  appId: '1:19272400044:android:14fd06b15bf12748d7b309',
  // (Tuỳ chọn) reCAPTCHA v3 site key cho App Check — chỉ dùng cho web.
  // Lấy từ Firebase Console → App Check → Register app (Web).
  appCheckKey: 'YOUR_RECAPTCHA_SITE_KEY',
};

/** Kiểm tra cấu hình đã được điền chưa. */
export const isFirebaseConfigured = firebaseConfig.projectId !== 'YOUR_PROJECT_ID';
