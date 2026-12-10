import { openProfileScreen, bindProfileEvents } from './ui/profileUI.js';
import { hasCompletedInitialProfile } from './services/userSettingsService.js';
import { loadStaticData } from './services/storageService.js';
import { loadPrices } from './services/priceService.js';
import { $ } from './ui/domUtils.js';
import { renderDashboard, cycleMiauSpeech, clearExpiredFridgeItems } from './ui/dashboardUI.js';
import {
    listFridgeItems,
    HALF_STEP_UNITS
} from './services/fridgeService.js';
import { getUserSettings, updateUserSettings } from './services/userSettingsService.js';
import {
    getOrCreateDeviceId,
    syncExpiryReminders,
    requestExpiryNotificationPermission,
    showLocalPopupNotification,
    setInAppNotifier,
    getNotificationStatusInfo
} from './services/notificationService.js';
import {
    DEFAULT_ALL_UNITS,
    renderUnitOptions,
    resetAddForm,
    onAddNameInput,
    onAddSubmit,
    openEdit,
    onEditNameInput,
    onEditSubmit,
    onDelete,
    setupAutocomplete,
    setupUnitDropdown,
    setupDatePicker
} from './ui/formUI.js';
import {
    renderRecipes,
    renderAllRecipes,
    renderRecipeDetail,
    openRecipe,
    toggleFavoriteRecipe,
    onDetailClick,
    closeLocationModal,
    handleStoreClick,
    initAllRecipesSearch
} from './ui/recipeUI.js';
import { setupInstallBanner } from './ui/installBannerUI.js';
import {
    initBgmPlayer,
    toggleBgm,
    ensureBgmStartedOnGesture,
    playTapSound,
    playTabSound,
    playMiauSound,
    isBgmEnabled,
    setBgmEnabled,
    isSfxEnabled,
    setSfxEnabled,
    getBgmVideoId,
    setBgmVideoId,
    getBgmVolume,
    setBgmVolume,
    BGM_PRESETS
} from './services/soundService.js';
import { getLanguage, setLanguage, applyLanguageToDOM, startI18nObserver, toDisplayText } from './services/i18nService.js';
import {
    renderMealPlan,
    bindMealPlanEvents,
    ensureMealPlanState,
    skipTodayMealSlotInPlan
} from './ui/mealPlanUI.js';
import {
    renderShoppingList,
    bindShoppingEvents
} from './ui/shoppingUI.js';
import { renderSummary, setSummaryDemoStatus } from './ui/summaryUI.js';
import { bindSettingsEvents } from './ui/settingsUI.js';
import {
    refreshWeatherContext,
    getSavedWeatherCoords,
    saveWeatherCoords,
    hasAskedWeatherLocation,
    markWeatherLocationAsked,
    getCurrentSlotContext,
    getTodayMealChoice,
    setTodayMealChoice,
    isMealSlotCookedToday,
    markMealSlotCooked
} from './ui/contextHelper.js';
import { requestUserLocation, isGeolocationSupported } from './services/locationService.js';
import { bindAuthEvents, openAccountScreen } from './ui/authUI.js';
import { scheduleCloudSync } from './services/cloudSyncService.js';
import { createNavigationController } from './utils/navigationHistory.js';
import { addCustomRecipe, mergeWithCustomRecipes } from './services/customRecipeService.js';

const PRODUCTION_PUSH_SERVER_URL = (typeof window !== 'undefined' && window.MIAUCOOK_PUSH_URL) || '';
const FALLBACK_VAPID_PUBLIC_KEY = 'THAY_VAPID_PUBLIC_KEY_TRONG_SERVER_ENV_EXAMPLE';

const CHIP_SVGS = {
    moon: `<svg width="24" height="24" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" style="vertical-align: middle; margin-left: 4px;"><path d="M13.9901 8.324C13.9276 9.48143 13.5312 10.596 12.8488 11.5329C12.1664 12.4699 11.2272 13.1891 10.1447 13.6037C9.0623 14.0183 7.88294 14.1104 6.74924 13.869C5.61554 13.6276 4.57603 13.063 3.75636 12.2434C2.9367 11.4239 2.37198 10.3844 2.13047 9.25074C1.88895 8.11706 1.98099 6.9377 2.39544 5.85521C2.8099 4.77273 3.52903 3.83346 4.46591 3.15096C5.40279 2.46846 6.5173 2.07194 7.67472 2.00933C7.94472 1.99467 8.08606 2.316 7.94272 2.54467C7.46332 3.3117 7.25804 4.21858 7.36039 5.1173C7.46274 6.01602 7.86667 6.85352 8.50627 7.49312C9.14587 8.13272 9.98337 8.53665 10.8821 8.639C11.7808 8.74135 12.6877 8.53607 13.4547 8.05667C13.6841 7.91333 14.0047 8.054 13.9901 8.324Z" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" stroke="#2E7D32"/></svg>`,
    nightCloud: `<svg width="24" height="24" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" style="vertical-align: middle; margin-left: 4px;"><path d="M13.9901 8.324C13.9276 9.48143 13.5312 10.596 12.8488 11.5329C12.1664 12.4699 11.2272 13.1891 10.1447 13.6037C9.0623 14.0183 7.88294 14.1104 6.74924 13.869C5.61554 13.6276 4.57603 13.063 3.75636 12.2434C2.9367 11.4239 2.37198 10.3844 2.13047 9.25074C1.88895 8.11706 1.98099 6.9377 2.39544 5.85521C2.8099 4.77273 3.52903 3.83346 4.46591 3.15096C5.40279 2.46846 6.5173 2.07194 7.67472 2.00933C7.94472 1.99467 8.08606 2.316 7.94272 2.54467C7.46332 3.3117 7.25804 4.21858 7.36039 5.1173C7.46274 6.01602 7.86667 6.85352 8.50627 7.49312C9.14587 8.13272 9.98337 8.53665 10.8821 8.639C11.7808 8.74135 12.6877 8.53607 13.4547 8.05667C13.6841 7.91333 14.0047 8.054 13.9901 8.324Z" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" stroke="#2E7D32"/></svg>`,
    rain: `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" style="vertical-align: middle; margin-left: 4px;"><g clip-path="url(#clip0_2700_384)"><path d="M2.66657 9.93266C2.17126 9.4266 1.79761 8.81447 1.57392 8.14262C1.35023 7.47077 1.28237 6.75682 1.37547 6.05486C1.46858 5.3529 1.7202 4.68133 2.1113 4.09102C2.50239 3.50071 3.02269 3.00714 3.63279 2.64769C4.24289 2.28825 4.92679 2.07236 5.63268 2.01638C6.33857 1.96039 7.04795 2.06578 7.70708 2.32457C8.36621 2.58335 8.9578 2.98873 9.43706 3.51002C9.91631 4.0313 10.2706 4.65481 10.4732 5.33333H11.6666C12.3102 5.33325 12.9369 5.54021 13.4539 5.92362C13.9709 6.30703 14.3509 6.84657 14.5377 7.46253C14.7246 8.07849 14.7084 8.73821 14.4915 9.34424C14.2746 9.95027 13.8685 10.4705 13.3332 10.828M10.6666 9.33333V13.3333M5.33323 9.33333V13.3333M7.9999 10.6667V14.6667" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" stroke="#2E7D32"/></g><defs><clipPath id="clip0_2700_384"><rect width="16" height="16" fill="white"/></clipPath></defs></svg>`,
    sun: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" style="vertical-align: middle; margin-left: 4px;"><path d="M12 3V2M12 22V21M21 12H22M2 12H3M18.5 5.5L20 4M4 20L5.5 18.5M4 4L5.5 5.5M18.5 18.5L20 20" stroke-width="2" stroke-linecap="round" stroke="#2E7D32"/><path d="M16 12C16 14.2091 14.2091 16 12 16C9.79086 16 8 14.2091 8 12C8 9.79086 9.79086 8 12 8C14.2091 8 16 9.79086 16 12Z" stroke-width="2" stroke-linecap="round" stroke="#2E7D32"/></svg>`,
    cloud: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" style="vertical-align: middle; margin-left: 4px;"><path d="M5.03396 11.117C4.08817 11.355 3.26184 11.9302 2.71021 12.7344C2.15859 13.5387 1.91964 14.5168 2.03827 15.4848C2.15689 16.4528 2.62492 17.3442 3.35443 17.9915C4.08393 18.6388 5.02469 18.9974 5.99996 19H17C17.706 18.9995 18.4039 18.8495 19.0478 18.5599C19.6917 18.2702 20.267 17.8475 20.7357 17.3195C21.2044 16.7915 21.556 16.1702 21.7673 15.4965C21.9787 14.8229 22.0449 14.1121 21.9617 13.4109C21.8786 12.7098 21.6478 12.0343 21.2848 11.4287C20.9217 10.8232 20.4345 10.3014 19.8552 9.89779C19.2759 9.49412 18.6177 9.21772 17.924 9.08676C17.2302 8.9558 16.5165 8.97327 15.83 9.138L14.5 9.5" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" stroke="#2E7D32"/><path d="M15.8299 9.13799C15.4881 7.78456 14.6445 6.61173 13.47 5.85725C12.2956 5.10277 10.8782 4.82308 9.50517 5.0749C8.13215 5.32671 6.90625 6.09118 6.07598 7.21333C5.2457 8.33549 4.87318 9.73136 5.03392 11.118C5.03392 11.118 5.18692 12 5.49992 12.5" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" stroke="#2E7D32"/></svg>`,
    sunrise: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" style="vertical-align: middle; margin-left: 4px;"><path d="M21 15L18.63 13.23L19.8 10.5L16.8 10.155L16.5 7.2L13.77 8.37L12 6L10.23 8.37L7.5 7.2L7.155 10.2L4.2 10.5L5.37 13.23L3 15H0V16.5H24V15H21ZM6 15C6.05331 13.4274 6.70115 11.9337 7.81277 10.8201C8.9244 9.70652 10.417 9.05606 11.9895 9C13.5639 9.05071 15.0603 9.69739 16.1761 10.8093C17.2919 11.9212 17.9438 13.4153 18 14.9895L6 15Z" fill="#2E7D32"/></svg>`,
};

