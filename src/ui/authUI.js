/**
 * authUI.js - Màn hình Tài khoản & Đăng nhập riêng biệt (Google, Email/Đăng ký)
 * Tách biệt hoàn toàn với màn hình Hồ sơ dinh dưỡng (#profile-screen).
 */

import {
  initFirebaseAuth,
  getCurrentAuthUser,
  onAuthUserChanged,
  signInWithGoogle,
  signInWithEmail,
  registerWithEmail,
  signOutUser
} from '../services/authService.js';
import { isFirebaseConfigured } from '../config/firebaseConfig.js';
import { syncOnSignIn, pushLocalToCloud } from '../services/cloudSyncService.js';
import { $, esc } from './domUtils.js';

let authMode = 'login'; // 'login' | 'register'
let returnScreenId = 'dashboard-screen';

function getProviderLabel(providerId) {
  if (providerId === 'google.com') return 'Google';
  return 'Email';
}

function setAuthMessage(msg = '', isError = false) {
  const el = $('auth-feedback');
  if (!el) return;
  if (!msg) {
    el.style.display = 'none';
    el.textContent = '';
    el.className = 'auth-feedback';
    return;
  }
  el.style.display = 'block';
  el.className = `auth-feedback ${isError ? 'error' : 'success'}`;
  el.textContent = msg;
}

export function openAccountScreen(fromScreenId = 'dashboard-screen') {
  returnScreenId = fromScreenId && fromScreenId !== 'account-screen' ? fromScreenId : 'dashboard-screen';
  setAuthMessage('');
  if (!isFirebaseConfigured()) {
    setAuthMessage('Chưa cấu hình Firebase trong src/config/firebaseConfig.js (xem docs/firebase-setup.md).', true);
  }
  renderAuthAccountCard();
  if (typeof window.showScreen === 'function') {
    window.showScreen('account-screen');
  }
}

export function closeAccountScreen() {
  if (typeof window.showScreen === 'function') {
    window.showScreen(returnScreenId || 'dashboard-screen');
  }
}

export function renderAuthAccountCard() {
  const card = $('auth-account-card');
  const guestPanel = $('auth-guest-panel');
  const headerBtn = $('btn-open-account');
  const user = getCurrentAuthUser();
  const configured = isFirebaseConfigured();

  if (headerBtn) {
    headerBtn.classList.toggle('signed-in', Boolean(user));
    headerBtn.title = user ? `Tài khoản: ${user.displayName}` : 'Đăng nhập / Đồng bộ';
  }

  if (guestPanel) {
    guestPanel.style.display = user ? 'none' : 'block';
  }

  if (!card) return;

  if (user) {
    const avatarHtml = user.photoURL
      ? `<img class="auth-avatar" src="${esc(user.photoURL)}" alt="Ảnh đại diện" />`
      : `<div class="auth-avatar-fallback">${esc((user.displayName || 'S').charAt(0).toUpperCase())}</div>`;

    card.innerHTML = `
      <div class="auth-user-row">
        ${avatarHtml}
        <div class="auth-user-info">
          <strong>${esc(user.displayName)}</strong>
          <span>${esc(user.email || 'Đã kết nối')} · ${esc(getProviderLabel(user.providerId))}</span>
        </div>
        <span class="auth-sync-badge">Đã đồng bộ</span>
      </div>
      <div class="auth-card-actions">
        <button type="button" id="btn-sync-now" class="btn-auth-secondary">Đồng bộ ngay</button>
        <button type="button" id="btn-sign-out" class="btn-auth-danger">Đăng xuất</button>
      </div>
    `;
  } else {
    card.innerHTML = `
      <div class="auth-guest-row">
        <div>
          <strong>Chế độ Khách (lưu trên máy)</strong>
          <p class="auth-guest-desc">
            ${configured
              ? 'Đăng nhập bên dưới để sao lưu tủ lạnh, hồ sơ &amp; thực đơn sang thiết bị khác.'
              : 'Đang dùng thử trên máy. Điền firebaseConfig để bật đồng bộ.'}
          </p>
        </div>
      </div>
    `;
  }
}

