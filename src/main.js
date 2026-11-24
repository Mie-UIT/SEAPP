import { loadStaticData } from './services/storageService.js';
import { $ } from './ui/domUtils.js';
import { renderDashboard } from './ui/dashboardUI.js';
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

function hookNavigation() {
    const baseShowScreen = window.showScreen;
    window.showScreen = function (screenId) {
        baseShowScreen(screenId);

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
    $('ingredient-list').addEventListener('click', e => {
        const card = e.target.closest('[data-id]');
        if (card) openEdit(card.dataset.id, state);
    });
    $('recipe-list').addEventListener('click', e => {
        const card = e.target.closest('[data-id]');
        if (card) openRecipe(card.dataset.id, state);
    });
    $('today-banner').addEventListener('click', () => {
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
    setupInstallBanner();
    renderDashboard(state);
}

init();