function syncRecipeContextChips(stateRef, now = new Date()) {
    const mealChip = $('context-meal-chip');
    const weatherChip = $('context-weather-chip');
    const slotCtx = typeof getCurrentSlotContext === 'function' ? getCurrentSlotContext(now) : null;
    const weatherCtx = stateRef?.weather || null;

    if (mealChip) {
        let textEl = mealChip.querySelector('.chip-text');
        let iconEl = mealChip.querySelector('.chip-icon');
        if (!textEl || !iconEl) {
            const txt = slotCtx ? `${slotCtx.label} · ${slotCtx.timeStr}` : (mealChip.textContent || '').trim();
            mealChip.innerHTML = `<span class="chip-text">${txt}</span><span class="chip-icon" id="meal-chip-icon"></span>`;
            textEl = mealChip.querySelector('.chip-text');
            iconEl = mealChip.querySelector('.chip-icon');
        }
        if (slotCtx && textEl) {
            textEl.textContent = `${slotCtx.label} · ${slotCtx.timeStr}`;
        }

        const hour = now.getHours();
        const slot = String(slotCtx?.slot || '').toLowerCase();
        const mealText = (textEl ? textEl.textContent : '').toLowerCase();

        let mealKey = 'moon';
        let mealSvg = CHIP_SVGS.moon;

        if (slot === 'khuya' || mealText.includes('khuya') || hour >= 22 || hour < 5) {
            mealKey = 'nightCloud';
            mealSvg = CHIP_SVGS.nightCloud;
        } else if (slot === 'sang' || mealText.includes('sáng') || (hour >= 5 && hour < 11)) {
            mealKey = 'sunrise';
            mealSvg = CHIP_SVGS.sunrise;
        } else if (slot === 'trua' || slot === 'chieu' || mealText.includes('trưa') || mealText.includes('chiều') || (hour >= 11 && hour < 18)) {
            mealKey = 'sun';
            mealSvg = CHIP_SVGS.sun;
        }

        if (iconEl && iconEl.dataset.svgKey !== mealKey) {
            iconEl.innerHTML = mealSvg;
            iconEl.dataset.svgKey = mealKey;
        }
    }

    if (weatherChip && weatherCtx) {
        const tempPart = weatherCtx.temp_c != null ? ` · ${Math.round(weatherCtx.temp_c)}°C` : '';
        const defaultLabel = `${weatherCtx.label || 'Trời mát mẻ'}${tempPart}`;

        let textEl = weatherChip.querySelector('.chip-text');
        let iconEl = weatherChip.querySelector('.chip-icon');
        if (!textEl || !iconEl) {
            weatherChip.innerHTML = `<span class="chip-text">${defaultLabel}</span><span class="chip-icon" id="weather-chip-icon"></span>`;
            textEl = weatherChip.querySelector('.chip-text');
            iconEl = weatherChip.querySelector('.chip-icon');
        }
        if (textEl && weatherCtx.label) {
            textEl.textContent = defaultLabel;
        }

        const currentText = (textEl ? textEl.textContent : defaultLabel).toLowerCase();
        const cat = String(weatherCtx.weatherCategory || '').toLowerCase();

        let svgKey = 'cloud';
        let weatherSvg = CHIP_SVGS.cloud;

        if (currentText.includes('mưa') || currentText.includes('dông') || currentText.includes('rain')) {
            svgKey = 'rain';
            weatherSvg = CHIP_SVGS.rain;
        } else if (currentText.includes('nắng') || currentText.includes('hot') || currentText.includes('sun')) {
            svgKey = 'sun';
            weatherSvg = CHIP_SVGS.sun;
        } else if (currentText.includes('mát') || currentText.includes('mây') || currentText.includes('cloud')) {
            svgKey = 'cloud';
            weatherSvg = CHIP_SVGS.cloud;
        } else if (cat === 'rainy') {
            svgKey = 'rain';
            weatherSvg = CHIP_SVGS.rain;
        } else if (cat === 'hot') {
            svgKey = 'sun';
            weatherSvg = CHIP_SVGS.sun;
        }

        if (iconEl && iconEl.dataset.svgKey !== svgKey) {
            iconEl.innerHTML = weatherSvg;
            iconEl.dataset.svgKey = svgKey;
        }
    }
}
function renderRecipesWithChips(stateRef) {
    renderRecipes(stateRef);
    syncRecipeContextChips(stateRef);
}

