import { loadStaticData } from './services/storageService.js';
import { $ } from './ui/domUtils.js';
import { renderDashboard } from './ui/dashboardUI.js';
import {
    listFridgeItems,
    getFridgeGroupedByStatus,
    HALF_STEP_UNITS,
    deductFridgeIngredients
} from './services/fridgeService.js';

// Import thuật toán gợi ý từ thư mục js/ ngang hàng với src/
import { matchAndRankRecipes } from '../js/algorithm.js';
import { convertToDefaultUnitApprox } from './services/unitService.js';
import { getUserSettings } from './services/userSettingsService.js';
import {
    syncExpiryReminders,
    requestExpiryNotificationPermission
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
    openRecipe,
    onDetailClick,
    closeLocationModal,
    handleStoreClick
} from './ui/recipeUI.js';
import { setupInstallBanner } from './ui/installBannerUI.js';

const state = {
    catalog: [],
    recipes: [],
    instructions: [],
    labelToIngredient: new Map(),
    editingId: null,
    currentRecipeId: null,
    servings: 2,
    topRecipeId: null,
    cookMode: false,
    usageMode: 'recipe',
    customUsage: {},
    ingredientSwaps: {},
    activeTimer: null,
    timerLabel: ''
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

/* ---------------------------------------------------------------
 * Dashboard tủ lạnh & Gợi ý thông minh (Có fallback tự động)
 * ------------------------------------------------------------- */
function buildNormalizedFridgeMap() {
    const items = listFridgeItems();
    const fridgeMap = {};

    items.forEach(item => {
        if (item.is_leftover || !item.ingredient_id) return;
        const catalogItem = state.catalog.find(c => c.id === item.ingredient_id);
        const convertedAmount = catalogItem
            ? convertToDefaultUnitApprox(catalogItem, item.amount, item.unit)
            : (Number(item.amount) || 0);

        if (!fridgeMap[item.ingredient_id]) {
            fridgeMap[item.ingredient_id] = {
                amount: convertedAmount,
                remaining_days: item.remaining_days
            };
        } else {
            fridgeMap[item.ingredient_id].amount = Math.round((fridgeMap[item.ingredient_id].amount + convertedAmount) * 100) / 100;
            fridgeMap[item.ingredient_id].remaining_days = Math.min(fridgeMap[item.ingredient_id].remaining_days, item.remaining_days);
        }
    });

    return fridgeMap;
}

function computeSuggestions() {
    try {
        const fridgeMap = buildNormalizedFridgeMap();
        if (!fridgeMap || Object.keys(fridgeMap).length === 0) return [];

        let results = [];
        if (typeof matchAndRankRecipes === 'function') {
            try {
                results = matchAndRankRecipes(fridgeMap, state.recipes, state.catalog) || [];
            } catch (err) {
                console.warn('Thuật toán algorithm.js gặp lỗi, dùng fallback nội bộ:', err);
            }
        }

        if (!results || results.length === 0) {
            results = state.recipes.map(recipe => {
                const reqs = recipe.ingredients_required || [];
                let matchedCount = 0;
                const matchedList = [];

                reqs.forEach(req => {
                    const ingInfo = state.catalog.find(i => i.id === req.ingredient_id);
                    const ingName = ingInfo ? ingInfo.name : req.ingredient_id;
                    if (fridgeMap[req.ingredient_id] || Object.values(fridgeMap).some(item => item.name?.toLowerCase() === ingName?.toLowerCase())) {
                        matchedCount++;
                        matchedList.push(req);
                    }
                });

                const matchRatio = reqs.length > 0 ? Math.round((matchedCount / reqs.length) * 100) : 0;
                return {
                    recipe_id: recipe.id,
                    recipe: recipe,
                    match_ratio: matchRatio,
                    matched: matchedList,
                    missing: [],
                    expiringIngredients: []
                };
            }).filter(s => s.match_ratio > 0).sort((a, b) => b.match_ratio - a.match_ratio);
        }

        return results;
    } catch (err) {
        console.warn('Lỗi tính toán gợi ý:', err);
        return [];
    }
}

/* ---------------------------------------------------------------
 * Khởi động & điều hướng
 * ------------------------------------------------------------- */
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

            const navItems = screenEl.querySelectorAll('.bottom-nav .nav-item');
            if (navItems.length >= 2) {
                navItems[0].classList.toggle('active', screenId === 'dashboard-screen');
                navItems[1].classList.toggle('active', screenId === 'recipes-screen');
            }
        }

        if (screenId === 'dashboard-screen') renderDashboard(state);
        if (screenId === 'recipes-screen') renderRecipes(state);
        if (screenId === 'add-form-screen') resetAddForm();
    };
}

function bindEvents() {
    $('ingredient-list')?.addEventListener('click', e => {
        const card = e.target.closest('[data-id]');
        if (card) openEdit(card.dataset.id, state);
    });
    $('recipe-list')?.addEventListener('click', e => {
        const card = e.target.closest('[data-id]');
        if (card) openRecipe(card.dataset.id, state);
    });
    $('today-banner')?.addEventListener('click', () => {
        if (state.topRecipeId) openRecipe(state.topRecipeId, state);
    });

    const addNameInput = $('add-name');
    if (addNameInput) {
        addNameInput.addEventListener('input', () => onAddNameInput(state));
        setupAutocomplete({
            inputEl: addNameInput,
            listEl: $('add-name-list'),
            arrowEl: $('add-name-arrow'),
            getCatalog: () => state.catalog,
            onSelect: () => onAddNameInput(state)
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
            onSelect: () => onEditNameInput(state)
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

    const addForm = $('add-form');
    if (addForm) addForm.addEventListener('submit', e => onAddSubmit(e, state, () => renderDashboard(state)));

    const editForm = $('edit-form');
    if (editForm) editForm.addEventListener('submit', e => onEditSubmit(e, state, () => renderDashboard(state)));

    const btnDelete = $('btn-delete');
    if (btnDelete) btnDelete.addEventListener('click', () => onDelete(state, () => renderDashboard(state)));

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
}

async function init() {
    try {
        const data = await loadStaticData();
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
    renderDashboard(state);

    window.enableExpiryNotifications = requestExpiryNotificationPermission;
    const settings = getUserSettings();
    syncExpiryReminders({
        fridgeItems: listFridgeItems(),
        settings: settings.reminders
    }).catch(() => {});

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