import { $ } from './domUtils.js';

export function setupInstallBanner() {
    const DISMISS_KEY = 'smartbep_install_banner_dismissed_until';
    const HIDE_DURATION_MS = 24 * 60 * 60 * 1000;

    let deferredPrompt = null;

    const isStandalone = () =>
        window.matchMedia('(display-mode: standalone)').matches ||
        window.navigator.standalone === true;

    const isDismissed = () => {
        const until = Number(localStorage.getItem(DISMISS_KEY) || 0);
        return Date.now() < until;
    };

    const isIosSafari = () => {
        const ua = window.navigator.userAgent;
        const isIos = /iPad|iPhone|iPod/.test(ua) && !window.MSStream;
        const isWebkit = /WebKit/.test(ua);
        const isOtherIos = /CriOS|FxiOS|EdgiOS/.test(ua);
        return isIos && isWebkit && !isOtherIos;
    };

    const banner = $('installBanner');
    const titleEl = $('installBannerTitle');
    const descEl = $('installBannerDesc');
    const installBtn = $('btnInstallApp');
    const dismissBtn = $('btnDismissInstall');

    if (!banner || !installBtn || !dismissBtn) return;

    if (isStandalone() || isDismissed()) {
        banner.hidden = true;
        return;
    }

    const showBanner = (platform) => {
        if (isStandalone() || isDismissed()) {
            banner.hidden = true;
            return;
        }
        if (platform === 'android') {
            if (titleEl) titleEl.textContent = 'MiauCook trên màn hình chính';
            if (descEl) descEl.textContent = 'Mở nhanh hơn & dùng được cả khi offline';
            installBtn.style.display = 'inline-flex';
            installBtn.textContent = 'Cài ứng dụng';
        } else if (platform === 'ios') {
            if (titleEl) titleEl.textContent = 'Thêm MiauCook vào MH chính';
            if (descEl) descEl.textContent = 'Bấm Chia sẻ (⎋) → Thêm vào MH chính';
            installBtn.style.display = 'none';
        }
        banner.hidden = false;
    };

    const hideBanner = (saveCooldown = false) => {
        banner.hidden = true;
        if (saveCooldown) {
            localStorage.setItem(DISMISS_KEY, String(Date.now() + HIDE_DURATION_MS));
        }
    };

    window.addEventListener('beforeinstallprompt', (e) => {
        e.preventDefault();
        deferredPrompt = e;
        showBanner('android');
    });

    installBtn.addEventListener('click', async () => {
        if (!deferredPrompt) return;
        deferredPrompt.prompt();
        const { outcome } = await deferredPrompt.userChoice;
        deferredPrompt = null;
        if (outcome === 'accepted') {
            localStorage.removeItem(DISMISS_KEY);
            hideBanner(false);
        }
    });

    if (isIosSafari()) {
        showBanner('ios');
    }

    dismissBtn.addEventListener('click', () => {
        hideBanner(true);
    });

    window.addEventListener('appinstalled', () => {
        deferredPrompt = null;
        localStorage.removeItem(DISMISS_KEY);
        hideBanner(false);
    });
}