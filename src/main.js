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
    getAllowedUnitsForIngredient,
    INTEGER_UNITS,
    HALF_STEP_UNITS
} from './services/fridgeService.js';

// Import thuật toán gợi ý từ thư mục js/ ngang hàng với src/
import { matchAndRankRecipes } from '../../js/algorithm.js';
import { convertToDefaultUnitApprox } from './services/unitService.js';

const matchRecipes = matchAndRankRecipes;
const scaleIngredients = null;

/* ---------------------------------------------------------------
 * 0. Trạng thái & tiện ích
 * ------------------------------------------------------------- */
const state = {
    catalog: [],
    recipes: [],
    instructions: [],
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

function toInputDate(ddmmyyyy) {
    if (!ddmmyyyy) return '';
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
 * 2. Dashboard tủ lạnh & Gợi ý thông minh (Có fallback tự động)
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
        if (typeof matchRecipes === 'function') {
            try {
                results = matchRecipes(fridgeMap, state.recipes, state.catalog) || [];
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

function renderDashboard() {
    const grouped = getFridgeGroupedByStatus();
    const items = listFridgeItems();

    $('stat-red').textContent = grouped.danger.length;
    $('stat-yellow').textContent = grouped.warning.length;
    $('stat-green').textContent = grouped.safe.length;

    const sub = cls => document.querySelector(`.stat-card.${cls} .sub`);
    if (sub('red')) sub('red').textContent = '≤ 2 ngày';
    if (sub('yellow')) sub('yellow').textContent = '3-5 ngày';
    if (sub('green')) sub('green').textContent = '> 5 ngày';

    $('fridge-summary').textContent = `${grouped.total} nguyên liệu · ${grouped.danger.length} sắp hết hạn`;

    const hasItems = grouped.total > 0;
    $('fridge-has-items').style.display = hasItems ? 'block' : 'none';
    
    const emptyState = $('fridge-empty-state');
    if (emptyState) {
        emptyState.style.display = hasItems ? 'none' : 'flex';
    }

    $('ingredient-list').innerHTML = items.map(item => {
        const color = COLORS[item.status] || '#1B6B3A';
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
    const suggestions = computeSuggestions();
    const top = suggestions.length > 0 ? suggestions[0] : null;

    if (!top) {
        banner.style.display = 'none';
        state.topRecipeId = null;
        return;
    }

    const recipeId = top.recipe_id || top.id || (top.recipe && top.recipe.id);
    const recipe = state.recipes.find(r => r.id === recipeId) || top.recipe || top;

    if (!recipe || !recipe.id) {
        banner.style.display = 'none';
        return;
    }

    banner.style.display = 'flex';
    state.topRecipeId = recipe.id;
    $('banner-title').textContent = recipe.name || 'Món ngon mỗi ngày';

    const fridgeMap = toUserFridgeMap();
    const matchedNames = [];
    (recipe.ingredients_required || []).forEach(req => {
        const ingInfo = state.catalog.find(i => i.id === req.ingredient_id);
        const ingName = ingInfo ? ingInfo.name : req.ingredient_id;
        if (fridgeMap[req.ingredient_id] || Object.values(fridgeMap).some(item => item.name?.toLowerCase() === ingName?.toLowerCase())) {
            if (!matchedNames.includes(ingName)) matchedNames.push(ingName);
        }
    });

    if (matchedNames.length > 0) {
        $('banner-desc').textContent = `Dùng ngay nguyên liệu: ${matchedNames.join(', ')}`;
    } else {
        $('banner-desc').textContent = top.match_ratio ? `Phù hợp ${top.match_ratio}% nguyên liệu trong tủ` : 'Gợi ý phù hợp nhất cho bạn';
    }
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
    if (typeof unitSelect._syncDropdown === 'function') unitSelect._syncDropdown();
}

function resetAddForm() {
    $('add-form').reset();
    if ($('add-name')) delete $('add-name').dataset.prevValue;
    if ($('add-name-list')) $('add-name-list').classList.remove('open');
    if ($('add-unit-list')) $('add-unit-list').classList.remove('open');
    if ($('add-expiry-popup')) $('add-expiry-popup').classList.remove('open');
    if ($('add-expiry') && typeof $('add-expiry')._syncDateDisplay === 'function') {
        $('add-expiry')._syncDateDisplay();
    }
    renderUnitOptions($('add-unit'), DEFAULT_ALL_UNITS, 'g');
}

function onAddNameInput() {
    const rawLabel = $('add-name').value.trim();
    const cleanName = rawLabel.split('(')[0].trim();
    const isLeftover = $('add-leftover').checked;

    let ing = state.labelToIngredient.get(rawLabel) || null;
    if (!ing && cleanName) {
        ing = Array.from(state.labelToIngredient.values()).find(
            i => i.name.toLowerCase() === cleanName.toLowerCase()
        ) || null;
    }

    if (ing && ing.category === 'Đồ ăn thừa') $('add-leftover').checked = true;

    if (!cleanName && !isLeftover) {
        renderUnitOptions($('add-unit'), DEFAULT_ALL_UNITS, 'g');
        return;
    }

    const allowed = getAllowedUnitsForIngredient(
        ing ? ing.name : cleanName,
        ing ? ing.category : '',
        { isLeftover: $('add-leftover').checked, catalogItem: ing }
    );
    renderUnitOptions($('add-unit'), allowed, allowed[0]);
}

function onAddSubmit(e) {
    e.preventDefault();
    try {
        const rawLabel = $('add-name').value.trim();
        const cleanName = rawLabel.split('(')[0].trim();
        
        let ing = state.labelToIngredient.get(rawLabel);
        if (!ing) {
            ing = Array.from(state.labelToIngredient.values()).find(
                i => i.name.toLowerCase() === cleanName.toLowerCase()
            );
        }

        const isLeftover = $('add-leftover').checked || (ing && ing.category === 'Đồ ăn thừa');

        const payload = {
            amount: Number($('add-amount').value),
            unit: $('add-unit').value.trim(),
            expiry_date: $('add-expiry').value || undefined,
            is_leftover: Boolean(isLeftover),
            merge_if_exists: !isLeftover
        };

        if (ing) {
            payload.ingredient_id = ing.id;
            payload.name = ing.name;
        } else if (isLeftover || rawLabel) {
            payload.name = cleanName || rawLabel;
            payload.is_leftover = true;
        } else {
            throw new Error('Vui lòng chọn hoặc nhập tên nguyên liệu.');
        }

        addFridgeItem(payload, state.catalog);
        window.showScreen('dashboard-screen');
        renderDashboard();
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
    if (typeof $('edit-expiry')._syncDateDisplay === 'function') {
        $('edit-expiry')._syncDateDisplay();
    }
    window.showScreen('edit-form-screen');
}

function onEditNameInput() {
    const rawName = $('edit-name').value.trim();
    if (!rawName) return;
    const existing = listFridgeItems().find(i => i.item_id === state.editingId);
    let ing = state.labelToIngredient.get(rawName) || null;
    if (!ing) {
        ing = Array.from(state.labelToIngredient.values()).find(
            i => i.name.toLowerCase() === rawName.toLowerCase()
        ) || null;
    }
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
        let ing = state.labelToIngredient.get(rawName) || null;
        if (!ing && rawName) {
            ing = Array.from(state.labelToIngredient.values()).find(
                i => i.name.toLowerCase() === rawName.toLowerCase()
            ) || null;
        }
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
        renderDashboard();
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
    renderDashboard();
}

/* ---------------------------------------------------------------
 * 4. Màn hình gợi ý món
 * ------------------------------------------------------------- */
function renderRecipes() {
    const suggestions = computeSuggestions();
    const urgentCount = getFridgeGroupedByStatus().danger.length;

    const infoText = $('recipes-info-text');
    if (infoText) {
        infoText.textContent = urgentCount > 0
            ? `Ưu tiên ${urgentCount} nguyên liệu sắp hết hạn của bạn`
            : 'Gợi ý từ những nguyên liệu bạn đang có trong tủ';
    }

    const recipeList = $('recipe-list');
    if (!recipeList) return;

    if (!suggestions || suggestions.length === 0) {
        recipeList.innerHTML = `<p style="padding: 16px; color: #666;">Chưa có món phù hợp. Hãy thêm nguyên liệu vào tủ lạnh để nhận gợi ý nhé.</p>`;
        return;
    }

    recipeList.innerHTML = suggestions.map((s, i) => {
        const recipeId = s.recipe_id || s.id || (s.recipe && s.recipe.id);
        const recipe = state.recipes.find(r => r.id === recipeId) || s.recipe || s;
        const matchRatio = s.match_ratio !== undefined ? s.match_ratio : 100;

        const fridgeMap = toUserFridgeMap();
        const matchedNames = [];
        (recipe.ingredients_required || []).forEach(req => {
            const ingInfo = state.catalog.find(i => i.id === req.ingredient_id);
            const ingName = ingInfo ? ingInfo.name : req.ingredient_id;
            if (fridgeMap[req.ingredient_id] || Object.values(fridgeMap).some(item => item.name?.toLowerCase() === ingName?.toLowerCase())) {
                if (!matchedNames.includes(ingName)) matchedNames.push(ingName);
            }
        });

        const descText = matchedNames.length > 0 
            ? `Có sẵn: ${matchedNames.join(', ')}` 
            : `${recipe.recipe_type || 'Món chính'} · Khớp ${matchRatio}%`;

        return `
        <div class="recipe-list-card ${i === 0 ? 'featured' : ''}" data-id="${esc(recipe.id || '')}" style="cursor: pointer;">
          <div>
            <span class="tag" style="font-size: 11px; font-weight: 700; color: #2E7D32; display: block; margin-bottom: 4px;">
              ${i === 0 ? '⭐ GỢI Ý TỐT NHẤT' : 'GỢI Ý ' + String(i + 1).padStart(2, '0')}
            </span>
            <h3>${esc(recipe.name || 'Món ăn')}</h3>
            <p class="desc">${esc(descText)}</p>
            <div class="meta" style="display: flex; align-items: center; gap: 6px; margin-top: 6px;">
              <span>${recipe.cook_time_minutes || 0} phút · ${recipe.base_portion || 2} người ăn</span>
            </div>
          </div>
          <span class="arrow">❯</span>
        </div>
        `;
    }).join('');
}

/* ---------------------------------------------------------------
 * 5. Chi tiết món (Có ảnh món ăn, dấu tick nguyên liệu & video YouTube)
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
    const fridgeItemsList = listFridgeItems();

    const rows = (recipe.ingredients_required || []).map(req => {
        const info = state.catalog.find(i => i.id === req.ingredient_id);
        const ingName = info ? info.name : req.ingredient_id;
        
        const fridgeMatch = fridgeItemsList.find(item => 
            item.item_id === req.ingredient_id || 
            item.name.toLowerCase() === ingName.toLowerCase()
        );

        return {
            name: ingName,
            unit: info ? info.default_unit : (req.unit || ''),
            required: req.amount,
            inFridge: Boolean(fridgeMatch),
            remaining_days: fridgeMatch ? fridgeMatch.remaining_days : null
        };
    });

    const ingredientRows = rows.map(r => {
        const icon = r.inFridge 
            ? '<span style="color: #1B6B3A; font-weight: bold; margin-right: 6px;">✓</span>' 
            : '<span style="color: #888; margin-right: 6px;">•</span>';
        
        const rightText = r.inFridge 
            ? `<span style="color: #1B6B3A; font-size: 12px; font-weight: 600;">${expiryText(r.remaining_days) || 'Có trong tủ'}</span>` 
            : '<span style="color: #888; font-size: 12px;">Chưa có</span>';

        return `
        <div class="detail-ing-row">
          <div class="detail-ing-left">${icon}<span>${esc(r.name)}</span></div>
          <span class="detail-ing-amount">${r.required} ${esc(r.unit)}</span>
          <span class="detail-ing-expiry">${rightText}</span>
        </div>`;
    }).join('');

    const steps = guide && guide.steps ? guide.steps.map(s => `
        <div class="step-item">
          <div class="step-num">${s.step}</div>
          <div class="step-content"><h4>Bước ${s.step}: ${esc(s.title)}</h4><p>${esc(s.content)}</p></div>
        </div>`).join('') : '<p>Chưa có hướng dẫn chi tiết cho món này.</p>';

    box.innerHTML = `
        ${guide && guide.image_url ? `<img src="${esc(guide.image_url)}" alt="${esc(recipe.name)}" loading="lazy" style="width:100%;height:180px;object-fit:cover;border-radius:16px;margin-bottom:16px;">` : ''}

        <div class="recipe-hero-box" style="background: #E8F5E9; padding: 20px; border-radius: 16px; margin-bottom: 16px;">
          <span class="hero-tag" style="font-size: 12px; color: #2E7D32; font-weight: bold;">TỪ TỦ LẠNH ĐẾN BÀN ĂN</span>
          <h1 style="margin: 6px 0; font-size: 22px; color: #1B5E20;">${esc(recipe.name)}</h1>
          <div class="hero-meta" style="color: #4F5F53; font-size: 13px;">${recipe.cook_time_minutes} phút · ${state.servings} người ăn${guide && guide.difficulty ? ' · ' + esc(guide.difficulty) : ''}</div>
        </div>

        <div class="detail-section-header" style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;">
          <h3 style="margin: 0; font-size: 16px;">Nguyên liệu</h3>
        </div>
        <div style="background: #fff; border-radius: 12px; padding: 4px 12px; box-shadow: 0 1px 3px rgba(0,0,0,0.05); margin-bottom: 16px;">
          ${ingredientRows}
        </div>

        ${guide && guide.seasonings && guide.seasonings.length > 0 ? `<div class="spice-note" style="margin-bottom: 12px; font-size: 13px; color: #555;"><strong>Gia vị:</strong> ${guide.seasonings.map(esc).join(', ')}</div>` : ''}

        <div class="detail-section-header" style="margin-bottom: 10px;">
          <h3 style="margin: 0; font-size: 16px;">Cách làm</h3>
        </div>
        <div style="background: #fff; border-radius: 12px; padding: 12px; box-shadow: 0 1px 3px rgba(0,0,0,0.05); margin-bottom: 16px;">
          ${steps}
        </div>

        ${guide && guide.tips ? `<div class="spice-note" style="background: #FFF8E1; padding: 10px 14px; border-radius: 8px; margin-bottom: 16px; font-size: 13px;">💡 <strong>Mẹo:</strong> ${esc(guide.tips)}</div>` : ''}

        ${guide && guide.video_url ? `<a href="${esc(guide.video_url)}" target="_blank" rel="noopener noreferrer" style="display:flex;align-items:center;justify-content:center;gap:8px;margin-top:16px;padding:12px;background:#F1F8E9;border:1px solid #C8E6C9;border-radius:12px;color:#1B6B3A;font-weight:600;text-decoration:none;">▶ Xem video hướng dẫn nấu ăn trên YouTube</a>` : ''}

        <button class="btn-submit" type="button" data-act="home" style="width: 100%; padding: 12px; background: #1B6B3A; color: #fff; border: none; border-radius: 12px; font-weight: bold; cursor: pointer; margin-top: 16px;">Về tủ lạnh</button>
    `;
}

function onDetailClick(e) {
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    if (btn.dataset.act === 'home') return window.showScreen('dashboard-screen');
}

/* ---------------------------------------------------------------
 * 6. Khởi động
 * ------------------------------------------------------------- */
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

        if (screenId === 'dashboard-screen') renderDashboard();
        if (screenId === 'recipes-screen') renderRecipes();
        if (screenId === 'add-form-screen') resetAddForm();
    };
}

function normalizeText(str) {
    return String(str || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd')
        .replace(/Đ/g, 'D')
        .toLowerCase()
        .trim();
}

function rankIngredientsByQuery(query, catalog = []) {
    const q = normalizeText(query);
    const seen = new Set();
    const uniqueCatalog = catalog.filter(ing => {
        if (!ing || !ing.name) return false;
        const key = ing.name.trim().toLowerCase();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
    });

    if (!q) return uniqueCatalog;

    const words = q.split(/\s+/).filter(Boolean);
    const scored = [];

    uniqueCatalog.forEach(ing => {
        const normName = normalizeText(ing.name);
        const nameWords = normName.split(/\s+/);
        let score = -1;

        if (normName === q) score = 0;
        else if (normName.startsWith(q)) score = 1;
        else if (nameWords.some(w => w.startsWith(q))) score = 2;
        else if (normName.includes(q)) score = 3;
        else if (words.length > 1 && words.every(w => normName.includes(w))) score = 4;

        if (score !== -1) {
            scored.push({ ing, score, len: normName.length });
        }
    });

    scored.sort((a, b) => a.score - b.score || a.len - b.len || a.ing.name.localeCompare(b.ing.name, 'vi'));
    return scored.slice(0, 12).map(s => s.ing);
}

function setupAutocomplete({ inputEl, listEl, arrowEl, onSelect }) {
    if (!inputEl || !listEl) return;

    let currentItems = [];
    let activeIndex = -1;

    function closeList() {
        listEl.classList.remove('open');
        listEl.innerHTML = '';
        currentItems = [];
        activeIndex = -1;
    }

    function selectItem(ing) {
        if (!ing) return;
        inputEl.value = ing.name;
        closeList();
        if (typeof onSelect === 'function') onSelect(ing);
    }

    function updateHighlight() {
        const nodes = listEl.querySelectorAll('.autocomplete-item');
        nodes.forEach((node, idx) => {
            node.classList.toggle('active', idx === activeIndex);
        });
        if (activeIndex >= 0 && nodes[activeIndex]) {
            nodes[activeIndex].scrollIntoView({ block: 'nearest' });
        }
    }

    function openList(items) {
        currentItems = items;
        if (items.length === 0) {
            closeList();
            return;
        }
        activeIndex = 0; // Tự động target gợi ý gần nhất đầu tiên
        listEl.innerHTML = items.map((ing, idx) => `
            <div class="autocomplete-item${idx === 0 ? ' active' : ''}" data-idx="${idx}">
              <span>${esc(ing.name)}</span>
              <span class="ac-cat">${esc(ing.category || '')}</span>
            </div>
        `).join('');
        listEl.classList.add('open');
    }

    inputEl.addEventListener('input', () => {
        const val = inputEl.value.trim();
        if (!val) {
            closeList();
            return;
        }
        openList(rankIngredientsByQuery(val, state.catalog));
    });

    inputEl.addEventListener('keydown', e => {
        if (!listEl.classList.contains('open') || currentItems.length === 0) return;
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            activeIndex = (activeIndex + 1) % currentItems.length;
            updateHighlight();
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            activeIndex = (activeIndex - 1 + currentItems.length) % currentItems.length;
            updateHighlight();
        } else if (e.key === 'Enter') {
            e.preventDefault();
            selectItem(currentItems[activeIndex >= 0 ? activeIndex : 0]);
        } else if (e.key === 'Escape') {
            closeList();
        }
    });

    listEl.addEventListener('mousedown', e => {
        const itemNode = e.target.closest('.autocomplete-item');
        if (!itemNode) return;
        e.preventDefault();
        const idx = Number(itemNode.dataset.idx);
        selectItem(currentItems[idx]);
    });

    if (arrowEl) {
        arrowEl.addEventListener('mousedown', e => {
            e.preventDefault();
            if (listEl.classList.contains('open')) {
                closeList();
            } else {
                inputEl.focus();
                openList(rankIngredientsByQuery('', state.catalog));
            }
        });
    }

    inputEl.addEventListener('blur', () => {
        setTimeout(closeList, 120);
    });
}

function syncAmountInputStep(unit, amountInput, name = '') {
    if (!amountInput) return;
    const u = String(unit || '').trim().toLowerCase();
    const isEgg = u === 'quả' && String(name || '').toLowerCase().includes('trứng');

    if (INTEGER_UNITS.includes(u) || isEgg) {
        amountInput.step = '1';
        amountInput.min = '1';
        if (amountInput.value !== '') {
            const val = Number(amountInput.value);
            if (Number.isFinite(val)) amountInput.value = String(Math.max(1, Math.round(val)));
        }
    } else if (HALF_STEP_UNITS.includes(u)) {
        amountInput.step = '0.5';
        amountInput.min = '0.5';
        if (amountInput.value !== '') {
            const val = Number(amountInput.value);
            if (Number.isFinite(val)) amountInput.value = String(Math.max(0.5, Math.round(val * 2) / 2));
        }
    } else {
        amountInput.step = 'any';
        amountInput.min = '0.01';
    }
}

function setupUnitDropdown({ selectEl, displayEl, listEl, arrowEl, amountInputEl, nameInputEl }) {
    if (!selectEl || !displayEl || !listEl) return;

    function closeList() {
        listEl.classList.remove('open');
    }

    function syncDisplay() {
        const selectedOpt = selectEl.options[selectEl.selectedIndex];
        displayEl.textContent = selectedOpt ? selectedOpt.textContent : (selectEl.value || 'Gram (g)');
        syncAmountInputStep(selectEl.value, amountInputEl, nameInputEl ? nameInputEl.value : '');
        renderItems();
    }

    function renderItems() {
        const currentVal = selectEl.value;
        listEl.innerHTML = Array.from(selectEl.options).map(opt => `
            <div class="autocomplete-item${opt.value === currentVal ? ' active' : ''}" data-val="${esc(opt.value)}">
              <span>${esc(opt.textContent)}</span>
            </div>
        `).join('');
    }

    function toggleList(e) {
        if (e) e.preventDefault();
        if (listEl.classList.contains('open')) {
            closeList();
        } else {
            renderItems();
            listEl.classList.add('open');
        }
    }

    selectEl._syncDropdown = syncDisplay;

    displayEl.addEventListener('mousedown', toggleList);
    if (arrowEl) arrowEl.addEventListener('mousedown', toggleList);

    listEl.addEventListener('mousedown', e => {
        const itemNode = e.target.closest('.autocomplete-item');
        if (!itemNode) return;
        e.preventDefault();
        selectEl.value = itemNode.dataset.val;
        syncDisplay();
        closeList();
    });

    document.addEventListener('mousedown', e => {
        if (!displayEl.contains(e.target) && !listEl.contains(e.target) && (!arrowEl || !arrowEl.contains(e.target))) {
            closeList();
        }
    });

    syncDisplay();
}

function setupDatePicker({ inputEl, displayEl, arrowEl, popupEl, allowClear = true, placeholder = 'Chọn ngày (tự tính nếu để trống)' }) {
    if (!inputEl || !displayEl || !popupEl) return;

    let viewYear;
    let viewMonth;

    function formatDisplay(ymd) {
        if (!ymd || !ymd.includes('-')) return placeholder;
        const [y, m, d] = ymd.split('-');
        return `${d}/${m}/${y}`;
    }

    function toYmd(dateObj) {
        const y = dateObj.getFullYear();
        const m = String(dateObj.getMonth() + 1).padStart(2, '0');
        const d = String(dateObj.getDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
    }

    function syncDisplay() {
        const val = inputEl.value;
        displayEl.textContent = val ? formatDisplay(val) : placeholder;
        displayEl.classList.toggle('placeholder', !val);
    }

    function closePopup() {
        popupEl.classList.remove('open');
        displayEl.classList.remove('open');
    }

    function renderCalendar() {
        const todayYmd = toYmd(new Date());
        const selectedYmd = inputEl.value;

        const firstDay = new Date(viewYear, viewMonth, 1);
        const startWeekday = (firstDay.getDay() + 6) % 7; // T2 = 0 .. CN = 6
        const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

        let daysHtml = '';
        for (let i = 0; i < startWeekday; i++) {
            daysHtml += '<span></span>';
        }
        for (let d = 1; d <= daysInMonth; d++) {
            const ymd = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
            const cls = [
                'dp-day',
                ymd === todayYmd ? 'today' : '',
                ymd === selectedYmd ? 'selected' : ''
            ].filter(Boolean).join(' ');
            daysHtml += `<button type="button" class="${cls}" data-ymd="${ymd}">${d}</button>`;
        }

        popupEl.innerHTML = `
            <div class="dp-header">
              <button type="button" class="dp-nav-btn" data-nav="-1">‹</button>
              <span class="dp-title">Tháng ${viewMonth + 1}/${viewYear}</span>
              <button type="button" class="dp-nav-btn" data-nav="1">›</button>
            </div>
            <div class="dp-weekdays">
              <span>T2</span><span>T3</span><span>T4</span><span>T5</span><span>T6</span><span>T7</span><span>CN</span>
            </div>
            <div class="dp-days">${daysHtml}</div>
            <div class="dp-quick-row">
              <button type="button" class="dp-quick-btn" data-add="2">+2 ngày</button>
              <button type="button" class="dp-quick-btn" data-add="5">+5 ngày</button>
              <button type="button" class="dp-quick-btn" data-add="7">+7 ngày</button>
              ${allowClear ? '<button type="button" class="dp-quick-btn clear" data-clear="1">Xóa</button>' : ''}
            </div>
        `;
    }

    function openPopup() {
        const base = inputEl.value ? new Date(inputEl.value + 'T00:00:00') : new Date();
        viewYear = Number.isNaN(base.getTime()) ? new Date().getFullYear() : base.getFullYear();
        viewMonth = Number.isNaN(base.getTime()) ? new Date().getMonth() : base.getMonth();
        renderCalendar();
        popupEl.classList.add('open');
        displayEl.classList.add('open');
    }

    function togglePopup(e) {
        if (e) e.preventDefault();
        if (popupEl.classList.contains('open')) closePopup();
        else openPopup();
    }

    inputEl._syncDateDisplay = syncDisplay;

    displayEl.addEventListener('mousedown', togglePopup);
    if (arrowEl) arrowEl.addEventListener('mousedown', togglePopup);

    popupEl.addEventListener('mousedown', e => {
        e.preventDefault();
        const navBtn = e.target.closest('[data-nav]');
        if (navBtn) {
            const delta = Number(navBtn.dataset.nav);
            const next = new Date(viewYear, viewMonth + delta, 1);
            viewYear = next.getFullYear();
            viewMonth = next.getMonth();
            renderCalendar();
            return;
        }
        const dayBtn = e.target.closest('[data-ymd]');
        if (dayBtn) {
            inputEl.value = dayBtn.dataset.ymd;
            syncDisplay();
            closePopup();
            return;
        }
        const addBtn = e.target.closest('[data-add]');
        if (addBtn) {
            const target = new Date();
            target.setDate(target.getDate() + Number(addBtn.dataset.add));
            inputEl.value = toYmd(target);
            syncDisplay();
            closePopup();
            return;
        }
        if (e.target.closest('[data-clear]')) {
            inputEl.value = '';
            syncDisplay();
            closePopup();
        }
    });

    document.addEventListener('mousedown', e => {
        if (!displayEl.contains(e.target) && !popupEl.contains(e.target) && (!arrowEl || !arrowEl.contains(e.target))) {
            closePopup();
        }
    });

    syncDisplay();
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
    const addNameInput = $('add-name');
    if (addNameInput) {
        addNameInput.addEventListener('input', onAddNameInput);
        setupAutocomplete({
            inputEl: addNameInput,
            listEl: $('add-name-list'),
            arrowEl: $('add-name-arrow'),
            onSelect: onAddNameInput
        });
    }
    const addLeftover = $('add-leftover');
    if (addLeftover) addLeftover.addEventListener('change', onAddNameInput);

    const editNameInput = $('edit-name');
    if (editNameInput) {
        editNameInput.addEventListener('input', onEditNameInput);
        setupAutocomplete({
            inputEl: editNameInput,
            listEl: $('edit-name-list'),
            arrowEl: $('edit-name-arrow'),
            onSelect: onEditNameInput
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
    
    const addForm = $('add-form');
    if (addForm) addForm.addEventListener('submit', onAddSubmit);
    
    const editForm = $('edit-form');
    if (editForm) editForm.addEventListener('submit', onEditSubmit);
    
    const btnDelete = $('btn-delete');
    if (btnDelete) btnDelete.addEventListener('click', onDelete);
    
    const detailContent = $('recipe-detail-content');
    if (detailContent) detailContent.addEventListener('click', onDetailClick);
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
    renderDashboard();
}

init();