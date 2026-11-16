/**
 * main.js - Lớp kết nối Frontend (index.html) <-> Backend (services)
 * Đặt tại: src/main.js
 * Nạp trong index.html bằng: <script type="module" src="./src/main.js"></script>
 */

import { loadStaticData } from './services/storageService.js';
import {
    listFridgeItems,
    getFridgeGroupedByStatus,
    addFridgeItem,
    updateFridgeItem,
    deleteFridgeItem,
    toUserFridgeMap,
    inferDefaultUnit,
    getAllowedUnitsForIngredient
} from './services/fridgeService.js';
import { matchAndRankRecipes } from '../js/algorithm.js';
import { toDefaultUnit } from './services/unitService.js';

const matchRecipes = matchAndRankRecipes;
const scaleIngredients = null;

/* ---------------------------------------------------------------
 * 0. Trạng thái & tiện ích
 * ------------------------------------------------------------- */
const state = {
    catalog: [],            // data.json -> ingredients
    recipes: [],            // data.json -> recipes
    instructions: [],       // cooking_instructions.json
    labelToIngredient: new Map(),
    editingId: null,
    currentRecipeId: null,
    servings: 2,
    topRecipeId: null
};

const COLORS = { danger: '#B3261E', warning: '#7A5200', safe: '#1B6B3A' };

const $ = id => document.getElementById(id);

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
));

function expiryText(days) {
    if (days === null || days === undefined) return '';
    if (days < 0) return `Quá hạn ${-days} ngày`;
    if (days === 0) return 'Hết hạn hôm nay';
    return `Còn ${days} ngày`;
}

// '13-11-2026' -> '2026-11-13' (cho <input type="date">)
function toInputDate(ddmmyyyy) {
    const [d, m, y] = String(ddmmyyyy).split('-');
    return `${y}-${m}-${d}`;
}

const REQUIRED_IDS = [
    'stat-red', 'stat-yellow', 'stat-green', 'fridge-summary',
    'fridge-has-items', 'fridge-empty-state', 'ingredient-list',
    'today-banner', 'banner-title', 'banner-desc',
    'add-form', 'add-name', 'ingredient-options', 'add-amount', 'add-unit', 'add-expiry', 'add-leftover',
    'edit-form', 'edit-name', 'edit-amount', 'edit-unit', 'edit-expiry', 'btn-delete',
    'recipe-list', 'recipes-info-text', 'recipe-detail-content'
];

/* ---------------------------------------------------------------
 * 1. Nạp dữ liệu
 * ------------------------------------------------------------- */