function updateAuthTabs() {
  const isRegister = authMode === 'register';
  $('auth-tab-login')?.classList.toggle('active', !isRegister);
  $('auth-tab-register')?.classList.toggle('active', isRegister);
  const nameGroup = $('auth-name-group');
  if (nameGroup) nameGroup.style.display = isRegister ? 'block' : 'none';
  const confirmGroup = $('auth-confirm-password-group');
  if (confirmGroup) confirmGroup.style.display = isRegister ? 'block' : 'none';
  const confirmInput = $('auth-confirm-password-input');
  if (confirmInput) {
    confirmInput.required = isRegister;
    if (!isRegister) confirmInput.value = '';
  }
  const submitBtn = $('auth-email-submit');
  if (submitBtn) submitBtn.textContent = isRegister ? 'Tạo tài khoản' : 'Đăng nhập bằng Email';
}

export function bindAuthEvents(onAfterSync) {
  initFirebaseAuth().catch(() => {});

  onAuthUserChanged(async user => {
    renderAuthAccountCard();
    if (user?.uid) {
      try {
        await syncOnSignIn(user.uid);
        if (typeof onAfterSync === 'function') onAfterSync();
      } catch (err) {
        console.warn('Auto sync on auth change failed:', err);
      }
    }
  });

  renderAuthAccountCard();
  updateAuthTabs();

  $('account-back-btn')?.addEventListener('click', closeAccountScreen);

  $('auth-account-card')?.addEventListener('click', async e => {
    const target = e.target.closest('button');
    if (!target) return;

    if (target.id === 'btn-sync-now') {
      target.disabled = true;
      target.textContent = 'Đang đồng bộ...';
      try {
        await pushLocalToCloud();
        target.textContent = 'Đã đồng bộ ✓';
        setTimeout(() => renderAuthAccountCard(), 1500);
      } catch {
        target.disabled = false;
        target.textContent = 'Thử lại';
      }
    } else if (target.id === 'btn-sign-out') {
      await signOutUser();
      renderAuthAccountCard();
    }
  });

  $('auth-tab-login')?.addEventListener('click', () => {
    authMode = 'login';
    setAuthMessage('');
    updateAuthTabs();
  });

  $('auth-tab-register')?.addEventListener('click', () => {
    authMode = 'register';
    setAuthMessage('');
    updateAuthTabs();
  });

  $('btn-auth-google')?.addEventListener('click', async () => {
    setAuthMessage('Đang kết nối Google...', false);
    try {
      const user = await signInWithGoogle();
      if (user?.uid) {
        await syncOnSignIn(user.uid);
        if (typeof onAfterSync === 'function') onAfterSync();
      }
      setAuthMessage('Đăng nhập & đồng bộ thành công!', false);
      renderAuthAccountCard();
    } catch (err) {
      setAuthMessage(err?.message || 'Đăng nhập Google thất bại.', true);
    }
  });

  $('auth-email-form')?.addEventListener('submit', async e => {
    e.preventDefault();
    const email = $('auth-email-input')?.value || '';
    const password = $('auth-password-input')?.value || '';
    const confirmPassword = $('auth-confirm-password-input')?.value || '';
    const name = $('auth-name-input')?.value || '';

    if (authMode === 'register' && password !== confirmPassword) {
      setAuthMessage('Mật khẩu nhập lại chưa khớp.', true);
      return;
    }

    setAuthMessage('Đang xử lý...', false);
    try {
      const user = authMode === 'register'
        ? await registerWithEmail(email, password, name)
        : await signInWithEmail(email, password);

      if (user?.uid) {
        await syncOnSignIn(user.uid);
        if (typeof onAfterSync === 'function') onAfterSync();
      }
      setAuthMessage('Đăng nhập & đồng bộ thành công!', false);
      renderAuthAccountCard();
    } catch (err) {
      setAuthMessage(err?.message || 'Xác thực thất bại.', true);
    }
  });
}