function getPushServerUrl() {
    if (typeof PRODUCTION_PUSH_SERVER_URL !== 'undefined' && PRODUCTION_PUSH_SERVER_URL) {
        return PRODUCTION_PUSH_SERVER_URL.replace(/\/$/, '');
    }
    if (typeof location !== 'undefined' && (location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
        return 'http://localhost:3001';
    }
    return '';
}

let inAppToastTimer = null;
function showInAppToast({ title, body } = {}) {
    const banner = $('in-app-notif-banner');
    if (!banner) return;
    if ($('in-app-notif-title')) $('in-app-notif-title').textContent = title || 'MiauCook';
    if ($('in-app-notif-body')) $('in-app-notif-body').textContent = body || '';
    banner.classList.add('show');
    if (inAppToastTimer) clearTimeout(inAppToastTimer);
    inAppToastTimer = setTimeout(() => {
        banner.classList.remove('show');
    }, 6000);
}

function urlBase64ToUint8Array(base64String) {
    const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    const rawData = atob(base64);
    return Uint8Array.from([...rawData].map(c => c.charCodeAt(0)));
}

async function resolvePushConfig() {
    const pushUrl = getPushServerUrl();
    let vapidKey = FALLBACK_VAPID_PUBLIC_KEY;
    let serverReachable = false;

    if (!pushUrl) {
        return { pushUrl: '', serverReachable: false, vapidKey: null };
    }

    try {
        const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const timer = controller ? setTimeout(() => controller.abort(), 1500) : null;
        const res = await fetch(`${pushUrl}/health`, {
            signal: controller ? controller.signal : undefined
        });
        if (timer) clearTimeout(timer);
        if (res && res.ok) {
            serverReachable = true;
            const cfg = await res.json();
            if (cfg && cfg.push_enabled && cfg.vapid_public_key) {
                vapidKey = cfg.vapid_public_key;
            }
        }
    } catch {
        // Push server chưa chạy hoặc đang offline -> vẫn chạy nhắc nhở cục bộ
    }

    const hasValidVapid = Boolean(vapidKey) && !vapidKey.startsWith('THAY_') && vapidKey !== 'your_vapid_public_key_here';
    return { pushUrl, serverReachable, vapidKey: hasValidVapid ? vapidKey : null };
}

export async function setupAndSyncNotifications(interactive = false) {
    const statusEl = $('set-push-status');
    try {
        let permission = typeof Notification !== 'undefined' ? Notification.permission : 'unsupported';
        if (interactive) {
            permission = await requestExpiryNotificationPermission();
        }

        const items = listFridgeItems();
        const userSettings = typeof getUserSettings === 'function' ? getUserSettings() : {};
        const reminderSettings = userSettings.reminders || userSettings.notifications || {
            enabled: true,
            days_before: 2,
            hour: 8
        };

        const { pushUrl, serverReachable, vapidKey } = await resolvePushConfig();

        // Đăng ký PushSubscription với server/index.js nếu server có VAPID_PUBLIC_KEY hợp lệ
        if (
            permission === 'granted' &&
            pushUrl &&
            serverReachable &&
            vapidKey &&
            'serviceWorker' in navigator &&
            'PushManager' in window
        ) {
            try {
                const reg = await navigator.serviceWorker.ready;
                let sub = await reg.pushManager.getSubscription();
                if (!sub) {
                    sub = await reg.pushManager.subscribe({
                        userVisibleOnly: true,
                        applicationServerKey: urlBase64ToUint8Array(vapidKey)
                    });
                }
                await fetch(`${pushUrl}/api/push/register`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        device_id: getOrCreateDeviceId(),
                        subscription: sub
                    })
                });
            } catch (err) {
                console.warn('Chưa kết nối được Push Server:', err);
            }
        }

        // Luôn lập bộ hẹn giờ trong app (kể cả khi trình duyệt chưa bật popup hệ thống)
        const syncResult = await syncExpiryReminders({
            fridgeItems: items,
            settings: reminderSettings,
            serverUrl: (permission === 'granted' && serverReachable) ? pushUrl : ''
        });

        if (statusEl) {
            statusEl.textContent = syncResult.syncedToServer
                ? `Đã đồng bộ ${syncResult.scheduledCount} lịch nhắc lên Push Server.`
                : (serverReachable
                    ? `Đã lập ${syncResult.scheduledCount} lịch nhắc cục bộ (chưa cấu hình VAPID Push).`
                    : `Đã lập ${syncResult.scheduledCount} lịch nhắc cục bộ (Push Server ngoại tuyến).`);
        }
        return syncResult;
    } catch (err) {
        console.warn('Lỗi đồng bộ nhắc nhở:', err);
        return { syncedToServer: false };
    }
}

const state = {
    catalog: [],
    recipes: [],
    instructions: [],
    labelToIngredient: new Map(),
    editingId: null,
    currentRecipeId: null,
    recipeBackScreen: 'recipes-screen',
    allRecipesQuery: '',
    allRecipesFilter: 'all',
    fridgeFilter: 'all',
    fridgeSearch: '',
    fridgeViewMode: 'grid',
    fridgeCollapsedGroups: {},
    miauSpeechIdx: 0,
    servings: 2,
    topRecipeId: null,
    cookMode: false,
    usageMode: 'recipe',
    customUsage: {},
    ingredientSwaps: {},
    activeTimer: null,
    timerLabel: '',
    mealPlan: null,
    weather: null,
    lastSuggestions: []
};

async function loadInstructions() {
    try {
        const mod = await import('./services/recipeInstructionService.js');
        return mod.getAllCookingInstructions();
    } catch {
        try {
            const res = await fetch('./src/data/cooking_instructions.json');
            return await res.json();
        } catch {
            return [];
        }
    }
}

function buildIngredientDatalist() {
    const list = $('ingredient-options');
    if (!list) return;
    list.innerHTML = '';
    state.labelToIngredient.clear();

    state.catalog.forEach(ing => {
        const label = ing.name;
        if (state.labelToIngredient.has(label)) return;
        state.labelToIngredient.set(label, ing);
        const opt = document.createElement('option');
        opt.value = label;
        list.appendChild(opt);
    });
}

let catPeekTimer = null;
function triggerCatPeek(screenId) {
    const peekEl = $('cat-peek-toast');
    const container = document.querySelector('.mobile-container');
    const screenEl = $(screenId);
    if (!peekEl || !container || !screenEl) return;

    const navItem = screenEl.querySelector(`.bottom-nav .nav-item[data-screen="${screenId}"]`)
        || screenEl.querySelector('.bottom-nav .nav-item.active');
    if (!navItem) return;

    const cRect = container.getBoundingClientRect();
    const nRect = navItem.getBoundingClientRect();
    if (cRect.width <= 0 || nRect.width <= 0) return;

    const peekW = 66;
    const rawLeft = nRect.left + nRect.width / 2 - cRect.left - peekW / 2;
    const clampedLeft = Math.max(6, Math.min(cRect.width - peekW - 6, rawLeft));
    peekEl.style.left = `${Math.round(clampedLeft)}px`;

    peekEl.classList.remove('active');
    void peekEl.offsetWidth;
    peekEl.classList.add('active');
    if (catPeekTimer) clearTimeout(catPeekTimer);
    catPeekTimer = setTimeout(() => {
        peekEl.classList.remove('active');
    }, 950);
}

function hookNavigation() {
    const baseShowScreen = window.showScreen;
    const modalIds = [
        'app-settings-modal',
        'settings-modal',
        'location-modal',
        'profile-avatar-modal',
        'swap-meal-modal',
        'meal-choice-modal',
        'weather-permission-modal',
        'welcome-name-modal',
        'cooking-mode-modal',
        'custom-recipe-modal',
        'cook-complete-modal'
    ];

    const getOpenModalEls = () =>
        modalIds.map(id => $(id)).filter(el => el && el.classList.contains('open'));

    const navController = createNavigationController({
        initialScreen: 'dashboard-screen',
        onShowScreen: (screenId, opts) => {
            window.showScreen(screenId, opts);
        },
        hasOpenModal: () => getOpenModalEls().length > 0,
        closeOpenModals: () => {
            window.dispatchEvent(new CustomEvent('miaucook:stop-alarm'));
            getOpenModalEls().forEach(el => {
                el.classList.remove('open');
                el.setAttribute('aria-hidden', 'true');
            });
        }
    });

    navController.init();
    window.addEventListener('popstate', e => navController.handlePopState(e));

    // Theo dõi trạng thái mở/đóng modal để nút Back trên điện thoại đóng modal trước khi lùi màn hình
    if (typeof MutationObserver !== 'undefined') {
        modalIds.forEach(id => {
            const modalEl = $(id);
            if (!modalEl) return;
            let wasOpen = modalEl.classList.contains('open');
            const observer = new MutationObserver(() => {
                const isOpen = modalEl.classList.contains('open');
                if (isOpen && !wasOpen) {
                    navController.notifyModalOpened();
                } else if (!isOpen && wasOpen && getOpenModalEls().length === 0) {
                    navController.notifyModalClosed();
                }
                wasOpen = isOpen;
            });
            observer.observe(modalEl, { attributes: true, attributeFilter: ['class'] });
        });
    }

    window.showScreen = function (screenId, options = {}) {
        if (typeof baseShowScreen === 'function') {
            baseShowScreen(screenId);
        }

        navController.navigateTo(screenId, options);

        const screenEl = $(screenId);
        if (screenEl) {
            const scrollBox = screenEl.querySelector('.content-scroll');
            if (scrollBox) scrollBox.scrollTop = 0;

            // Highlight đúng tab đang mở cho thanh điều hướng 5 tab
            const navItems = screenEl.querySelectorAll('.bottom-nav .nav-item');
            navItems.forEach(item => {
                if (item.dataset.screen) {
                    item.classList.toggle('active', item.dataset.screen === screenId);
                }
            });
        }

        if (['dashboard-screen', 'recipes-screen', 'meal-plan-screen', 'shopping-screen', 'summary-screen'].includes(screenId)) {
            triggerCatPeek(screenId);
        }

        if (screenId === 'dashboard-screen') renderDashboard(state);
        if (screenId === 'recipes-screen') renderRecipesWithChips(state);
        if (screenId === 'all-recipes-screen') renderAllRecipes(state);
        if (screenId === 'meal-plan-screen') renderMealPlan(state);
        if (screenId === 'shopping-screen') renderShoppingList(state);
        if (screenId === 'summary-screen') renderSummary(state);
        if (screenId === 'add-form-screen') resetAddForm();
    };
}