async function loadInstructions() {
    try {
        const mod = await import('./services/recipeInstructionService.js');
        return mod.getAllCookingInstructions();
    } catch (err) {
        console.warn('Không import được recipeInstructionService, chuyển sang fetch JSON:', err);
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
 * 2. Dashboard tủ lạnh
 * ------------------------------------------------------------- */
function buildNormalizedFridgeMap() {
    const items = listFridgeItems();
    const fridgeMap = {};

    items.forEach(item => {
        if (item.is_leftover) return;
        const ingId = item.ingredient_id;
        if (!ingId) return;

        const catalogItem = state.catalog.find(c => c.id === ingId);
        let amount = Number(item.amount) || 0;
        if (catalogItem && item.unit && item.unit !== catalogItem.default_unit) {
            try {
                amount = toDefaultUnit(catalogItem, amount, item.unit);
            } catch {
                // Nếu chưa có hệ số quy đổi (vd quả -> g), giữ nguyên số lượng để vẫn tính khớp nguyên liệu
            }
        }

        if (!fridgeMap[ingId]) {
            fridgeMap[ingId] = { amount, remaining_days: item.remaining_days };
        } else {
            fridgeMap[ingId].amount = Math.round((fridgeMap[ingId].amount + amount) * 100) / 100;
            fridgeMap[ingId].remaining_days = Math.min(fridgeMap[ingId].remaining_days, item.remaining_days);
        }
    });

    return fridgeMap;
}

function computeSuggestions() {
    if (!matchRecipes) return [];
    const fridgeMap = buildNormalizedFridgeMap();
    if (Object.keys(fridgeMap).length === 0) return [];
    return matchRecipes(fridgeMap, state.recipes, state.catalog);
}

function renderDashboard() {
    const grouped = getFridgeGroupedByStatus();
    const items = listFridgeItems();

    $('stat-red').textContent = grouped.danger.length;
    $('stat-yellow').textContent = grouped.warning.length;
    $('stat-green').textContent = grouped.safe.length;

    // Nhãn phụ phải khớp ngưỡng trong dateUtils.js (<=2 / 3-5 / >5)
    const sub = cls => document.querySelector(`.stat-card.${cls} .sub`);
    if (sub('red')) sub('red').textContent = '≤ 2 ngày';
    if (sub('yellow')) sub('yellow').textContent = '3-5 ngày';
    if (sub('green')) sub('green').textContent = '> 5 ngày';

    $('fridge-summary').textContent = `${grouped.total} nguyên liệu · ${grouped.danger.length} sắp hết hạn`;

    const hasItems = grouped.total > 0;
    $('fridge-has-items').style.display = hasItems ? 'block' : 'none';
    $('fridge-empty-state').style.display = hasItems ? 'none' : 'flex';

    $('ingredient-list').innerHTML = items.map(item => {
    const color = COLORS[item.status]; // Lấy đúng màu Đỏ (#B3261E), Vàng (#7A5200), Xanh (#1B6B3A)
    return `
        <div class="ingredient-card" data-id="${esc(item.item_id)}" style="cursor: pointer;">
          <div class="ingredient-info">
            <div class="indicator" style="background-color: ${color};"></div>
            <div>
              <h4>${esc(item.name)}</h4>
              <p>${esc(item.amount)} ${esc(item.unit)}${item.is_leftover ? ' · Đồ ăn thừa' : ''}</p>
            </div>
          </div>
          <span class="badge-expiry" style="color: ${color}; background-color: ${color}15; border: 1px solid ${color}40;">
            ${expiryText(item.remaining_days)}
          </span>
        </div>
    `;
    }).join('');

    renderBanner();
}

function renderBanner() {
    const banner = $('today-banner');
    const top = computeSuggestions().find(s => s.match_ratio > 0);
    if (!top) {
        banner.style.display = 'none';
        state.topRecipeId = null;
        return;
    }
    banner.style.display = '';
    state.topRecipeId = top.recipe_id;
    $('banner-title').textContent = top.recipe_name;
    const statusParts = [`Khớp ${top.match_ratio}%`];
    if (top.urgency_score >= 80) {
        statusParts.push('Ưu tiên dùng đồ sắp hết hạn');
    } else if (top.missing_count === 0) {
        statusParts.push('Đủ nguyên liệu');
    } else {
        statusParts.push(`Thiếu ${top.missing_count} nguyên liệu`);
    }
    $('banner-desc').textContent = statusParts.join(' · ');
}

/* ---------------------------------------------------------------
 * 3. Form thêm / sửa / xóa
 * ------------------------------------------------------------- */
const UNIT_LABELS = {
    g: 'Gram (g)',
    kg: 'Kilogram (kg)',
    ml: 'Ml',
    l: 'Lít (l)',
    quả: 'Quả',
    gói: 'Gói',
    hũ: 'Hũ',
    nhánh: 'Nhánh',
    củ: 'Củ',
    trái: 'Trái',
    miếng: 'Miếng',
    bó: 'Bó',
    phần: 'Phần',
    tép: 'Tép',
    cây: 'Cây',
    hộp: 'Hộp',
    lon: 'Lon',
    ổ: 'Ổ',
    chiếc: 'Chiếc',
    cái: 'Cái',
    viên: 'Viên',
    bông: 'Bông',
    khúc: 'Khúc'
};

const DEFAULT_ALL_UNITS = ['g', 'kg', 'ml', 'l', 'quả', 'gói', 'hũ', 'nhánh', 'củ', 'trái', 'miếng', 'bó', 'phần'];

function renderUnitOptions(unitSelect, units, selectedUnit) {
    if (!unitSelect) return;
    const safeUnits = Array.isArray(units) && units.length > 0 ? units : DEFAULT_ALL_UNITS;
    unitSelect.innerHTML = '';
    safeUnits.forEach(u => {
        const opt = document.createElement('option');
        opt.value = u;
        opt.textContent = UNIT_LABELS[u] || (u.charAt(0).toUpperCase() + u.slice(1));
        unitSelect.appendChild(opt);
    });
    unitSelect.value = selectedUnit && safeUnits.includes(selectedUnit) ? selectedUnit : safeUnits[0];
}

function renderAddUnitOptions(units, selectedUnit) {
    renderUnitOptions($('add-unit'), units, selectedUnit);
}

function resetAddForm() {
    $('add-form').reset();
    delete $('add-name').dataset.prevValue;
    renderAddUnitOptions(DEFAULT_ALL_UNITS, 'g');
}

function onAddNameInput() {
    const rawName = $('add-name').value.trim();
    const isLeftover = $('add-leftover').checked;
    const ing = state.labelToIngredient.get(rawName) || null;

    if (ing && ing.category === 'Đồ ăn thừa') {
        $('add-leftover').checked = true;
    }

    if (!rawName && !isLeftover) {
        renderAddUnitOptions(DEFAULT_ALL_UNITS, 'g');
        return;
    }

    const allowed = getAllowedUnitsForIngredient(
        ing ? ing.name : rawName,
        ing ? ing.category : '',
        { isLeftover: $('add-leftover').checked, catalogItem: ing }
    );
    renderAddUnitOptions(allowed, allowed[0]);
}

function onAddSubmit(e) {
    e.preventDefault();
    try {
        const label = $('add-name').value.trim();
        const ing = state.labelToIngredient.get(label);
        const isLeftover = $('add-leftover').checked || (ing && ing.category === 'Đồ ăn thừa');

        const selectedUnit = $('add-unit').value;
        const payload = {
            amount: Number($('add-amount').value),
            unit: selectedUnit || undefined,
            expiry_date: $('add-expiry').value || undefined, // bỏ trống -> tự tính từ safe_days
            is_leftover: Boolean(isLeftover),
            merge_if_exists: !isLeftover
        };

        if (ing) {
            payload.ingredient_id = ing.id;
        } else if (isLeftover) {
            payload.name = label;                              // đồ ăn thừa nhập tên tự do
            payload.unit = selectedUnit || 'phần';
        } else {
            throw new Error('Vui lòng chọn nguyên liệu trong danh sách gợi ý (hoặc tick "Đồ ăn thừa" nếu nhập món tự do).');
        }

        addFridgeItem(payload, state.catalog);
        window.showScreen('dashboard-screen');
    } catch (err) {
        alert(err.message);
    }
}

function openEdit(itemId) {
    const item = listFridgeItems().find(i => i.item_id === itemId);
    if (!item) return;
    state.editingId = itemId;
    const editNameEl = $('edit-name');
    editNameEl.value = item.name;
    delete editNameEl.dataset.prevValue;
    $('edit-amount').value = item.amount;

    const ing = state.catalog.find(c => c.id === item.ingredient_id) || null;
    const allowed = getAllowedUnitsForIngredient(item.name, item.category, {
        isLeftover: item.is_leftover,
        catalogItem: ing
    });
    const unitList = item.unit && !allowed.includes(item.unit) ? [item.unit, ...allowed] : allowed;
    renderUnitOptions($('edit-unit'), unitList, item.unit);

    $('edit-expiry').value = toInputDate(item.expiry_date);
    window.showScreen('edit-form-screen');
}

function onEditNameInput() {
    const rawName = $('edit-name').value.trim();
    if (!rawName) return;
    const existing = listFridgeItems().find(i => i.item_id === state.editingId);
    const ing = state.labelToIngredient.get(rawName) || null;
    const allowed = getAllowedUnitsForIngredient(
        ing ? ing.name : rawName,
        ing ? ing.category : (existing?.category || ''),
        { isLeftover: Boolean(existing?.is_leftover && !ing), catalogItem: ing }
    );
    renderUnitOptions($('edit-unit'), allowed, allowed[0]);
}

function onEditSubmit(e) {
    e.preventDefault();
    try {
        const existing = listFridgeItems().find(i => i.item_id === state.editingId);
        const rawName = $('edit-name').value.trim();
        const ing = state.labelToIngredient.get(rawName) || null;
        const selectedUnit = $('edit-unit').value;

        const updates = {
            amount: Number($('edit-amount').value),
            unit: selectedUnit || undefined,
            expiry_date: $('edit-expiry').value
        };

        if (ing) {
            updates.ingredient_id = ing.id;
            if (ing.category === 'Đồ ăn thừa') updates.is_leftover = true;
            else if (existing?.is_leftover) updates.is_leftover = false;
        } else if (rawName) {
            updates.name = rawName;
        }

        updateFridgeItem(state.editingId, updates, state.catalog);
        window.showScreen('dashboard-screen');
    } catch (err) {
        alert(err.message);
    }
}

function onDelete() {
    if (!state.editingId) return;
    if (!confirm('Xóa nguyên liệu này khỏi tủ lạnh?')) return;
    deleteFridgeItem(state.editingId);
    state.editingId = null;
    window.showScreen('dashboard-screen');
}

/* ---------------------------------------------------------------
 * 4. Màn hình gợi ý món
 * ------------------------------------------------------------- */
function renderRecipes() {
    // Chưa có thuật toán gợi ý: tạm hiển thị toàn bộ món ăn để xem hướng dẫn nấu
    if (!matchRecipes) {
        $('recipes-info-text').textContent = 'Tất cả món ăn (gợi ý theo tủ lạnh sẽ được bổ sung sau)';
        $('recipe-list').innerHTML = state.recipes.map(r => `
        <div class="recipe-list-card" data-id="${esc(r.id)}" style="cursor: pointer;">
          <div>
            <h3>${esc(r.name)}</h3>
            <p class="desc">${esc(r.recipe_type)}</p>
            <div class="meta" style="display: flex; align-items: center; gap: 6px;">
              <svg width="10" height="10" viewBox="0 0 13 13" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M11.8333 6.41667C11.8333 9.40821 9.40821 11.8333 6.41667 11.8333C3.42512 11.8333 1 9.40821 1 6.41667C1 3.42512 3.42512 1 6.41667 1C9.40821 1 11.8333 3.42512 11.8333 6.41667Z" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" stroke="#4F5F53"/>
                <path d="M8.04175 8.58335L6.73416 7.27577C6.53099 7.07265 6.41681 6.79715 6.41675 6.50985V3.16669" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" stroke="#4F5F53"/>
              </svg>
              <span>${r.cook_time_minutes} phút · ${r.base_portion} người ăn</span>
            </div>
          </div>
          <span class="arrow">❯</span>
        </div>
        `).join('');
        return;
    }

    const suggestions = computeSuggestions();
    const urgentCount = getFridgeGroupedByStatus().danger.length;
    $('recipes-info-text').textContent = urgentCount > 0
        ? `Ưu tiên ${urgentCount} nguyên liệu sắp hết hạn của bạn`
        : 'Gợi ý từ những nguyên liệu bạn đang có';

    if (suggestions.length === 0) {
        $('recipe-list').innerHTML =
            '<p style="padding: 16px; color: #666;">Chưa có món phù hợp. Hãy thêm nguyên liệu vào tủ lạnh nhé.</p>';
        return;
    }

    $('recipe-list').innerHTML = suggestions.map(s => {
        const recipe = state.recipes.find(item => item.id === s.recipe_id) || s;
        const cookTime = recipe.cook_time_minutes || s.cook_time_minutes || 15;
        const portion = recipe.base_portion || 2;
        const matchLabel = s.match_ratio > 0
            ? (s.missing_count === 0
                ? `<span style="color:#1B6B3A;font-weight:600;">Khớp ${s.match_ratio}% · Đủ nguyên liệu</span>`
                : `<span style="color:#7A5200;font-weight:600;">Khớp ${s.match_ratio}% · Thiếu ${s.missing_count} món</span>`)
            : `<span>${esc(recipe.recipe_type || s.recipe_type || '')}</span>`;
        return `
        <div class="recipe-list-card" data-id="${esc(recipe.id || s.recipe_id)}" style="cursor: pointer;">
          <div>
            <h3>${esc(recipe.name || s.recipe_name)}</h3>
            <p class="desc">${matchLabel}</p>
            <div class="meta" style="display: flex; align-items: center; gap: 6px;">
              <svg width="10" height="10" viewBox="0 0 13 13" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M11.8333 6.41667C11.8333 9.40821 9.40821 11.8333 6.41667 11.8333C3.42512 11.8333 1 9.40821 1 6.41667C1 3.42512 3.42512 1 6.41667 1C9.40821 1 11.8333 3.42512 11.8333 6.41667Z" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" stroke="#4F5F53"/>
                <path d="M8.04175 8.58335L6.73416 7.27577C6.53099 7.07265 6.41681 6.79715 6.41675 6.50985V3.16669" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" stroke="#4F5F53"/>
              </svg>
              <span>${cookTime} phút · ${portion} người ăn</span>
            </div>
          </div>
          <span class="arrow">❯</span>
        </div>
        `;
    }).join('');
}

/* ---------------------------------------------------------------
 * 5. Chi tiết món + định lượng theo số người
 * ------------------------------------------------------------- */
function openRecipe(recipeId) {
    const recipe = state.recipes.find(r => r.id === recipeId);
    if (!recipe) return;
    state.currentRecipeId = recipeId;
    state.servings = recipe.base_portion || 2;
    renderRecipeDetail();
    window.showScreen('recipe-detail-screen');
}

function renderRecipeDetail() {
    const box = $('recipe-detail-content');
    const recipe = state.recipes.find(r => r.id === state.currentRecipeId);
    if (!recipe) {
        box.innerHTML = '<p>Không tìm thấy món ăn.</p>';
        return;
    }

    const guide = state.instructions.find(g => g.recipe_id === recipe.id) || null;
    const rows = scaleIngredients
        ? scaleIngredients(recipe, state.servings, toUserFridgeMap(), state.catalog)
        : (recipe.ingredients_required || []).map(req => {          // chưa có định lượng: hiện lượng gốc của món
            const info = state.catalog.find(i => i.id === req.ingredient_id);
            return {
                name: info ? info.name : req.ingredient_id,
                unit: info ? info.default_unit : '',
                required: req.amount,
                status: 'static'
            };
        });
    const toBuy = rows.filter(r => r.status === 'none' || r.status === 'short');
    const expiringCount = rows.filter(r => r.status !== 'none' && r.remaining_days <= 2).length;

    const btnStyle = 'width:36px;height:36px;border-radius:50%;border:1px solid #1B6B3A;background:#fff;color:#1B6B3A;font-size:18px;cursor:pointer;';

    const ingredientRows = rows.map(r => {
        const icon = r.status === 'static'
            ? '<span>•</span>'
            : (r.status === 'ok'
                ? '<span style="color: #1B6B3A;">✓</span>'
                : '<span style="color: #B3261E;">✕</span>');
        const right = r.status === 'static'
            ? ''
            : (r.status === 'ok'
                ? expiryText(r.remaining_days)
                : (r.status === 'short' ? `Thiếu ${r.missing} ${esc(r.unit)}` : 'Cần mua'));
        return `
        <div class="detail-ing-row">
          <div class="detail-ing-left">${icon}<span>${esc(r.name)}</span></div>
          <span class="detail-ing-amount">${r.required} ${esc(r.unit)}</span>
          <span class="detail-ing-expiry">${right}</span>
        </div>`;
    }).join('');

    const steps = guide ? guide.steps.map(s => `
        <div class="step-item">
          <div class="step-num">${s.step}</div>
          <div class="step-content"><h4>${esc(s.title)}</h4><p>${esc(s.content)}</p></div>
        </div>`).join('') : '<p>Chưa có hướng dẫn chi tiết cho món này.</p>';

    box.innerHTML = `
        ${guide && guide.image_url ? `<img src="${esc(guide.image_url)}" alt="" loading="lazy" style="width:100%;height:160px;object-fit:cover;border-radius:16px;margin-bottom:12px;">` : ''}

        <div class="recipe-hero-box">
          <span class="hero-tag">TỪ TỦ LẠNH ĐẾN BÀN ĂN</span>
          <h1>${esc(recipe.name)}</h1>
          <div class="hero-meta">${recipe.cook_time_minutes} phút · ${state.servings} người ăn${guide ? ' · ' + esc(guide.difficulty) : ''}</div>
        </div>

        ${expiringCount > 0 ? `<div class="expiry-pill-box"><span>✓</span><span>Dùng ${expiringCount} nguyên liệu sắp hết hạn</span></div>` : ''}

        ${scaleIngredients ? `
        <div style="display:flex;align-items:center;justify-content:space-between;margin:12px 0;">
          <strong>Số suất ăn</strong>
          <div style="display:flex;align-items:center;gap:14px;">
            <button type="button" data-act="minus" style="${btnStyle}">−</button>
            <span>${state.servings} người</span>
            <button type="button" data-act="plus" style="${btnStyle}">+</button>
          </div>
        </div>` : ''}

        <div class="detail-section-header"><h3>Nguyên liệu</h3><span>Đối chiếu với tủ lạnh</span></div>
        ${ingredientRows}
        ${toBuy.length > 0 ? `<div class="spice-note">Cần mua thêm: ${toBuy.map(r => `${r.missing} ${esc(r.unit)} ${esc(r.name)}`).join(', ')}</div>` : ''}
        ${guide ? `<div class="spice-note">Gia vị: ${guide.seasonings.map(esc).join(', ')}</div>` : ''}

        <div class="detail-section-header"><h3>Cách làm</h3></div>
        ${steps}

        ${guide && guide.tips ? `<div class="spice-note">💡 ${esc(guide.tips)}</div>` : ''}
        ${guide && guide.video_url ? `<a href="${esc(guide.video_url)}" target="_blank" rel="noopener noreferrer" style="display:block;margin-top:16px;color:#1B6B3A;font-weight:600;">▶ Xem video hướng dẫn</a>` : ''}

        <button class="btn-submit" type="button" data-act="home" style="margin-top: 24px;">Về tủ lạnh</button>
    `;
}

function onDetailClick(e) {
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    const act = btn.dataset.act;
    if (act === 'plus') state.servings = Math.min(20, state.servings + 1);
    if (act === 'minus') state.servings = Math.max(1, state.servings - 1);
    if (act === 'home') return window.showScreen('dashboard-screen');
    renderRecipeDetail();
}

/* ---------------------------------------------------------------
 * 6. Gắn sự kiện & khởi động
 * ------------------------------------------------------------- */
function hookNavigation() {
    // Bọc showScreen (định nghĩa ở script thường trong index.html) để mỗi lần chuyển màn hình thì vẽ lại dữ liệu
    const baseShowScreen = window.showScreen;
    window.showScreen = function (screenId) {
        baseShowScreen(screenId);
        if (screenId === 'dashboard-screen') renderDashboard();
        if (screenId === 'recipes-screen') renderRecipes();
        if (screenId === 'add-form-screen') resetAddForm();
    };
}

function attachDatalistArrowBehavior(inputEl) {
    if (!inputEl) return;
    inputEl.addEventListener('mousedown', e => {
        // Khi đã có chữ và bấm vào vùng dấu mũi tên bên phải (36px cuối) -> tạm xóa rỗng để mở full danh sách
        if (inputEl.value && e.offsetX >= inputEl.clientWidth - 36) {
            inputEl.dataset.prevValue = inputEl.value;
            inputEl.value = '';
        }
    });
    inputEl.addEventListener('blur', () => {
        if (!inputEl.value && inputEl.dataset.prevValue) {
            inputEl.value = inputEl.dataset.prevValue;
        }
        delete inputEl.dataset.prevValue;
    });
}

function bindEvents() {
    $('ingredient-list').addEventListener('click', e => {
        const card = e.target.closest('[data-id]');
        if (card) openEdit(card.dataset.id);
    });
    $('recipe-list').addEventListener('click', e => {
        const card = e.target.closest('[data-id]');
        if (card) openRecipe(card.dataset.id);
    });
    $('today-banner').addEventListener('click', () => {
        if (state.topRecipeId) openRecipe(state.topRecipeId);
    });
    const addNameEl = $('add-name');
    attachDatalistArrowBehavior(addNameEl);
    addNameEl.addEventListener('input', onAddNameInput);
    $('add-leftover').addEventListener('change', onAddNameInput);
    $('add-form').addEventListener('submit', onAddSubmit);

    const editNameEl = $('edit-name');
    attachDatalistArrowBehavior(editNameEl);
    editNameEl.addEventListener('input', onEditNameInput);
    $('edit-form').addEventListener('submit', onEditSubmit);
    $('btn-delete').addEventListener('click', onDelete);
    $('recipe-detail-content').addEventListener('click', onDetailClick);
}

async function init() {
    const missingIds = REQUIRED_IDS.filter(id => !$(id));
    if (missingIds.length > 0) {
        console.error('index.html đang thiếu các id sau:', missingIds.join(', '));
        alert('Giao diện thiếu một số id, xem Console (F12) để biết chi tiết.');
        return;
    }

    try {
        const data = await loadStaticData();
        state.catalog = data.ingredients || [];
        state.recipes = data.recipes || [];
    } catch (err) {
        console.error(err);
        alert('Không tải được data.json. Hãy chạy app bằng server (npx serve) thay vì mở file trực tiếp.');
        return;
    }

    state.instructions = await loadInstructions();

    buildIngredientDatalist();
    hookNavigation();
    bindEvents();
    renderDashboard();
}

init();