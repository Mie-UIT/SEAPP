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
    handleStoreClick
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
import { getLanguage, setLanguage, applyLanguageToDOM, startI18nObserver } from './services/i18nService.js';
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
    getCurrentSlotContext,
    getTodayMealChoice,
    setTodayMealChoice,
    isMealSlotCookedToday,
    markMealSlotCooked
} from './ui/contextHelper.js';
import { bindAuthEvents, openAccountScreen } from './ui/authUI.js';
import { scheduleCloudSync } from './services/cloudSyncService.js';

// Cấu hình kết nối Push Server (server/index.js) - cấu hình nội bộ, không hiển thị trên UI người dùng
const PRODUCTION_PUSH_SERVER_URL = '';
const FALLBACK_VAPID_PUBLIC_KEY = 'THAY_VAPID_PUBLIC_KEY_TRONG_SERVER_ENV_EXAMPLE';

function getPushServerUrl() {
    if (PRODUCTION_PUSH_SERVER_URL) return PRODUCTION_PUSH_SERVER_URL.replace(/\/$/, '');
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
    window.showScreen = function (screenId) {
        if (typeof baseShowScreen === 'function') {
            baseShowScreen(screenId);
        }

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
        if (screenId === 'recipes-screen') renderRecipes(state);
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

    const btnOpenAllRecipes = $('btn-open-all-recipes');
    if (btnOpenAllRecipes) {
        btnOpenAllRecipes.addEventListener('click', () => window.showScreen('all-recipes-screen'));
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
            addNameInput.value = chip.dataset.name || '';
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

        const userSettings = getUserSettings();
        const rem = userSettings.reminders || {};
        if ($('app-set-notif-enabled')) $('app-set-notif-enabled').checked = rem.enabled !== false;
        if ($('app-set-notif-days')) $('app-set-notif-days').value = String(rem.days_before ?? 2);
        if ($('app-set-notif-hour')) $('app-set-notif-hour').value = String(rem.hour ?? 8);
        if ($('app-set-notif-minute')) $('app-set-notif-minute').value = String(rem.minute ?? 0);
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
        if (on) {
            ensureBgmStartedOnGesture();
        } else {
            setBgmEnabled(true);
            toggleBgm();
        }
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
        renderRecipes(state);
        renderMealPlan(state);
        renderSummary(state);
        await setupAndSyncNotifications(true);
        scheduleCloudSync();
    });

    bindAuthEvents(() => {
        ensureMealPlanState(state, true);
        renderDashboard(state);
        renderRecipes(state);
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
        state.recipes = data.recipes || [];
    } catch (err) {
        console.error(err);
        alert('Không tải được data.json. Hãy chạy app bằng server (Live Server / npx serve).');
        return;
    }

    state.instructions = await loadInstructions();
    buildIngredientDatalist();
    hookNavigation();
    bindEvents();
    applyLanguageToDOM(getLanguage());
    startI18nObserver();
    renderDashboard(state);
    renderSummary(state);

    if (!hasCompletedInitialProfile()) {
        openProfileScreen('dashboard-screen', { isOnboarding: true });
    }

    // Tải ngầm dữ liệu thời tiết Open-Meteo để phục vụ gợi ý theo ngữ cảnh
    refreshWeatherContext(state).then(() => {
        renderDashboard(state);
        if (document.getElementById('recipes-screen')?.classList.contains('active')) {
            renderRecipes(state);
        }
    });

    window.enableExpiryNotifications = () => setupAndSyncNotifications(true);
    window.setSummaryStatus = (status) => setSummaryDemoStatus(status, state);
    setupAndSyncNotifications(false);

    const amountInput = $('add-amount');
    const stepAmount = (direction) => {
        if (!amountInput) return;
        const unit = String($('add-unit')?.value || 'g').trim().toLowerCase();
        const isSmallFloat = ['kg', 'l'].includes(unit) || HALF_STEP_UNITS.includes(unit);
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