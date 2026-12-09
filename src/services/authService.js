/**
 * authService.js - Quản lý đăng nhập Google, Facebook & Email qua Firebase Authentication.
 * Hoạt động an toàn ở chế độ Khách (không bắt buộc đăng nhập) khi chưa cấu hình Firebase.
 */

import { FIREBASE_CONFIG, isFirebaseConfigured } from '../config/firebaseConfig.js';

const FIREBASE_SDK_VERSION = '11.0.2';

let firebaseInstances = null;
let currentUser = null;
const authListeners = new Set();

function normalizeUser(fbUser) {
  if (!fbUser) return null;
  const providerId = fbUser.providerData?.[0]?.providerId || 'password';
  return {
    uid: fbUser.uid,
    email: fbUser.email || '',
    displayName: fbUser.displayName || fbUser.email?.split('@')[0] || 'Người dùng MiauCook',
    photoURL: fbUser.photoURL || '',
    providerId
  };
}

function notifyListeners(user) {
  authListeners.forEach(cb => {
    try {
      cb(user);
    } catch {
      // Bỏ qua lỗi callback UI
    }
  });
}

export function formatAuthError(err) {
  const code = err?.code || '';
  switch (code) {
    case 'auth/popup-closed-by-user':
      return 'Bạn đã đóng cửa sổ đăng nhập trước khi hoàn tất.';
    case 'auth/cancelled-popup-request':
      return 'Yêu cầu đăng nhập trước đó đã bị hủy.';
    case 'auth/account-exists-with-different-credential':
      return 'Email này đã được đăng ký bằng phương thức khác (ví dụ Google hoặc Email). Hãy đăng nhập bằng phương thức đó.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Email hoặc mật khẩu không chính xác.';
    case 'auth/email-already-in-use':
      return 'Email này đã được sử dụng. Hãy chuyển sang tab Đăng nhập.';
    case 'auth/weak-password':
      return 'Mật khẩu cần tối thiểu 6 ký tự.';
    case 'auth/invalid-email':
      return 'Địa chỉ email không hợp lệ.';
    case 'auth/popup-blocked':
      return 'Trình duyệt đang chặn cửa sổ bật lên (popup). Hãy cho phép popup cho trang này.';
    case 'auth/unauthorized-domain':
      return 'Tên miền hiện tại chưa được cấp quyền đăng nhập trên Firebase (Authorized domains). Hãy thêm tên miền này trong Firebase Console → Authentication → Settings.';
    default:
      return err?.message || 'Đăng nhập thất bại. Vui lòng thử lại.';
  }
}

async function defaultLoadFirebaseSdk() {
  const base = `https://www.gstatic.com/firebasejs/${FIREBASE_SDK_VERSION}`;
  const [appMod, authMod, firestoreMod] = await Promise.all([
    import(`${base}/firebase-app.js`),
    import(`${base}/firebase-auth.js`),
    import(`${base}/firebase-firestore.js`)
  ]);
  return { appMod, authMod, firestoreMod };
}

/**
 * Khởi tạo Firebase Auth & Firestore (chỉ tải SDK khi đã cấu hình FIREBASE_CONFIG).
 * @param {Object} [options]
 * @param {Function} [options.sdkLoader] - Cho phép inject mock SDK khi chạy test
 * @param {Object} [options.config]
 * @returns {Promise<{ ready: boolean, user: Object|null, reason?: string }>}
 */
export async function initFirebaseAuth(options = {}) {
  const config = options.config || FIREBASE_CONFIG;
  if (!isFirebaseConfigured(config)) {
    return { ready: false, user: null, reason: 'not_configured' };
  }

  if (firebaseInstances) {
    return { ready: true, user: currentUser };
  }

  const loadSdk = options.sdkLoader || defaultLoadFirebaseSdk;
  const { appMod, authMod, firestoreMod } = await loadSdk();

  const existingApps = typeof appMod.getApps === 'function' ? appMod.getApps() : [];
  const app = existingApps.length > 0 ? existingApps[0] : appMod.initializeApp(config);
  const auth = authMod.getAuth(app);
  const db = firestoreMod.getFirestore(app);

  firebaseInstances = { app, auth, db, authMod, firestoreMod };

  authMod.onAuthStateChanged(auth, fbUser => {
    currentUser = normalizeUser(fbUser);
    notifyListeners(currentUser);
  });

  currentUser = normalizeUser(auth.currentUser);
  return { ready: true, user: currentUser };
}

export function getFirebaseContext() {
  return firebaseInstances;
}

export function getCurrentAuthUser() {
  return currentUser;
}

export function onAuthUserChanged(listener) {
  if (typeof listener !== 'function') return () => {};
  authListeners.add(listener);
  return () => authListeners.delete(listener);
}

function assertConfigured() {
  if (!firebaseInstances) {
    throw new Error('Chưa cấu hình Firebase. Hãy điền firebaseConfig trong src/config/firebaseConfig.js (xem docs/firebase-setup.md).');
  }
  return firebaseInstances;
}

export async function signInWithGoogle() {
  await initFirebaseAuth();
  const { auth, authMod } = assertConfigured();
  try {
    const provider = new authMod.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    const cred = await authMod.signInWithPopup(auth, provider);
    currentUser = normalizeUser(cred.user);
    notifyListeners(currentUser);
    return currentUser;
  } catch (err) {
    throw new Error(formatAuthError(err));
  }
}

export async function signInWithFacebook() {
  await initFirebaseAuth();
  const { auth, authMod } = assertConfigured();
  try {
    const provider = new authMod.FacebookAuthProvider();
    provider.addScope('email');
    const cred = await authMod.signInWithPopup(auth, provider);
    currentUser = normalizeUser(cred.user);
    notifyListeners(currentUser);
    return currentUser;
  } catch (err) {
    throw new Error(formatAuthError(err));
  }
}

export async function signInWithEmail(email, password) {
  await initFirebaseAuth();
  const { auth, authMod } = assertConfigured();
  try {
    const cred = await authMod.signInWithEmailAndPassword(auth, String(email || '').trim(), String(password || ''));
    currentUser = normalizeUser(cred.user);
    notifyListeners(currentUser);
    return currentUser;
  } catch (err) {
    throw new Error(formatAuthError(err));
  }
}

export async function registerWithEmail(email, password, displayName = '') {
  await initFirebaseAuth();
  const { auth, authMod } = assertConfigured();
  try {
    const cred = await authMod.createUserWithEmailAndPassword(auth, String(email || '').trim(), String(password || ''));
    if (displayName && typeof authMod.updateProfile === 'function') {
      await authMod.updateProfile(cred.user, { displayName: String(displayName).trim() });
    }
    currentUser = normalizeUser(cred.user);
    notifyListeners(currentUser);
    return currentUser;
  } catch (err) {
    throw new Error(formatAuthError(err));
  }
}

export async function signOutUser() {
  if (!firebaseInstances) {
    currentUser = null;
    notifyListeners(null);
    return;
  }
  const { auth, authMod } = firebaseInstances;
  await authMod.signOut(auth);
  currentUser = null;
  notifyListeners(null);
}

/**
 * Đặt lại trạng thái nội bộ (phục vụ unit test).
 */
export function resetAuthStateForTest() {
  firebaseInstances = null;
  currentUser = null;
  authListeners.clear();
}