function refreshFridgeAndNotifications() {
    renderDashboard(state);
    setupAndSyncNotifications(false);
    scheduleCloudSync();
}

function setupMobileKeyboardUX() {
    document.addEventListener('keydown', e => {
        if (e.key !== 'Enter') return;
        const active = document.activeElement;
        if (!active || active.tagName !== 'INPUT') return;
        const type = String(active.type || 'text').toLowerCase();
        if (['button', 'submit', 'reset', 'checkbox', 'radio'].includes(type)) return;

        e.preventDefault();
        document.querySelectorAll('.autocomplete-list.open').forEach(el => el.classList.remove('open'));
        active.blur();
    });

    document.addEventListener('pointerdown', e => {
        const active = document.activeElement;
        if (!active || !['INPUT', 'TEXTAREA'].includes(active.tagName)) return;
        if (e.target.closest('input, textarea, .autocomplete-list, .amount-stepper-controls')) return;
        active.blur();
    }, { passive: true });

    if (window.visualViewport) {
        const baselineHeight = window.innerHeight;
        const syncKeyboardState = () => {
            const diff = Math.max(window.innerHeight, baselineHeight) - window.visualViewport.height;
            const activeTag = document.activeElement?.tagName;
            const isInputFocused = activeTag === 'INPUT' || activeTag === 'TEXTAREA';
            document.body.classList.toggle('keyboard-open', isInputFocused && diff > 140);
        };
        window.visualViewport.addEventListener('resize', syncKeyboardState);
        document.addEventListener('focusout', () => {
            setTimeout(() => {
                if (!['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)) {
                    document.body.classList.remove('keyboard-open');
                }
            }, 60);
        });
    }
}

function bindEvents() {
    setupMobileKeyboardUX();

    document.addEventListener('pointerdown', () => {
        ensureBgmStartedOnGesture();
    }, { passive: true });

    const bgmBtn = $('btn-bgm-toggle');
    const syncBgmBtnUI = (enabled) => {
        if (!bgmBtn) return;
        bgmBtn.classList.toggle('is-on', enabled);
        bgmBtn.classList.toggle('is-off', !enabled);
        bgmBtn.title = enabled ? 'Nhạc nền: Đang bật (bấm để tắt)' : 'Nhạc nền: Đang tắt (bấm để bật)';
    };
    initBgmPlayer('yt-bgm-player', syncBgmBtnUI);
    if (bgmBtn) {
        bgmBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            const enabled = toggleBgm();
            syncBgmBtnUI(enabled);
            playTapSound();
        });
    }

    document.addEventListener('click', e => {
        ensureBgmStartedOnGesture();
        if (e.target.closest('.bottom-nav .nav-item')) {
            playTabSound();
        } else if (e.target.closest('#miau-companion')) {
            playMiauSound();
        } else if (
            e.target.closest(
                '.stat-card, .ingredient-tile, .ingredient-card, .recipe-list-card, .dash-summary-widget, .summary-card, .all-recipes-filter-chip, .fridge-group-header, .quick-add-chip, .btn-fav-recipe, .btn-clear-expired, .goal-pill, .prof-serving-btn, .meal-choice-btn, .meal-slot-card, .shopping-item, .settings-icon-btn, button'
            )
        ) {
            playTapSound();
        }

        const favBtn = e.target.closest('.btn-fav-recipe[data-fav-id]');
        if (favBtn) {
            e.stopPropagation();
            const isFav = toggleFavoriteRecipe(favBtn.dataset.favId);
            favBtn.classList.toggle('active', isFav);
            favBtn.textContent = isFav ? '♥' : '♡';
            if (document.getElementById('all-recipes-screen')?.classList.contains('active')) {
                renderAllRecipes(state);
            }
            if (document.getElementById('recipe-detail-screen')?.classList.contains('active')) {
                renderRecipeDetail(state);
            }
            return;
        }
        if (e.target.closest('#btn-clear-expired')) {
            e.stopPropagation();
            if (clearExpiredFridgeItems() > 0) {
                refreshFridgeAndNotifications();
            }
            return;
        }
        const ingCard = e.target.closest('#ingredient-list [data-id]');
        if (ingCard) {
            openEdit(ingCard.dataset.id, state);
            return;
        }
        const groupHeader = e.target.closest('.fridge-group-header[data-fridge-group]');
        if (groupHeader) {
            const gKey = groupHeader.dataset.fridgeGroup;
            if (gKey) {
                const currentExpanded = groupHeader.getAttribute('aria-expanded') === 'true';
                state.fridgeCollapsedGroups[gKey] = currentExpanded;
                renderDashboard(state);
            }
            return;
        }
        const statCard = e.target.closest('.stat-card[data-fridge-filter]');
        if (statCard) {
            const nextFilter = statCard.dataset.fridgeFilter || 'all';
            state.fridgeFilter = state.fridgeFilter === nextFilter ? 'all' : nextFilter;
            renderDashboard(state);
            return;
        }
        const recipeCard = e.target.closest('#recipe-list [data-id]');
        if (recipeCard) {
            openRecipe(recipeCard.dataset.id, state, 'recipes-screen');
            return;
        }
        const allRecipeCard = e.target.closest('#all-recipes-list [data-id]');
        if (allRecipeCard) {
            openRecipe(allRecipeCard.dataset.id, state, 'all-recipes-screen');
            return;
        }
        if (e.target.closest('#today-banner')) {
            if (state.topRecipeId) openRecipe(state.topRecipeId, state, 'dashboard-screen');
        }
    });

    
    // Khi đổi ngôn ngữ (vi / en / ja), gọi thêm:

    const refreshAllRecipes = initAllRecipesSearch({
        getRecipes: () => state.recipes || [],
        renderAllRecipes: () => renderAllRecipes(state),
        getFilterContext: () => ({
            favoriteIds: state.favorites || []
        })
    });

    const btnOpenAllRecipes = $('btn-open-all-recipes');
    if (btnOpenAllRecipes) {
        btnOpenAllRecipes.addEventListener('click', () => {
            window.showScreen('all-recipes-screen');
            if (typeof refreshAllRecipes === 'function') refreshAllRecipes();
        });
    }

    const btnDetailBack = $('btn-recipe-detail-back');
    if (btnDetailBack) {
        btnDetailBack.addEventListener('click', () => {
            window.showScreen(state.recipeBackScreen || 'recipes-screen');
        });
    }

    const allRecipesSearch = $('all-recipes-search');
    if (allRecipesSearch) {
        allRecipesSearch.addEventListener('input', e => {
            state.allRecipesQuery = e.target.value || '';
            renderAllRecipes(state);
        });
    }

    const allRecipesFilters = $('all-recipes-filters');
    if (allRecipesFilters) {
        allRecipesFilters.addEventListener('click', e => {
            const chip = e.target.closest('.all-recipes-filter-chip');
            if (!chip) return;
            allRecipesFilters.querySelectorAll('.all-recipes-filter-chip').forEach(btn => {
                btn.classList.toggle('active', btn === chip);
            });
            state.allRecipesFilter = chip.dataset.filter || 'all';
            renderAllRecipes(state);
        });
    }

    const fridgeSearchInput = $('fridge-search-input');
    if (fridgeSearchInput) {
        fridgeSearchInput.addEventListener('input', e => {
            state.fridgeSearch = e.target.value || '';
            renderDashboard(state);
        });
    }

    const fridgeFilterBadge = $('fridge-filter-badge');
    if (fridgeFilterBadge) {
        fridgeFilterBadge.addEventListener('click', () => {
            state.fridgeFilter = 'all';
            renderDashboard(state);
        });
    }

    const btnFridgeViewToggle = $('btn-fridge-view-toggle');
    if (btnFridgeViewToggle) {
        btnFridgeViewToggle.addEventListener('click', () => {
            state.fridgeViewMode = state.fridgeViewMode === 'grid' ? 'list' : 'grid';
            renderDashboard(state);
        });
    }

    const miauCompanion = $('miau-companion');
    if (miauCompanion) {
        const avatarSlot = $('miau-companion-avatar');
        if (avatarSlot && !avatarSlot.hasChildNodes()) {
            const splashSvg = document.querySelector('#app-splash .miau-svg');
            if (splashSvg) {
                const clone = splashSvg.cloneNode(true);
                const clip = clone.querySelector('#squircleClip');
                if (clip) clip.setAttribute('id', 'squircleClipCompanion');
                const clippedGroup = clone.querySelector('[clip-path="url(#squircleClip)"]');
                if (clippedGroup) clippedGroup.setAttribute('clip-path', 'url(#squircleClipCompanion)');
                avatarSlot.appendChild(clone);
            }
        }
        miauCompanion.addEventListener('click', () => {
            const speechEl = $('miau-speech-text');
            if (speechEl) {
                speechEl.classList.remove('is-changing');
                void speechEl.offsetWidth;
                speechEl.classList.add('is-changing');
            }
            cycleMiauSpeech(state);
            miauCompanion.classList.remove('is-bouncing');
            void miauCompanion.offsetWidth;
            miauCompanion.classList.add('is-bouncing');
        });
    }

    const addNameInput = $('add-name');
    if (addNameInput) {
        addNameInput.addEventListener('input', () => onAddNameInput(state));
        setupAutocomplete({
            inputEl: addNameInput,
            listEl: $('add-name-list'),
            arrowEl: $('add-name-arrow'),
            getCatalog: () => state.catalog,
            onSelect: () => {
                onAddNameInput(state);
                if (addNameInput) addNameInput.blur();
            }
        });
    }

    const quickAddChips = $('quick-add-chips');
    if (quickAddChips) {
        quickAddChips.addEventListener('click', e => {
            const chip = e.target.closest('.quick-add-chip');
            if (!chip || !addNameInput) return;
            addNameInput.value = toDisplayText(chip.dataset.name || '');
            onAddNameInput(state);
            const amtEl = $('add-amount');
            if (amtEl && chip.dataset.amount) {
                amtEl.value = chip.dataset.amount;
            }
        });
    }

    const addLeftover = $('add-leftover');
    if (addLeftover) addLeftover.addEventListener('change', () => onAddNameInput(state));

    const editNameInput = $('edit-name');
    if (editNameInput) {
        editNameInput.addEventListener('input', () => onEditNameInput(state));
        setupAutocomplete({
            inputEl: editNameInput,
            listEl: $('edit-name-list'),
            arrowEl: $('edit-name-arrow'),
            getCatalog: () => state.catalog,
            onSelect: () => {
                onEditNameInput(state);
                if (editNameInput) editNameInput.blur();
            }
        });
    }

    setupUnitDropdown({
        selectEl: $('add-unit'),
        displayEl: $('add-unit-display'),
        listEl: $('add-unit-list'),
        arrowEl: $('add-unit-arrow'),
        amountInputEl: $('add-amount'),
        nameInputEl: $('add-name')
    });
    setupUnitDropdown({
        selectEl: $('edit-unit'),
        displayEl: $('edit-unit-display'),
        listEl: $('edit-unit-list'),
        arrowEl: $('edit-unit-arrow'),
        amountInputEl: $('edit-amount'),
        nameInputEl: $('edit-name')
    });

    setupDatePicker({
        inputEl: $('add-expiry'),
        displayEl: $('add-expiry-display'),
        arrowEl: $('add-expiry-arrow'),
        popupEl: $('add-expiry-popup'),
        allowClear: true
    });
    setupDatePicker({
        inputEl: $('edit-expiry'),
        displayEl: $('edit-expiry-display'),
        arrowEl: $('edit-expiry-arrow'),
        popupEl: $('edit-expiry-popup'),
        allowClear: false,
        placeholder: 'Chọn ngày'
    });

    renderUnitOptions($('add-unit'), DEFAULT_ALL_UNITS, 'g');

    // Khi Thêm / Sửa / Xóa xong -> cập nhật lại Dashboard & đồng bộ lịch nhắc lên Push Server
    const addForm = $('add-form');
    if (addForm) addForm.addEventListener('submit', e => {
        if (document.activeElement?.blur) document.activeElement.blur();
        onAddSubmit(e, state, refreshFridgeAndNotifications);
    });

    const editForm = $('edit-form');
    if (editForm) editForm.addEventListener('submit', e => {
        if (document.activeElement?.blur) document.activeElement.blur();
        onEditSubmit(e, state, refreshFridgeAndNotifications);
    });

    const btnDelete = $('btn-delete');
    if (btnDelete) btnDelete.addEventListener('click', () => onDelete(state, refreshFridgeAndNotifications));

    const detailContent = $('recipe-detail-content');
    if (detailContent) detailContent.addEventListener('click', e => onDetailClick(e, state));

    const locModal = $('location-modal');
    const locClose = $('location-modal-close');
    const locGrid = $('location-store-grid');
    if (locClose) locClose.addEventListener('click', closeLocationModal);
    if (locModal) {
        locModal.addEventListener('click', e => {
            if (e.target === locModal) closeLocationModal();
        });
    }
    if (locGrid) {
        locGrid.addEventListener('click', e => {
            const storeBtn = e.target.closest('.store-btn');
            if (!storeBtn) return;
            handleStoreClick(storeBtn.dataset.store);
        });
    }

    const cookModal = $('cook-complete-modal');
    const cookHomeBtn = $('cook-complete-home');
    const finishAndReturnHome = () => {
        if (cookModal) {
            cookModal.classList.remove('open');
            cookModal.style.display = 'none';
            cookModal.setAttribute('aria-hidden', 'true');
        }
        window.showScreen('dashboard-screen');
    };
    if (cookHomeBtn) cookHomeBtn.addEventListener('click', finishAndReturnHome);
    if (cookModal) {
        cookModal.addEventListener('click', e => {
            if (e.target === cookModal) finishAndReturnHome();
        });
    }

    const closeMealChoiceModal = () => {
        const modal = $('meal-choice-modal');
        if (!modal) return;
        modal.classList.remove('open');
        modal.setAttribute('aria-hidden', 'true');
    };

    $('btn-meal-cook-home')?.addEventListener('click', () => {
        setTodayMealChoice('cook');
        closeMealChoiceModal();
    });

    $('btn-meal-eat-out')?.addEventListener('click', () => {
        const slotCtx = getCurrentSlotContext();
        setTodayMealChoice('eat_out');
        markMealSlotCooked();
        skipTodayMealSlotInPlan(state, slotCtx.slot);
        renderDashboard(state);
        if ($('meal-choice-title')) $('meal-choice-title').textContent = 'Chúc bạn có một bữa ăn ngon miệng!';
        if ($('meal-choice-desc')) $('meal-choice-desc').textContent = 'Hẹn gặp lại bạn ở bữa tiếp theo trên MiauCook nhé.';
        if ($('meal-choice-actions')) $('meal-choice-actions').style.display = 'none';
        if ($('meal-choice-after-eat-out')) $('meal-choice-after-eat-out').style.display = 'grid';
    });

    $('btn-meal-stay-app')?.addEventListener('click', closeMealChoiceModal);

    $('btn-meal-exit-app')?.addEventListener('click', () => {
        window.close();
        setTimeout(() => {
            if ($('meal-choice-title')) $('meal-choice-title').textContent = 'Hẹn gặp lại bạn!';
            if ($('meal-choice-desc')) $('meal-choice-desc').textContent = 'Bạn có thể đóng cửa sổ hoặc ứng dụng này ngay bây giờ.';
            if ($('meal-choice-after-eat-out')) $('meal-choice-after-eat-out').style.display = 'none';
        }, 120);
    });

    // Đăng ký sự kiện cho Thực đơn 7 ngày, Đi chợ & Hồ sơ (thay cho modal Cài đặt cũ)
    bindMealPlanEvents(state);
    bindShoppingEvents(state, refreshFridgeAndNotifications);

    $('btn-open-account')?.addEventListener('click', () => {
        const activeScreen = document.querySelector('.screen.active')?.id || 'dashboard-screen';
        openAccountScreen(activeScreen);
    });

    $('btn-open-settings')?.addEventListener('click', () => {
        const activeScreen = document.querySelector('.screen.active')?.id || 'dashboard-screen';
        openProfileScreen(activeScreen);
    });

    setInAppNotifier(showInAppToast);
    $('in-app-notif-close')?.addEventListener('click', () => {
        $('in-app-notif-banner')?.classList.remove('show');
        window.dispatchEvent(new CustomEvent('miaucook:stop-alarm'));
    });

    const syncNotifStatusNote = () => {
        const noteEl = $('app-set-notif-status');
        if (!noteEl) return;
        const info = getNotificationStatusInfo();
        noteEl.classList.remove('warn');
        if (info.isIOSNeedsInstall) {
            noteEl.textContent = 'Trên iPhone: bấm Chia sẻ → Thêm vào Màn hình chính rồi mở app từ icon để bật thông báo hệ thống (thông báo trong app vẫn chạy).';
            noteEl.classList.add('warn');
        } else if (info.permission === 'granted') {
            noteEl.textContent = 'Đã bật thông báo hệ thống & hẹn giờ nhắc hạn.';
        } else if (info.permission === 'denied') {
            noteEl.textContent = 'Trình duyệt đang chặn thông báo hệ thống — hãy mở khóa quyền trong Cài đặt trang web (banner trong app vẫn hoạt động).';
            noteEl.classList.add('warn');
        } else {
            noteEl.textContent = 'Bấm bật nhắc nhở hoặc Gửi thử thông báo để cấp quyền hiển thị thông báo trên máy.';
        }
    };

    const appSettingsModal = $('app-settings-modal');
    const openAppSettingsModal = () => {
        if (!appSettingsModal) return;
        const curLang = getLanguage();
        document.querySelectorAll('#app-lang-pills .lang-pill').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.lang === curLang);
        });

        const curVid = getBgmVideoId();
        document.querySelectorAll('#app-bgm-track-list .bgm-track-btn').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.vid === curVid);
        });

        if ($('app-set-bgm-enabled')) $('app-set-bgm-enabled').checked = isBgmEnabled();
        if ($('app-set-sfx-enabled')) $('app-set-sfx-enabled').checked = isSfxEnabled();
        const vol = getBgmVolume();
        const volRange = $('app-set-bgm-volume');
        if (volRange) {
            volRange.value = String(vol);
            volRange.style.setProperty('--vol-pct', `${vol}%`);
            const isAppleMobile = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
                (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
            volRange.disabled = isAppleMobile;
        }
        if ($('app-set-bgm-vol-val')) $('app-set-bgm-vol-val').textContent = `${vol}%`;

        const formatTimeStr = (h, m) =>
            `${String(Math.max(0, Math.min(23, Number(h) || 0))).padStart(2, '0')}:${String(Math.max(0, Math.min(59, Number(m) || 0))).padStart(2, '0')}`;

        const syncNotifTimeUI = (daysVal, hourVal, minuteVal, forceCustom = false) => {
            const dNum = Number(daysVal ?? 2);
            const hNum = Number(hourVal ?? 8);
            const mNum = Number(minuteVal ?? 0);
            if ($('app-set-notif-days')) $('app-set-notif-days').value = String(dNum);
            if ($('app-set-notif-hour')) $('app-set-notif-hour').value = String(hNum);
            if ($('app-set-notif-minute')) $('app-set-notif-minute').value = String(mNum);

            document.querySelectorAll('#app-set-notif-day-pills .notif-preset-pill').forEach(btn => {
                btn.classList.toggle('active', Number(btn.dataset.days) === dNum);
            });

            const timeStr = formatTimeStr(hNum, mNum);
            if ($('app-set-notif-time-input')) $('app-set-notif-time-input').value = timeStr;
            if ($('app-set-notif-custom-preview')) $('app-set-notif-custom-preview').textContent = timeStr;

            let matchedPreset = false;
            document.querySelectorAll('#app-set-notif-time-pills .notif-rhythm-btn').forEach(btn => {
                if (btn.dataset.custom === 'true') return;
                const isMatch = !forceCustom && Number(btn.dataset.hour) === hNum && Number(btn.dataset.minute) === mNum;
                btn.classList.toggle('active', isMatch);
                if (isMatch) matchedPreset = true;
            });

            const customBtn = document.querySelector('#app-set-notif-time-pills .notif-rhythm-btn[data-custom="true"]');
            const customRow = $('app-set-notif-custom-row');
            const showCustom = forceCustom || !matchedPreset;
            if (customBtn) customBtn.classList.toggle('active', showCustom);
            if (customRow) customRow.style.display = showCustom ? 'block' : 'none';
        };

        document.querySelectorAll('#app-set-notif-day-pills .notif-preset-pill').forEach(btn => {
            btn.onclick = () => {
                syncNotifTimeUI(
                    Number(btn.dataset.days),
                    $('app-set-notif-hour')?.value ?? 8,
                    $('app-set-notif-minute')?.value ?? 0
                );
            };
        });

        document.querySelectorAll('#app-set-notif-time-pills .notif-rhythm-btn').forEach(btn => {
            btn.onclick = () => {
                const days = Number($('app-set-notif-days')?.value ?? 2);
                if (btn.dataset.custom === 'true') {
                    syncNotifTimeUI(
                        days,
                        $('app-set-notif-hour')?.value ?? 8,
                        $('app-set-notif-minute')?.value ?? 0,
                        true
                    );
                } else {
                    syncNotifTimeUI(days, Number(btn.dataset.hour), Number(btn.dataset.minute), false);
                }
            };
        });

        const timeInput = $('app-set-notif-time-input');
        if (timeInput) {
            timeInput.onchange = e => {
                const [hh, mm] = String(e.target.value || '08:00').split(':').map(Number);
                syncNotifTimeUI(
                    Number($('app-set-notif-days')?.value ?? 2),
                    Number.isFinite(hh) ? hh : 8,
                    Number.isFinite(mm) ? mm : 0,
                    true
                );
            };
        }

        const userSettings = getUserSettings();
        const rem = userSettings.reminders || {};
        if ($('app-set-notif-enabled')) $('app-set-notif-enabled').checked = rem.enabled !== false;
        syncNotifTimeUI(rem.days_before ?? 2, rem.hour ?? 8, rem.minute ?? 0);
        if ($('app-set-notif-title')) $('app-set-notif-title').value = rem.custom_title || '';
        if ($('app-set-notif-msg')) $('app-set-notif-msg').value = rem.custom_message || '';
        syncNotifStatusNote();

        appSettingsModal.classList.add('open');
        appSettingsModal.setAttribute('aria-hidden', 'false');
    };
    const closeAppSettingsModal = () => {
        if (!appSettingsModal) return;
        appSettingsModal.classList.remove('open');
        appSettingsModal.setAttribute('aria-hidden', 'true');
    };

    $('btn-open-app-settings')?.addEventListener('click', openAppSettingsModal);
    $('app-settings-close')?.addEventListener('click', closeAppSettingsModal);
    appSettingsModal?.addEventListener('click', e => {
        if (e.target === appSettingsModal) closeAppSettingsModal();
    });

    $('app-lang-pills')?.addEventListener('click', e => {
        const pill = e.target.closest('.lang-pill');
        if (!pill) return;
        const lang = setLanguage(pill.dataset.lang || 'vi');
        document.querySelectorAll('#app-lang-pills .lang-pill').forEach(btn => {
            btn.classList.toggle('active', btn === pill);
        });
        applyLanguageToDOM(lang);
    });

    $('app-bgm-track-list')?.addEventListener('click', e => {
        const trackBtn = e.target.closest('.bgm-track-btn');
        if (!trackBtn) return;
        const vid = trackBtn.dataset.vid;
        if (!vid) return;
        setBgmVideoId(vid);
        document.querySelectorAll('#app-bgm-track-list .bgm-track-btn').forEach(btn => {
            btn.classList.toggle('active', btn === trackBtn);
        });
        if ($('app-set-bgm-enabled')?.checked) {
            setBgmEnabled(true);
            ensureBgmStartedOnGesture();
        }
    });

    $('app-set-bgm-volume')?.addEventListener('input', e => {
        const vol = setBgmVolume(e.target.value);
        e.target.style.setProperty('--vol-pct', `${vol}%`);
        if ($('app-set-bgm-vol-val')) $('app-set-bgm-vol-val').textContent = `${vol}%`;
    });

    $('app-set-bgm-enabled')?.addEventListener('change', e => {
    const on = Boolean(e.target.checked);
    setBgmEnabled(on);
    if (on) ensureBgmStartedOnGesture();
    syncBgmBtnUI(on);
    });

    $('app-set-sfx-enabled')?.addEventListener('change', e => {
        setSfxEnabled(Boolean(e.target.checked));
    });

    $('app-set-notif-enabled')?.addEventListener('change', async e => {
        if (e.target.checked) {
            await requestExpiryNotificationPermission();
        }
        syncNotifStatusNote();
    });

    $('app-set-notif-test')?.addEventListener('click', async () => {
        await requestExpiryNotificationPermission();
        syncNotifStatusNote();
        const customTitle = $('app-set-notif-title')?.value?.trim() || 'MiauCook nhắc hạn dùng';
        const customMsg = $('app-set-notif-msg')?.value?.trim() || 'Mèo Méo nhắc nè: {name} sắp hết hạn rồi, nấu ngay nha!';
        const title = customTitle.replace(/\{name\}/gi, 'Thịt ba chỉ');
        const body = customMsg.replace(/\{name\}/gi, 'Thịt ba chỉ');
        const ok = await showLocalPopupNotification({
            title,
            body,
            tag: `test-${Date.now()}`,
            dedupe: false
        });
        if (!ok) {
            showInAppToast({ title, body });
        }
    });

    $('app-settings-save')?.addEventListener('click', () => {
        const bgmOn = Boolean($('app-set-bgm-enabled')?.checked);
        const sfxOn = Boolean($('app-set-sfx-enabled')?.checked);
        setBgmEnabled(bgmOn);
        setSfxEnabled(sfxOn);
        syncBgmBtnUI(bgmOn);
        setBgmVolume($('app-set-bgm-volume')?.value || 28);

        updateUserSettings({
            reminders: {
                enabled: Boolean($('app-set-notif-enabled')?.checked),
                days_before: Number($('app-set-notif-days')?.value ?? 2),
                hour: Number($('app-set-notif-hour')?.value ?? 8),
                minute: Number($('app-set-notif-minute')?.value ?? 0),
                custom_title: $('app-set-notif-title')?.value?.trim() || '',
                custom_message: $('app-set-notif-msg')?.value?.trim() || ''
            }
        });
        setupAndSyncNotifications(Boolean($('app-set-notif-enabled')?.checked));
        closeAppSettingsModal();
    });

    bindProfileEvents(async () => {
        ensureMealPlanState(state, true);
        renderDashboard(state);
        renderRecipesWithChips(state);
        renderMealPlan(state);
        renderSummary(state);
        await setupAndSyncNotifications(true);
        scheduleCloudSync();
    });

    bindAuthEvents(() => {
        ensureMealPlanState(state, true);
        renderDashboard(state);
        renderRecipesWithChips(state);
        renderMealPlan(state);
        renderShoppingList(state);
        renderSummary(state);
    });
}

