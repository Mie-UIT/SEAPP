/**
 * navigationHistory.js - Quản lý lịch sử điều hướng SPA (History API) cho điện thoại / PWA.
 * Giúp nút Trở về (Back) trên điện thoại đóng modal trước hoặc quay về màn hình trước đó thay vì thoát app.
 */

export function createNavigationController({
  initialScreen = 'dashboard-screen',
  historyObj = typeof window !== 'undefined' ? window.history : null,
  onShowScreen = () => {},
  hasOpenModal = () => false,
  closeOpenModals = () => {}
} = {}) {
  let currentScreen = initialScreen;
  let closingModalFromPopState = false;
  let initialized = false;

  function init() {
    if (initialized) return;
    initialized = true;
    if (historyObj && typeof historyObj.replaceState === 'function') {
      const existingScreen = historyObj.state?.screen || initialScreen;
      currentScreen = existingScreen;
      historyObj.replaceState({ screen: existingScreen, modal: false }, '');
    }
  }

  function navigateTo(screenId, options = {}) {
    if (!screenId) return;
    const fromPopState = Boolean(options.fromPopState);
    if (!fromPopState && screenId !== currentScreen) {
      if (historyObj && typeof historyObj.pushState === 'function') {
        historyObj.pushState({ screen: screenId, modal: false }, '');
      }
    }
    currentScreen = screenId;
  }

  function notifyModalOpened() {
    if (!historyObj || typeof historyObj.pushState !== 'function') return;
    if (!historyObj.state?.modal) {
      historyObj.pushState({ screen: currentScreen, modal: true }, '');
    }
  }

  function notifyModalClosed() {
    if (closingModalFromPopState) return;
    if (historyObj?.state?.modal && typeof historyObj.back === 'function') {
      historyObj.back();
    }
  }

  function handlePopState(event) {
    if (hasOpenModal()) {
      closingModalFromPopState = true;
      try {
        closeOpenModals();
      } finally {
        closingModalFromPopState = false;
      }
      return;
    }

    const targetScreen = event?.state?.screen || initialScreen;
    currentScreen = targetScreen;
    onShowScreen(targetScreen, { fromPopState: true });
  }

  return {
    init,
    navigateTo,
    notifyModalOpened,
    notifyModalClosed,
    handlePopState,
    getCurrentScreen: () => currentScreen
  };
}

