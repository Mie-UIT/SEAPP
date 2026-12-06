import {
    listFridgeItems,
    getFridgeGroupedByStatus,
    toUserFridgeMap,
    HALF_STEP_UNITS,
    getIngredientSubstitutes,
    deductFridgeIngredients
} from '../services/fridgeService.js';
import { convertToDefaultUnitApprox } from '../services/unitService.js';
import { STORE_PRESETS, getStoreSearchUrl, openMapsUrl } from '../services/locationService.js';
import { createCookingTimer } from '../services/timerService.js';
import { $, esc, expiryText } from './domUtils.js';
import { computeSuggestions, renderDashboard } from './dashboardUI.js';

export function renderRecipes(state) {
    const suggestions = computeSuggestions(state);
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

export function stopActiveCookingTimer(state) {
    if (state.activeTimer) {
        state.activeTimer.stop();
        state.activeTimer = null;
    }
    state.timerLabel = '';
}

function updateTimerControlsUI(state) {
    const box = $('cook-timer-box');
    if (!box || !state.activeTimer) return;
    const st = state.activeTimer.getState();
    const clockEl = $('cook-timer-clock');
    const toggleBtn = $('cook-timer-toggle');
    if (clockEl) clockEl.textContent = st.formattedTime;
    if (toggleBtn) {
        if (st.isFinished) toggleBtn.textContent = 'Chạy lại';
        else if (st.isRunning) toggleBtn.textContent = 'Tạm dừng';
        else if (st.isPaused) toggleBtn.textContent = 'Tiếp tục';
        else toggleBtn.textContent = 'Bắt đầu';
    }
}

function startStepTimer(minutes, label, state) {
    stopActiveCookingTimer(state);
    const safeMin = Math.max(1, Math.round(Number(minutes) || 5));
    state.timerLabel = label || `Bấm giờ ${safeMin} phút`;

    state.activeTimer = createCookingTimer(safeMin * 60, {
        onTick: (_rem, formatted) => {
            const clockEl = $('cook-timer-clock');
            if (clockEl) clockEl.textContent = formatted;
        },
        onStateChange: () => {
            updateTimerControlsUI(state);
        },
        onFinish: () => {
            // Chặn kích hoạt thông báo trên điện thoại theo quy tắc test
            const labelEl = $('cook-timer-label');
            if (labelEl) labelEl.textContent = `Đã hết giờ (${state.timerLabel})!`;
            updateTimerControlsUI(state);
        }
    });

    renderRecipeDetail(state);
    state.activeTimer.start();
}

export function openRecipe(recipeId, state) {
    const recipe = state.recipes.find(r => r.id === recipeId);
    if (!recipe) return;
    stopActiveCookingTimer(state);
    state.currentRecipeId = recipeId;
    state.servings = recipe.base_portion || 2;
    state.cookMode = false;
    state.usageMode = 'recipe';
    state.customUsage = {};
    state.ingredientSwaps = {};
    renderRecipeDetail(state);
    window.showScreen('recipe-detail-screen');
}

function getEffectiveRecipeRows(recipe, fridgeItemsList, state) {
    return (recipe.ingredients_required || []).map(req => {
        const origInfo = state.catalog.find(i => i.id === req.ingredient_id);
        const origName = origInfo ? origInfo.name : req.ingredient_id;
        const swappedId = state.ingredientSwaps[req.ingredient_id] || null;
        const effectiveId = swappedId || req.ingredient_id;
        const info = state.catalog.find(i => i.id === effectiveId) || origInfo;
        const ingName = info ? info.name : effectiveId;
        const unit = info ? info.default_unit : (req.unit || '');

        const matchedItems = fridgeItemsList.filter(item =>
            !item.is_leftover && (
                item.ingredient_id === effectiveId ||
                item.name.toLowerCase() === ingName.toLowerCase()
            )
        );

        let availableAmount = 0;
        let minRemainingDays = null;
        matchedItems.forEach(item => {
            const converted = info
                ? convertToDefaultUnitApprox(info, item.amount, item.unit)
                : (Number(item.amount) || 0);
            availableAmount += converted;
            if (minRemainingDays === null || item.remaining_days < minRemainingDays) {
                minRemainingDays = item.remaining_days;
            }
        });

        const roundedAvail = Math.round(availableAmount * 100) / 100;
        const isEnough = matchedItems.length > 0 && roundedAvail >= req.amount;
        const isPartial = matchedItems.length > 0 && roundedAvail > 0 && roundedAvail < req.amount;
        const substitutes = !isEnough && !swappedId
            ? getIngredientSubstitutes(req.ingredient_id, state.catalog, fridgeItemsList)
            : [];

        const rawPlanned = state.customUsage[effectiveId] !== undefined
            ? state.customUsage[effectiveId]
            : (state.usageMode === 'fridge' ? Math.min(req.amount, roundedAvail) : req.amount);

        const planned = state.usageMode === 'fridge'
            ? Math.min(roundedAvail, Math.max(0, Math.round(rawPlanned * 100) / 100))
            : Math.max(0, Math.round(rawPlanned * 100) / 100);

        return {
            id: effectiveId,
            origId: req.ingredient_id,
            origName,
            isSwapped: Boolean(swappedId),
            name: ingName,
            unit,
            required: req.amount,
            available: roundedAvail,
            planned,
            inFridge: matchedItems.length > 0,
            isEnough,
            isPartial,
            remaining_days: minRemainingDays,
            substitutes
        };
    });
}

export function renderRecipeDetail(state) {
    const box = $('recipe-detail-content');
    const recipe = state.recipes.find(r => r.id === state.currentRecipeId);
    if (!recipe) {
        box.innerHTML = '<p>Không tìm thấy món ăn.</p>';
        return;
    }

    const guide = state.instructions.find(g => g.recipe_id === recipe.id) || null;
    const fridgeItemsList = listFridgeItems();
    const rows = getEffectiveRecipeRows(recipe, fridgeItemsList, state);

    const missingRows = rows.filter(r => !r.isEnough);
    const enoughCount = rows.length - missingRows.length;
    const matchSum = rows.reduce((sum, r) => {
        if (r.isEnough) return sum + 1;
        if (r.required > 0 && r.available > 0) return sum + Math.min(1, r.available / r.required);
        return sum;
    }, 0);
    const matchPct = rows.length > 0 ? Math.round((matchSum / rows.length) * 100) : 0;
    const progressPct = matchPct;
    const canStartCook = matchPct >= 50;

    const ingredientRows = rows.map(r => {
        const icon = r.isEnough
            ? '<span class="ing-status-icon ok">✓</span>'
            : (r.isPartial
                ? '<span class="ing-status-icon partial">!</span>'
                : '<span class="ing-status-icon missing">✕</span>');

        let rightText;
        if (r.isEnough) {
            rightText = `<span class="ing-badge ok">${expiryText(r.remaining_days) || 'Đủ'}</span>`;
        } else if (r.isPartial) {
            const missingAmt = Math.round((r.required - r.available) * 100) / 100;
            rightText = `<span class="ing-badge partial">Thiếu ${missingAmt} ${esc(r.unit)}</span>`;
        } else {
            rightText = '<span class="ing-badge missing">Chưa có</span>';
        }

        let subHtml = '';
        if (r.isSwapped) {
            subHtml = `<div class="sub-hint">Thay cho <strong>${esc(r.origName)}</strong> <button type="button" class="btn-undo-swap" data-act="undo-swap" data-orig="${esc(r.origId)}">Hoàn tác</button></div>`;
        } else if (r.substitutes.length > 0) {
            subHtml = `<div class="sub-hint">Thay thế: ${r.substitutes.map(s => `<button type="button" class="sub-badge sub-swap-btn ${s.inFridge ? 'in-fridge' : ''}" data-act="swap-ing" data-orig="${esc(r.origId)}" data-sub="${esc(s.id)}">${esc(s.name)}${s.inFridge ? ' (có sẵn)' : ''}</button>`).join('')}</div>`;
        }

        return `
        <div>
          <div class="detail-ing-row">
            <div class="detail-ing-left">${icon}<span>${esc(r.name)}</span></div>
            <span class="detail-ing-amount">${r.required} ${esc(r.unit)}</span>
            <span class="detail-ing-expiry">${rightText}</span>
          </div>
          ${subHtml}
        </div>`;
    }).join('');

    const usageRowsHtml = rows.map(r => {
        const isFridgeMode = state.usageMode === 'fridge';
        const emptyInFridge = isFridgeMode && r.available <= 0;
        const minusDisabled = r.planned <= 0 ? 'disabled' : '';
        const plusDisabled = isFridgeMode && r.planned >= r.available ? 'disabled' : '';

        return `
        <div class="usage-row">
          <span>${esc(r.name)} <small style="color:#6b7c70;">(có ${r.available} ${esc(r.unit)})</small></span>
          ${emptyInFridge
            ? '<span style="font-size:12px;color:#b3261e;font-weight:600;">Không có trong tủ</span>'
            : `<div class="qty-stepper">
                <button type="button" class="qty-btn" data-act="qty-minus" data-ing="${esc(r.id)}" data-unit="${esc(r.unit)}" ${minusDisabled}>−</button>
                <span class="qty-val">${r.planned} ${esc(r.unit)}</span>
                <button type="button" class="qty-btn" data-act="qty-plus" data-ing="${esc(r.id)}" data-unit="${esc(r.unit)}" ${plusDisabled}>+</button>
              </div>`
          }
        </div>`;
    }).join('');

    const timerState = state.activeTimer ? state.activeTimer.getState() : null;
    const timerBoxHtml = state.cookMode ? `
        <div id="cook-timer-box" class="timer-box">
          <div id="cook-timer-label" class="timer-label">${state.activeTimer ? esc(state.timerLabel) : 'Đồng hồ bấm giờ nấu ăn'}</div>
          <div id="cook-timer-clock" class="timer-clock">${timerState ? timerState.formattedTime : '05:00'}</div>
          <div class="timer-controls">
            ${state.activeTimer ? `
              <button type="button" id="cook-timer-toggle" class="timer-ctrl-btn primary" data-act="timer-toggle">
                ${timerState.isRunning ? 'Tạm dừng' : (timerState.isPaused ? 'Tiếp tục' : 'Chạy lại')}
              </button>
              <button type="button" class="timer-ctrl-btn" data-act="timer-reset">Đặt lại</button>
            ` : `
              <button type="button" class="timer-ctrl-btn" data-act="step-timer" data-min="2" data-label="Bấm giờ nhanh 2 phút">2 phút</button>
              <button type="button" class="timer-ctrl-btn" data-act="step-timer" data-min="5" data-label="Bấm giờ nhanh 5 phút">5 phút</button>
              <button type="button" class="timer-ctrl-btn" data-act="step-timer" data-min="10" data-label="Bấm giờ nhanh 10 phút">10 phút</button>
              <button type="button" class="timer-ctrl-btn" data-act="step-timer" data-min="15" data-label="Bấm giờ nhanh 15 phút">15 phút</button>
            `}
          </div>
        </div>
    ` : '';

    const steps = guide && guide.steps ? guide.steps.map(s => {
        const timeMatch = String(s.content || '').match(/(\d+)(?:\s*-\s*(\d+))?\s*phút/i);
        const stepMin = timeMatch ? Number(timeMatch[2] || timeMatch[1]) : null;
        const timerBtnHtml = state.cookMode && stepMin
            ? `<button type="button" class="btn-step-timer" data-act="step-timer" data-min="${stepMin}" data-label="Bước ${s.step}: ${esc(s.title)} (${stepMin} phút)">Bấm giờ ${stepMin} phút</button>`
            : '';

        return `
        <div class="step-item">
          <div class="step-num">${s.step}</div>
          <div class="step-content">
            <h4>Bước ${s.step}: ${esc(s.title)}</h4>
            <p>${esc(s.content)}</p>
            ${timerBtnHtml}
          </div>
        </div>`;
    }).join('') : '<p>Chưa có hướng dẫn chi tiết cho món này.</p>';

    box.innerHTML = `
        ${guide && guide.image_url ? `<img src="${esc(guide.image_url)}" alt="${esc(recipe.name)}" loading="lazy" style="width:100%;height:180px;object-fit:cover;border-radius:16px;margin-bottom:16px;">` : ''}

        <div class="recipe-hero-box" style="background: #E8F5E9; padding: 20px; border-radius: 16px; margin-bottom: 16px;">
          <span class="hero-tag" style="font-size: 12px; color: #2E7D32; font-weight: bold;">TỪ TỦ LẠNH ĐẾN BÀN ĂN</span>
          <h1 style="margin: 6px 0; font-size: 22px; color: #1B5E20;">${esc(recipe.name)}</h1>
          <div class="hero-meta" style="color: #4F5F53; font-size: 13px;">${recipe.cook_time_minutes} phút · ${state.servings} người ăn${guide && guide.difficulty ? ' · ' + esc(guide.difficulty) : ''}</div>
        </div>

        <div class="detail-section-header" style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
          <h3 style="margin: 0; font-size: 16px;">Nguyên liệu</h3>
          <span class="ing-summary-pill">Đủ ${enoughCount}/${rows.length} món</span>
        </div>
        <div class="ing-progress-bar">
          <div class="ing-progress-fill" style="width: ${progressPct}%;"></div>
        </div>
        <div class="detail-ing-card">
          <div class="detail-ing-header">
            <span>Tên nguyên liệu</span>
            <span>Cần dùng</span>
            <span>Trong tủ</span>
          </div>
          ${ingredientRows}
        </div>

        ${missingRows.length > 0 ? `
        <div class="missing-box">
          <div class="missing-box-title">Nguyên liệu còn thiếu (${missingRows.length})</div>
          <div class="missing-box-items">${missingRows.map(m => esc(m.name)).join(', ')}</div>
          <button type="button" class="btn-find-ing" data-act="find-store" data-missing="${esc(missingRows.map(m => m.name).join(', '))}">
            Tìm nguyên liệu gần nhất
          </button>
        </div>` : ''}

        <div class="cook-prep-box">
          <div style="font-size: 13px; font-weight: 700; color: #1B5E20; margin-bottom: 8px;">Chọn lượng nguyên liệu sẽ dùng khi nấu</div>
          <div class="cook-mode-tabs">
            <button type="button" class="cook-mode-btn ${state.usageMode === 'recipe' ? 'active' : ''}" data-act="mode-recipe">Theo công thức</button>
            <button type="button" class="cook-mode-btn ${state.usageMode === 'fridge' ? 'active' : ''}" data-act="mode-fridge">Theo tủ lạnh có</button>
          </div>
          ${usageRowsHtml}
        </div>

        ${!state.cookMode ? `
          <button type="button" class="btn-start-cook" data-act="start-cook" ${canStartCook ? '' : 'disabled'}>Bắt đầu nấu</button>
          ${!canStartCook ? `<div class="cook-lock-note">Cần tối thiểu 50% nguyên liệu trong tủ để bắt đầu nấu (hiện tại: ${matchPct}%). Hãy tìm mua thêm hoặc chọn nguyên liệu thay thế.</div>` : ''}
        ` : ''}

        ${timerBoxHtml}

        ${guide && guide.seasonings && guide.seasonings.length > 0 ? `<div class="spice-note" style="margin-bottom: 12px; font-size: 13px; color: #555;"><strong>Gia vị:</strong> ${guide.seasonings.map(esc).join(', ')}</div>` : ''}

        <div class="detail-section-header" style="margin-bottom: 10px;">
          <h3 style="margin: 0; font-size: 16px;">Cách làm</h3>
        </div>
        <div style="background: #fff; border-radius: 12px; padding: 12px; box-shadow: 0 1px 3px rgba(0,0,0,0.05); margin-bottom: 16px;">
          ${steps}
        </div>

        ${guide && guide.tips ? `<div class="spice-note" style="background: #FFF8E1; padding: 10px 14px; border-radius: 8px; margin-bottom: 16px; font-size: 13px;"><strong>Mẹo:</strong> ${esc(guide.tips)}</div>` : ''}

        ${guide && guide.video_url ? `<a href="${esc(guide.video_url)}" target="_blank" rel="noopener noreferrer" style="display:flex;align-items:center;justify-content:center;gap:8px;margin-top:16px;padding:12px;background:#F1F8E9;border:1px solid #C8E6C9;border-radius:12px;color:#1B6B3A;font-weight:600;text-decoration:none;">▶ Xem video hướng dẫn nấu ăn trên YouTube</a>` : ''}

        ${state.cookMode ? `<button type="button" class="btn-complete-cook" data-act="complete-cook">Hoàn thành món ăn</button>` : ''}

        <button class="btn-submit" type="button" data-act="home" style="width: 100%; padding: 12px; background: #1B6B3A; color: #fff; border: none; border-radius: 12px; font-weight: bold; cursor: pointer; margin-top: 12px;">Về tủ lạnh</button>
    `;
}

export function openLocationModal(missingText) {
    const modal = $('location-modal');
    const desc = $('location-missing-desc');
    const gpsStatus = $('location-gps-status');
    const grid = $('location-store-grid');
    if (!modal || !grid) return;

    if (desc) {
        desc.textContent = missingText ? `Cần mua thêm: ${missingText}` : 'Chọn điểm bán gần bạn trên Google Maps:';
    }

    const presets = [
        STORE_PRESETS.BACH_HOA_XANH,
        STORE_PRESETS.MARKET,
        STORE_PRESETS.SUPERMARKET,
        STORE_PRESETS.WINMART
    ];

    grid.innerHTML = presets.map(p => `
        <button type="button" class="store-btn" data-store="${esc(p.id)}">
          <span>${esc(p.name)}</span>
        </button>
    `).join('');

    modal.classList.add('open');
    modal.setAttribute('aria-hidden', 'false');

    // Chặn gọi GPS/vị trí trên điện thoại theo yêu cầu test
    if (gpsStatus) {
        gpsStatus.textContent = 'Đang tạm tắt định vị GPS khi kiểm thử trên điện thoại.';
    }
}

export function closeLocationModal() {
    const modal = $('location-modal');
    if (!modal) return;
    modal.classList.remove('open');
    modal.setAttribute('aria-hidden', 'true');
}

export function handleStoreClick(storeId) {
    const url = getStoreSearchUrl(storeId, null);
    openMapsUrl(url);
}

function getCurrentPlannedUsages(state) {
    const recipe = state.recipes.find(r => r.id === state.currentRecipeId);
    if (!recipe) return [];
    return getEffectiveRecipeRows(recipe, listFridgeItems(), state).map(r => ({
        ingredient_id: r.id,
        name: r.name,
        amount: r.planned,
        available: r.available
    }));
}

function getStepDelta(unit) {
    const u = String(unit || '').trim().toLowerCase();
    if (u === 'g' || u === 'ml') return 50;
    if (u === 'kg' || u === 'l') return 0.5;
    if (HALF_STEP_UNITS.includes(u)) return 0.5;
    return 1;
}

export function onDetailClick(e, state) {
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    const act = btn.dataset.act;

    if (act === 'home') {
        stopActiveCookingTimer(state);
        return window.showScreen('dashboard-screen');
    }
    if (act === 'find-store') return openLocationModal(btn.dataset.missing || '');

    if (act === 'swap-ing') {
        state.ingredientSwaps[btn.dataset.orig] = btn.dataset.sub;
        delete state.customUsage[btn.dataset.orig];
        delete state.customUsage[btn.dataset.sub];
        return renderRecipeDetail(state);
    }
    if (act === 'undo-swap') {
        const prevSub = state.ingredientSwaps[btn.dataset.orig];
        if (prevSub) delete state.customUsage[prevSub];
        delete state.ingredientSwaps[btn.dataset.orig];
        return renderRecipeDetail(state);
    }

    if (act === 'mode-recipe') {
        state.usageMode = 'recipe';
        state.customUsage = {};
        return renderRecipeDetail(state);
    }
    if (act === 'mode-fridge') {
        state.usageMode = 'fridge';
        state.customUsage = {};
        return renderRecipeDetail(state);
    }
    if (act === 'qty-plus' || act === 'qty-minus') {
        const ingId = btn.dataset.ing;
        const delta = getStepDelta(btn.dataset.unit) * (act === 'qty-plus' ? 1 : -1);
        const row = getCurrentPlannedUsages(state).find(u => u.ingredient_id === ingId);
        const current = row ? row.amount : 0;
        let nextVal = Math.max(0, Math.round((current + delta) * 100) / 100);
        if (state.usageMode === 'fridge' && row) {
            nextVal = Math.min(row.available, nextVal);
        }
        state.customUsage[ingId] = nextVal;
        return renderRecipeDetail(state);
    }
    if (act === 'start-cook') {
        const recipe = state.recipes.find(r => r.id === state.currentRecipeId);
        const rows = recipe ? getEffectiveRecipeRows(recipe, listFridgeItems(), state) : [];
        const matchSum = rows.reduce((sum, r) => {
            if (r.isEnough) return sum + 1;
            if (r.required > 0 && r.available > 0) return sum + Math.min(1, r.available / r.required);
            return sum;
        }, 0);
        const matchPct = rows.length > 0 ? Math.round((matchSum / rows.length) * 100) : 0;
        if (matchPct < 50) return;

        state.cookMode = true;
        return renderRecipeDetail(state);
    }
    if (act === 'step-timer') {
        return startStepTimer(Number(btn.dataset.min), btn.dataset.label, state);
    }
    if (act === 'timer-toggle' && state.activeTimer) {
        const st = state.activeTimer.getState();
        if (st.isRunning) state.activeTimer.pause();
        else if (st.isPaused) state.activeTimer.resume();
        else {
            state.activeTimer.reset();
            state.activeTimer.start();
        }
        return updateTimerControlsUI(state);
    }
    if (act === 'timer-reset' && state.activeTimer) {
        state.activeTimer.reset();
        return updateTimerControlsUI(state);
    }
    if (act === 'complete-cook') {
        let updatedCount = 0;
        let removedCount = 0;
        try {
            const usages = getCurrentPlannedUsages(state).filter(u => u.amount > 0);
            const res = deductFridgeIngredients(usages, state.catalog);
            updatedCount = res.updatedCount;
            removedCount = res.removedCount;
        } catch (err) {
            console.error('Lỗi khi trừ nguyên liệu tủ lạnh:', err);
        }

        stopActiveCookingTimer(state);
        state.cookMode = false;
        renderDashboard(state);

        const totalAffected = updatedCount + removedCount;
        const msg = totalAffected > 0
            ? `Đã tự động cập nhật tủ lạnh (trừ ${updatedCount} món, dùng hết ${removedCount} món).`
            : 'Món ăn đã hoàn tất! Chúc bạn có bữa ăn thật ngon miệng.';

        const completeModal = $('cook-complete-modal');
        const completeDesc = $('cook-complete-desc');
        if (completeModal) {
            if (completeDesc) completeDesc.textContent = msg;
            completeModal.classList.add('open');
            completeModal.style.display = 'flex';
            completeModal.setAttribute('aria-hidden', 'false');
        } else {
            alert(`Chúc bạn ăn ngon miệng!\n${msg}`);
            window.showScreen('dashboard-screen');
        }
    }
}