async function init() {
    try {
        const [data] = await Promise.all([
            loadStaticData(),
            loadPrices().catch(err => {
                console.warn('Không tải được prices.json:', err);
                return null;
            })
        ]);
        state.catalog = data.ingredients || [];
        state.baseRecipes = data.recipes || [];
    } catch (err) {
        console.error(err);
        alert('Không tải được data.json. Hãy chạy app bằng server (Live Server / npx serve).');
        return;
    }

    state.baseInstructions = await loadInstructions();
    const mergedCustom = mergeWithCustomRecipes(state.baseRecipes, state.baseInstructions);
    state.recipes = mergedCustom.recipes;
    state.instructions = mergedCustom.instructions;
    buildIngredientDatalist();
    hookNavigation();
    bindEvents();
    syncRecipeContextChips(state);
    applyLanguageToDOM(getLanguage());
    startI18nObserver();
    renderDashboard(state);
    renderSummary(state);

    const startOnboardingFlow = () => {
        if (hasCompletedInitialProfile()) return;
        const currentSettings = getUserSettings();
        const savedName = String(currentSettings.display_name || '').trim();
        const welcomeModal = $('welcome-name-modal');
        const nameInput = $('welcome-name-input');
        const nextBtn = $('btn-welcome-name-next');
        const catTransition = $('cat-run-transition');
        const catGreeting = $('cat-run-greeting');

        if (savedName || !welcomeModal || !nextBtn) {
            openProfileScreen('dashboard-screen', { isOnboarding: true });
            return;
        }

        const submitWelcomeName = () => {
            const rawName = String(nameInput?.value || '').trim().slice(0, 40);
            const finalName = rawName || 'Bạn';
            updateUserSettings({ display_name: finalName });
            welcomeModal.classList.remove('open');
            welcomeModal.setAttribute('aria-hidden', 'true');
            nameInput?.blur?.();

            const splash = $('app-splash');
            if (splash) {
                const oldContent = splash.querySelector('.splash-content');
                if (oldContent) {
                    const freshContent = oldContent.cloneNode(true);
                    oldContent.replaceWith(freshContent);
                }
                const brandEl = splash.querySelector('.splash-brand');
                if (brandEl) {
                    const lang = getLanguage();
                    brandEl.textContent = lang === 'en'
                        ? `Welcome ${finalName} to Miau Cook`
                        : lang === 'ja'
                            ? `${finalName}さん、Miau Cookへようこそ`
                            : `Chào mừng ${finalName} đã đến với Miau Cook`;
                    brandEl.classList.add('splash-brand--welcome');
                }
                splash.classList.remove('fade-out');
                splash.style.display = 'flex';
                setTimeout(() => {
                    openProfileScreen('dashboard-screen', { isOnboarding: true });
                    splash.classList.add('fade-out');
                    setTimeout(() => {
                        splash.style.display = 'none';
                        const resetBrand = splash.querySelector('.splash-brand');
                        if (resetBrand) {
                            resetBrand.textContent = 'MiauCook';
                            resetBrand.classList.remove('splash-brand--welcome');
                        }
                    }, 600);
                }, 1800);
            } else {
                openProfileScreen('dashboard-screen', { isOnboarding: true });
            }
        };

        nextBtn.onclick = submitWelcomeName;
        if (nameInput) {
            nameInput.onkeydown = e => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    submitWelcomeName();
                }
            };
        }

        setTimeout(() => {
            welcomeModal.classList.add('open');
            welcomeModal.setAttribute('aria-hidden', 'false');
        }, 1100);
    };

    startOnboardingFlow();

    const updateWeatherWithDeviceLocation = async (forceRefresh = false) => {
        if (!isGeolocationSupported()) return false;
        try {
            const coords = await requestUserLocation();
            saveWeatherCoords(coords);
            await refreshWeatherContext(state, coords, { forceRefresh });
            renderDashboard(state);
            syncRecipeContextChips(state);
            if (document.getElementById('recipes-screen')?.classList.contains('active')) {
                renderRecipesWithChips(state);
            }
            return true;
        } catch {
            return false;
        }
    };

    // Tải ngầm dữ liệu thời tiết Open-Meteo (ưu tiên tọa độ đã lưu trước, sau đó xin/cập nhật theo GPS)
    refreshWeatherContext(state).then(() => {
        renderDashboard(state);
        syncRecipeContextChips(state);
        if (document.getElementById('recipes-screen')?.classList.contains('active')) {
            renderRecipesWithChips(state);
        }
    });

    const weatherPermModal = $('weather-permission-modal');
    const closeWeatherPermModal = () => {
        if (!weatherPermModal) return;
        weatherPermModal.classList.remove('open');
        weatherPermModal.setAttribute('aria-hidden', 'true');
    };
    $('btn-weather-later')?.addEventListener('click', () => {
        markWeatherLocationAsked(true);
        closeWeatherPermModal();
    });
    $('btn-weather-allow')?.addEventListener('click', async () => {
        markWeatherLocationAsked(true);
        closeWeatherPermModal();
        await updateWeatherWithDeviceLocation(true);
    });
    $('recipe-chip-weather')?.addEventListener('click', () => {
        updateWeatherWithDeviceLocation(true);
    });

    const initWeatherPermissionFlow = async () => {
        if (!isGeolocationSupported()) return;
        let permissionState = 'prompt';
        try {
            if (navigator.permissions?.query) {
                const status = await navigator.permissions.query({ name: 'geolocation' });
                permissionState = status.state;
            }
        } catch {
            // Safari cũ không hỗ trợ permissions.query('geolocation')
        }

        if (permissionState === 'granted' || getSavedWeatherCoords()) {
            updateWeatherWithDeviceLocation(false);
            return;
        }
        if (permissionState === 'denied' || hasAskedWeatherLocation() || !hasCompletedInitialProfile()) {
            return;
        }
        setTimeout(() => {
            const hasBlockingModal = document.querySelector('.map-modal-backdrop.open, .bottom-sheet-backdrop.open');
            if (hasBlockingModal || !weatherPermModal) return;
            weatherPermModal.classList.add('open');
            weatherPermModal.setAttribute('aria-hidden', 'false');
        }, 2100);
    };
    initWeatherPermissionFlow();

    window.enableExpiryNotifications = () => setupAndSyncNotifications(true);
    window.setSummaryStatus = (status) => setSummaryDemoStatus(status, state);
    setupAndSyncNotifications(false);

    const amountInput = $('add-amount');
    const stepAmount = (direction) => {
        if (!amountInput) return;
        const unit = String($('add-unit')?.value || 'g').trim().toLowerCase();
        const isSmallFloat = ['kg', 'l'].includes(unit);
        const step = ['g', 'ml'].includes(unit) ? 50 : (isSmallFloat ? 0.5 : 1);
        const minVal = ['g', 'ml'].includes(unit) ? 10 : (isSmallFloat ? 0.5 : 1);
        const current = Number(amountInput.value);
        const base = Number.isFinite(current) && current > 0 ? current : 0;
        const next = direction > 0
            ? Math.round((base + step) * 100) / 100
            : Math.max(minVal, Math.round((base - step) * 100) / 100);
        amountInput.value = String(next);
        amountInput.dispatchEvent(new Event('input', { bubbles: true }));
    };
    const btnUp = $('add-amount-up');
    const btnDown = $('add-amount-down');
    if (btnUp) btnUp.addEventListener('click', () => stepAmount(1));
    if (btnDown) btnDown.addEventListener('click', () => stepAmount(-1));
    const bindCustomRecipeModal = () => {
        const modal = $('custom-recipe-modal');
        const form = $('custom-recipe-form');
        const rowsContainer = $('custom-rec-ing-rows');
        const addIngBtn = $('custom-rec-add-ing');
        if (!modal || !form || !rowsContainer) return;

        const appendIngRow = () => {
            const row = document.createElement('div');
            row.style.cssText = 'display:flex; gap:6px; align-items:center;';
            row.innerHTML = `
                <div class="autocomplete-wrapper" style="flex:1;">
                  <input type="hidden" class="custom-ing-id" value="" />
                  <input type="text" class="input-control custom-ing-name" placeholder="Gõ để chọn, ví dụ: Cà chua" autocomplete="off" enterkeyhint="done" required />
                  <button type="button" class="autocomplete-arrow" aria-label="Mở danh sách nguyên liệu">▼</button>
                  <div class="autocomplete-list"></div>
                </div>
                <input type="number" class="input-control custom-ing-amt" min="1" step="any" value="1" style="width:68px; text-align:center;" enterkeyhint="done" />
                <span class="custom-ing-unit" style="font-size:12px; color:#4f5f53; min-width:28px; text-align:center;">g</span>
                <button type="button" class="btn-meal-tool custom-ing-del" style="padding:6px 10px;">✕</button>
            `;
            const idEl = row.querySelector('.custom-ing-id');
            const nameEl = row.querySelector('.custom-ing-name');
            const arrowEl = row.querySelector('.autocomplete-arrow');
            const listEl = row.querySelector('.autocomplete-list');
            const unitEl = row.querySelector('.custom-ing-unit');

            setupAutocomplete({
                inputEl: nameEl,
                listEl,
                arrowEl,
                getCatalog: () => state.catalog,
                onSelect: (ing) => {
                    idEl.value = ing?.id || '';
                    if (unitEl) unitEl.textContent = ing?.default_unit || 'g';
                }
            });
            nameEl.addEventListener('input', () => {
                const typed = nameEl.value.trim().toLowerCase();
                const matched = (state.catalog || []).find(c => c.name.toLowerCase() === typed);
                idEl.value = matched ? matched.id : '';
                if (unitEl) unitEl.textContent = matched?.default_unit || 'g';
            });
            row.querySelector('.custom-ing-del').onclick = () => {
                if (rowsContainer.children.length > 1) row.remove();
            };
            rowsContainer.appendChild(row);
        };

        const openModal = () => {
            form.reset();
            rowsContainer.innerHTML = '';
            appendIngRow();
            modal.classList.add('open');
            modal.setAttribute('aria-hidden', 'false');
        };
        const closeModal = () => {
            modal.classList.remove('open');
            modal.setAttribute('aria-hidden', 'true');
        };

        $('btn-open-custom-recipe')?.addEventListener('click', openModal);
        $('custom-recipe-close')?.addEventListener('click', closeModal);
        modal.addEventListener('click', e => {
            if (e.target === modal) closeModal();
        });
        addIngBtn?.addEventListener('click', appendIngRow);

        form.addEventListener('submit', e => {
            e.preventDefault();
            const ingRows = Array.from(rowsContainer.children).map(row => ({
                ingredient_id: row.querySelector('.custom-ing-id')?.value,
                amount: Number(row.querySelector('.custom-ing-amt')?.value)
            }));
            try {
                addCustomRecipe({
                    name: $('custom-rec-name')?.value,
                    recipe_type: $('custom-rec-type')?.value,
                    cook_time_minutes: $('custom-rec-time')?.value,
                    ingredients_required: ingRows,
                    steps_text: $('custom-rec-steps')?.value
                });
                const merged = mergeWithCustomRecipes(state.baseRecipes || [], state.baseInstructions || []);
                state.recipes = merged.recipes;
                state.instructions = merged.instructions;
                renderAllRecipes(state);
                renderRecipesWithChips(state);
                closeModal();
            } catch (err) {
                alert(err?.message || 'Không thể lưu món ăn.');
            }
        });
    };
    bindCustomRecipeModal();

    setupInstallBanner();
}

