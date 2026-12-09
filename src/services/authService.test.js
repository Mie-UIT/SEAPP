import test from 'node:test';
import assert from 'node:assert/strict';
import { isFirebaseConfigured } from '../config/firebaseConfig.js';
import {
  initFirebaseAuth,
  getCurrentAuthUser,
  signInWithGoogle,
  signInWithFacebook,
  signOutUser,
  formatAuthError,
  resetAuthStateForTest
} from './authService.js';

function createMockSdk() {
  let stateCb = null;
  const auth = { currentUser: null };
  return {
    appMod: {
      getApps: () => [],
      initializeApp: cfg => ({ cfg })
    },
    authMod: {
      getAuth: () => auth,
      onAuthStateChanged: (_a, cb) => { stateCb = cb; return () => {}; },
      GoogleAuthProvider: class { setCustomParameters() {} },
      FacebookAuthProvider: class { addScope() {} },
      signInWithPopup: async (_a, provider) => {
        const isFb = provider.constructor.name.includes('Facebook');
        const user = {
          uid: isFb ? 'fb_user_1' : 'gg_user_1',
          email: isFb ? 'fb@example.com' : 'gg@example.com',
          displayName: isFb ? 'Người dùng Facebook' : 'Người dùng Google',
          photoURL: '',
          providerData: [{ providerId: isFb ? 'facebook.com' : 'google.com' }]
        };
        auth.currentUser = user;
        if (stateCb) stateCb(user);
        return { user };
      },
      signOut: async () => {
        auth.currentUser = null;
        if (stateCb) stateCb(null);
      }
    },
    firestoreMod: {
      getFirestore: () => ({})
    }
  };
}

test('1. Chưa cấu hình Firebase vẫn trả ready=false an toàn cho chế độ Khách', async () => {
  resetAuthStateForTest();
  assert.equal(isFirebaseConfigured({ apiKey: 'YOUR_FIREBASE_API_KEY' }), false);

  const res = await initFirebaseAuth({ config: { apiKey: 'YOUR_FIREBASE_API_KEY' } });
  assert.equal(res.ready, false);
  assert.equal(res.reason, 'not_configured');
  assert.equal(getCurrentAuthUser(), null);
});

test('2. Đăng nhập Google, Facebook và đăng xuất cập nhật đúng thông tin người dùng', async () => {
  resetAuthStateForTest();
  const validConfig = {
    apiKey: 'real-key',
    authDomain: 'smartbep.firebaseapp.com',
    projectId: 'smartbep',
    appId: '1:123:web:abc'
  };
  assert.equal(isFirebaseConfigured(validConfig), true);

  const initRes = await initFirebaseAuth({
    config: validConfig,
    sdkLoader: async () => createMockSdk()
  });
  assert.equal(initRes.ready, true);

  const ggUser = await signInWithGoogle();
  assert.equal(ggUser.uid, 'gg_user_1');
  assert.equal(ggUser.providerId, 'google.com');

  const fbUser = await signInWithFacebook();
  assert.equal(fbUser.uid, 'fb_user_1');
  assert.equal(fbUser.providerId, 'facebook.com');

  await signOutUser();
  assert.equal(getCurrentAuthUser(), null);
  resetAuthStateForTest();
});

test('3. Format lỗi Firebase Auth sang tiếng Việt dễ hiểu', () => {
  assert.ok(formatAuthError({ code: 'auth/popup-closed-by-user' }).includes('đóng cửa sổ'));
  assert.ok(formatAuthError({ code: 'auth/account-exists-with-different-credential' }).includes('phương thức khác'));
  assert.ok(formatAuthError({ code: 'auth/unauthorized-domain' }).includes('Authorized domains'));
});
