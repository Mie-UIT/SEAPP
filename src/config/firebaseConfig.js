/**
 * Cấu hình Firebase Web App cho MiauCook (Auth + Cloud Firestore)
 *
 * Hướng dẫn lấy thông tin điền vào đây: xem docs/firebase-setup.md
 * Lưu ý: firebaseConfig là thông tin công khai của client; bảo mật dữ liệu
 * được đảm bảo bằng Firestore Security Rules (file firestore.rules).
 */

export const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyBrIosmlPK4eUyFOC7Lyiia-0OIwAVQ5FI',
  authDomain: 'smartbep-seapp-2026.firebaseapp.com',
  projectId: 'smartbep-seapp-2026',
  storageBucket: 'smartbep-seapp-2026.firebasestorage.app',
  messagingSenderId: '1014838938157',
  appId: '1:1014838938157:web:d5402e0cab7e1f254986a4'
};

/**
 * Kiểm tra xem người dùng đã điền cấu hình Firebase thật hay chưa.
 * Nếu chưa cấu hình, app vẫn chạy bình thường ở chế độ Khách (LocalStorage).
 * @param {Object} [config=FIREBASE_CONFIG]
 * @returns {boolean}
 */
export function isFirebaseConfigured(config = FIREBASE_CONFIG) {
  if (!config || typeof config !== 'object') return false;
  const required = ['apiKey', 'authDomain', 'projectId', 'appId'];
  return required.every(key => {
    const val = String(config[key] || '').trim();
    return Boolean(val) && !val.startsWith('YOUR_');
  });
}