init();
// ================= HIỆU ỨNG SPLASH SCREEN KHI MỞ APP =================
function openMealChoiceModalIfNeeded() {
  if (!hasCompletedInitialProfile()) return;
  if (isMealSlotCookedToday() || getTodayMealChoice()) return;
  const dashboard = document.getElementById('dashboard-screen');
  if (!dashboard || !dashboard.classList.contains('active')) return;

  const modal = document.getElementById('meal-choice-modal');
  if (!modal) return;

  const catSlot = document.getElementById('meal-choice-cat-slot');
  if (catSlot) {
    catSlot.innerHTML = '';
    const splashSvg = document.querySelector('#app-splash .miau-svg');
    if (splashSvg) {
      const clone = splashSvg.cloneNode(true);
      const clip = clone.querySelector('#squircleClip');
      if (clip) clip.setAttribute('id', 'squircleClipMealChoice');
      const clippedGroup = clone.querySelector('[clip-path="url(#squircleClip)"]');
      if (clippedGroup) clippedGroup.setAttribute('clip-path', 'url(#squircleClipMealChoice)');
      catSlot.appendChild(clone);
    }
  }

  const slotCtx = getCurrentSlotContext();
  const titleEl = document.getElementById('meal-choice-title');
  const descEl = document.getElementById('meal-choice-desc');
  const actionsEl = document.getElementById('meal-choice-actions');
  const afterEl = document.getElementById('meal-choice-after-eat-out');

  if (titleEl) titleEl.textContent = `Đến giờ ${slotCtx.label} rồi!`;
  if (descEl) descEl.textContent = 'Hôm nay bạn chọn nấu ăn ở nhà hay đi ăn ngoài?';
  if (actionsEl) actionsEl.style.display = 'grid';
  if (afterEl) afterEl.style.display = 'none';

  modal.classList.add('open');
  modal.setAttribute('aria-hidden', 'false');
}

function runAppSplashTransition() {
  const splash = document.getElementById('app-splash');
  const dashboard = document.getElementById('dashboard-screen');
  if (!splash) {
    openMealChoiceModalIfNeeded();
    return;
  }

  setTimeout(() => {
    splash.classList.add('fade-out');

    setTimeout(() => {
      if (dashboard) dashboard.classList.remove('dashboard-loading');
    }, 150);

    setTimeout(() => {
      splash.style.display = 'none';
      openMealChoiceModalIfNeeded();
    }, 600);
  }, 1800);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', runAppSplashTransition);
} else {
  runAppSplashTransition();
}