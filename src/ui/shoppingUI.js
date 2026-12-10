import { buildWeeklyShoppingList } from '../services/weeklyShoppingService.js';
import {
  getShoppingList,
  togglePurchased
} from '../services/shoppingListService.js';
import { estimateValue } from '../services/priceService.js';
import {
  addFridgeItem,
  toUserFridgeMap
} from '../services/fridgeService.js';
import { ensureMealPlanState, getActiveMealPlanForShopping } from './mealPlanUI.js';
import { openLocationModal } from './recipeUI.js';
import { renderDashboard } from './dashboardUI.js';
import { $, esc } from './domUtils.js';
import {
  convertToDefaultUnitApprox,
  isCountableUnit,
  roundForShoppingAmount
} from '../services/unitService.js';

const DOW_LABELS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const COMPACT_UNITS = new Set(['g', 'kg', 'ml', 'l']);

function pad2(n) {
  return String(n).padStart(2, '0');
}

function addDays(base, days) {
  const d = new Date(base);
  d.setDate(d.getDate() + days);
  return d;
}

function formatRangeLabel(startDate, daysCount = 7) {
  const endDate = addDays(startDate, daysCount - 1);
  return `${pad2(startDate.getDate())}/${pad2(startDate.getMonth() + 1)} – ${pad2(endDate.getDate())}/${pad2(endDate.getMonth() + 1)}/${endDate.getFullYear()}`;
}

function formatQty(amount, unit, roundDown = false) {
  const u = String(unit || '').trim();
  const value = Number(amount || 0);
  const num = isCountableUnit(u)
    ? (roundDown ? Math.floor(value + 1e-9) : roundForShoppingAmount(value, u))
    : Math.round(value * 100) / 100;
  if (!u) return String(num);
  return COMPACT_UNITS.has(u.toLowerCase()) ? `${num}${u}` : `${num} ${u}`;
}

function getPurchaseAmount(row) {
  const missing = Number(row?.missing_amount || 0);
  if (missing <= 0) return 0;
  const unit = String(row?.unit || 'g').trim() || 'g';
  const rounded = roundForShoppingAmount(missing, unit);
  return rounded > 0 ? rounded : 0;
}

function formatVND(amount) {
  return `${Math.round(Number(amount || 0)).toLocaleString('vi-VN')}đ`;
}

function ensureShoppingState(state) {
  const mp = ensureMealPlanState(state);
  if (!state.shopping) {
    state.shopping = {
      selectedDay: mp.selectedDay ?? 0, // number 0..6 hoặc 'all'
      checkedKeys: new Set(),
      statusMessage: ''
    };
  }
  return state.shopping;
}

function computeShoppingRows(state) {
  const mp = ensureMealPlanState(state);
  const shopState = ensureShoppingState(state);
  const activePlan = getActiveMealPlanForShopping(state);
  const fridgeMap = toUserFridgeMap(undefined, state.catalog || []);
  const catalogById = new Map((state.catalog || []).map(c => [c.id, c]));

  const availableDays = new Set((activePlan.days || []).map(d => d.day));
  let selectedDays;
  if (shopState.selectedDay === 'all') {
    selectedDays = [...availableDays].sort((a, b) => a - b);
  } else if (availableDays.has(shopState.selectedDay)) {
    selectedDays = [shopState.selectedDay];
  } else {
    selectedDays = [];
  }

  const weeklyItems = selectedDays.length > 0
    ? buildWeeklyShoppingList({
        plan: activePlan,
        selectedDays,
        fridge: fridgeMap,
        recipes: state.recipes || [],
        includeCovered: true
      })
    : [];

  const rowMap = new Map();
  weeklyItems.forEach(entry => {
    const cat = catalogById.get(entry.ingredient_id);
    const unit = cat ? (cat.default_unit || 'g') : 'g';
    const name = cat ? cat.name : entry.ingredient_id;
    rowMap.set(entry.ingredient_id, {
      key: entry.ingredient_id,
      ingredient_id: entry.ingredient_id,
      name,
      unit,
      needed_amount: entry.needed_amount,
      from_fridge_amount: entry.from_fridge_amount,
      missing_amount: entry.missing_amount,
      shopItemIds: [],
      days: entry.days,
      fridge_expired_before_use: entry.fridge_expired_before_use
    });
  });

  // Gộp thêm các món chưa mua người dùng tự thêm hoặc thêm từ Chi tiết món
  const manualPending = getShoppingList().filter(it => !it.purchased && it.recipe_source !== 'Thực đơn 7 ngày');
  manualPending.forEach(it => {
    const key = it.ingredient_id || `manual:${it.id}`;
    const existing = rowMap.get(key);
    const cat = it.ingredient_id ? catalogById.get(it.ingredient_id) : null;
    const targetUnit = cat ? (cat.default_unit || 'g') : (it.unit || 'g');
    let amountInTargetUnit = Number(it.amount) || 0;

    if (cat && it.unit && it.unit !== targetUnit) {
      try {
        amountInTargetUnit = convertToDefaultUnitApprox(cat, amountInTargetUnit, it.unit);
      } catch (error) {
        if (!(error instanceof TypeError)) throw error;
        console.warn(`Không quy đổi được "${it.name}" từ "${it.unit}" sang "${targetUnit}"; bỏ qua mục thủ công.`, error);
        return;
      }
    }

    amountInTargetUnit = Math.round((amountInTargetUnit + (amountInTargetUnit >= 0 ? 1e-9 : -1e-9)) * 100) / 100;
    if (amountInTargetUnit <= 0) return;

    if (existing) {
      existing.shopItemIds.push(it.id);
      const extra = amountInTargetUnit;
      existing.needed_amount = Math.round((existing.needed_amount + extra) * 100) / 100;
      existing.missing_amount = Math.round((existing.missing_amount + extra) * 100) / 100;
    } else {
      const fridgeAmt = it.ingredient_id && fridgeMap[it.ingredient_id] ? fridgeMap[it.ingredient_id].amount : 0;
      rowMap.set(key, {
        key,
        ingredient_id: it.ingredient_id || null,
        name: cat ? cat.name : it.name,
        unit: targetUnit,
        needed_amount: Math.round((fridgeAmt + amountInTargetUnit) * 100) / 100,
        from_fridge_amount: fridgeAmt,
        missing_amount: amountInTargetUnit,
        shopItemIds: [it.id],
        days: [],
        fridge_expired_before_use: false
      });
    }
  });

const rows = Array.from(rowMap.values()).filter(r => {
    if (r.missing_amount <= 0) return true;
    return getPurchaseAmount(r) > 0;
  });
  // Món thực sự cần mua (> 0 sau làm tròn) lên trên, món đã đủ trong tủ xuống dưới
  rows.sort((a, b) => {
    const aNeed = getPurchaseAmount(a) > 0 ? 0 : 1;
    const bNeed = getPurchaseAmount(b) > 0 ? 0 : 1;
    return aNeed - bNeed;
  });
  rows.sort((a, b) => {
    const aNeed = getPurchaseAmount(a) > 0 ? 0 : 1;
    const bNeed = getPurchaseAmount(b) > 0 ? 0 : 1;
    return aNeed - bNeed;
  });

  return { rows, mp, shopState };
}

const PIN_ICON_SVG = `
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/>
    <circle cx="12" cy="10" r="3"/>
  </svg>
`;

const FRIDGE_ICON_SVG = `
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <path d="M5 10H19M15 7V13M5 6C5 4.94 5.42 3.92 6.17 3.17C6.92 2.42 7.94 2 9 2H15C16.06 2 17.08 2.42 17.83 3.17C18.58 3.92 19 4.94 19 6V20C19 20.53 18.79 21.04 18.41 21.41C18.04 21.79 17.53 22 17 22H7C6.47 22 5.96 21.79 5.59 21.41C5.21 21.04 5 20.53 5 20V6Z"/>
  </svg>
`;

const CHECK_WHITE_SVG = `
  <svg width="12" height="12" viewBox="0 0 16 16" fill="none">
    <path d="M3 8.5L6.5 12L13 4.5" stroke="white" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>
`;

const CHECK_GREEN_SVG = `
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
    <path d="M3 8.5L6.5 12L13 4.5" stroke="#2E7D32" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>
`;

export function renderShoppingList(state) {
  const container = $('shopping-list-content');
  if (!container) return;

  const { rows, mp, shopState } = computeShoppingRows(state);
  const startDate = new Date(`${mp.startIso}T00:00:00`);
  const rangeEl = $('shopping-week-range');
  if (rangeEl) rangeEl.textContent = formatRangeLabel(startDate, 7);

  const missingRows = rows.filter(r => getPurchaseAmount(r) > 0);
  let totalEst = 0;
  let hasPrice = false;
  missingRows.forEach(r => {
    const val = estimateValue(r.ingredient_id, getPurchaseAmount(r), r.unit, state.catalog || []);
    if (val !== null) {
      totalEst += val;
      hasPrice = true;
    }
  });

  const stripHtml = `
    <div class="week-strip" id="shopping-week-strip">
      ${Array.from({ length: 7 }, (_, dayIdx) => {
        const d = addDays(startDate, dayIdx);
        const cls = [
          'day-pill',
          dayIdx === 0 ? 'today' : '',
          shopState.selectedDay === dayIdx ? 'active' : ''
        ].filter(Boolean).join(' ');
        return `
          <button type="button" class="${cls}" data-shop-day="${dayIdx}">
            <span class="dow">${DOW_LABELS[d.getDay()]}</span>
            <span class="dom">${d.getDate()}</span>
          </button>
        `;
      }).join('')}
    </div>
  `;

  const estText = hasPrice ? ` · ước tính ~${formatVND(totalEst)}` : '';
  const scopeLabel = shopState.selectedDay === 'all' ? 'Theo ngày' : 'Xem cả tuần';
  const summaryLineHtml = `
    <div class="shop-summary-line">
      <span>Cần mua ${missingRows.length} món${estText}</span>
      <button type="button" class="shop-scope-toggle" data-act="toggle-scope">${scopeLabel}</button>
    </div>
    <p class="ui-disclaimer-note" style="margin: 4px 0 10px;">Giá sản phẩm mang tính chất tham khảo, có thể sai lệch một chút với nơi bạn sống.</p>
  `;

 const tableRowsHtml = rows.length > 0
    ? rows.map(r => {
        const purchaseAmt = getPurchaseAmount(r);
        const isCovered = purchaseAmt <= 0;
        const isChecked = !isCovered && shopState.checkedKeys.has(r.key);

        // Đồng bộ số hiển thị giữa 3 cột Cần - Đang có - Cần mua để không bị lệch phép trừ do làm tròn 2 chiều
        let displayNeeded = r.needed_amount;
        let displayFridge = r.from_fridge_amount;
        if (isCountableUnit(r.unit)) {
          const neededInt = roundForShoppingAmount(Number(r.needed_amount || 0), r.unit);
          displayNeeded = neededInt;
          displayFridge = isCovered
            ? Math.max(neededInt, Math.round(Number(r.from_fridge_amount || 0)))
            : Math.max(0, neededInt - purchaseAmt);
        }

        const leadingHtml = isCovered
          ? `<span class="shop-covered-icon" aria-label="Đã đủ">${CHECK_GREEN_SVG}</span>`
          : `<button type="button" class="shop-checkbox ${isChecked ? 'checked' : ''}" data-act="toggle-check" data-key="${esc(r.key)}" aria-label="${isChecked ? 'Bỏ chọn' : 'Chọn'} ${esc(r.name)}" aria-pressed="${isChecked ? 'true' : 'false'}">${isChecked ? CHECK_WHITE_SVG : ''}</button>`;
        const expiryNote = !isCovered && r.fridge_expired_before_use
          ? '<small class="shop-expiry-note">Lượng đang có sẽ hết hạn trước ngày nấu; mua gần ngày dùng.</small>'
          : '';

        const buyHtml = isCovered
          ? `<span class="shop-buy-dash">-</span>`
          : `<span class="shop-buy-val">${esc(formatQty(purchaseAmt, r.unit))}</span>`;

        return `
          <div class="shop-table-row">
            <div class="shop-col-ing">
              ${leadingHtml}
              <div class="shop-ing-copy">
                <span class="shop-ing-name ${isChecked ? 'checked' : ''}">${r.ingredient_id ? esc(r.name) : r.name}</span>
                ${expiryNote}
              </div>
            </div>
            <span class="shop-col-num">${esc(formatQty(displayNeeded, r.unit))}</span>
            <span class="shop-col-num">${esc(formatQty(displayFridge, r.unit))}</span>
            <span class="shop-col-buy">${buyHtml}</span>
          </div>
        `;
      }).join('')
    : `<div class="shop-table-empty">Không có nguyên liệu nào cho lựa chọn này.</div>`;

  const checkedCount = Array.from(shopState.checkedKeys).filter(k =>
    missingRows.some(r => r.key === k)
  ).length;

  container.innerHTML = `
    ${stripHtml}
    ${summaryLineHtml}

    <div class="shop-table-card">
      <div class="shop-table-header">
        <span>Nguyên liệu</span>
        <span>Cần</span>
        <span>Đang có</span>
        <span>Cần mua</span>
      </div>
      <div class="shop-table-body">
        ${tableRowsHtml}
      </div>
    </div>

    ${shopState.statusMessage ? `<div class="shop-feedback-note">${esc(shopState.statusMessage)}</div>` : ''}

    <button type="button" class="shop-map-card" data-act="open-map">
      <div class="shop-map-icon">${PIN_ICON_SVG}</div>
      <div class="shop-map-text">
        <strong>Mở bản đồ siêu thị</strong>
        <span>Tìm siêu thị gần bạn có đủ món cần mua</span>
      </div>
      <span class="shop-map-chevron">›</span>
    </button>

    <button type="button" class="btn-add-to-fridge" data-act="commit-purchased">
      ${FRIDGE_ICON_SVG}
      <span>${checkedCount > 0 ? `Đã mua (${checkedCount} món) thì thêm vào tủ` : 'Đã mua thì thêm vào tủ'}</span>
    </button>
  `;
}

export function bindShoppingEvents(state, onFridgeUpdated) {
  const container = $('shopping-list-content');
  if (!container) return;

  container.addEventListener('click', e => {
    const dayBtn = e.target.closest('[data-shop-day]');
    if (dayBtn) {
      const shopState = ensureShoppingState(state);
      const clickedDay = Number(dayBtn.dataset.shopDay);
      shopState.selectedDay = shopState.selectedDay === clickedDay ? 'all' : clickedDay;
      shopState.statusMessage = '';
      renderShoppingList(state);
      return;
    }

    const actBtn = e.target.closest('[data-act]');
    if (!actBtn) return;
    const act = actBtn.dataset.act;
    const shopState = ensureShoppingState(state);

    if (act === 'toggle-scope') {
      const mp = ensureMealPlanState(state);
      shopState.selectedDay = shopState.selectedDay === 'all' ? (mp.selectedDay ?? 0) : 'all';
      shopState.statusMessage = '';
      renderShoppingList(state);
      return;
    }

    if (act === 'toggle-check') {
      const key = actBtn.dataset.key;
      if (!key) return;
      if (shopState.checkedKeys.has(key)) shopState.checkedKeys.delete(key);
      else shopState.checkedKeys.add(key);
      shopState.statusMessage = '';
      renderShoppingList(state);
      return;
    }

    if (act === 'open-map') {
      const { rows } = computeShoppingRows(state);
      const missing = rows.filter(r => getPurchaseAmount(r) > 0);
      const text = missing.length > 0
        ? missing.map(m => `${m.name} (${formatQty(getPurchaseAmount(m), m.unit)})`).join(', ')
        : 'Bạn đã có đủ nguyên liệu trong tủ!';
      openLocationModal(text);
      return;
    }

    if (act === 'commit-purchased') {
      if (actBtn.disabled) return;
      const { rows } = computeShoppingRows(state);
      const selectedRows = rows.filter(r => getPurchaseAmount(r) > 0 && shopState.checkedKeys.has(r.key));

      if (selectedRows.length === 0) {
        shopState.statusMessage = 'Hãy tick chọn các món bạn đã mua ở bảng trên trước nhé.';
        renderShoppingList(state);
        return;
      }

      actBtn.disabled = true;
      actBtn.setAttribute('aria-busy', 'true');
      const labelEl = actBtn.querySelector('span');
      if (labelEl) labelEl.textContent = 'Đang thêm vào tủ...';

      let addedCount = 0;
      let failedCount = 0;
      selectedRows.forEach(row => {
        try {
          const buyAmount = getPurchaseAmount(row);
          if (buyAmount <= 0) return;

          const cleanUnit = String(row.unit || 'g').trim() || 'g';
          if (row.ingredient_id) {
            addFridgeItem({
              ingredient_id: row.ingredient_id,
              name: row.name,
              amount: buyAmount,
              unit: cleanUnit
            }, state.catalog || []);
          } else {
            addFridgeItem({
              name: row.name,
              amount: buyAmount,
              unit: cleanUnit,
              is_leftover: false
            }, state.catalog || []);
          }
          addedCount += 1;

          // Đánh dấu đã mua trong shoppingListService nếu có bản ghi tương ứng (không thêm trùng vào tủ)
          (row.shopItemIds || []).forEach(id => {
            togglePurchased(id, { addToFridge: false });
          });
          shopState.checkedKeys.delete(row.key);
        } catch (err) {
          failedCount += 1;
          console.error(`Không thể thêm "${row.name}" vào tủ lạnh:`, err);
        }
      });

      shopState.statusMessage = failedCount > 0
        ? `Đã thêm ${addedCount} món; ${failedCount} món chưa thể lưu do dữ liệu đơn vị không hợp lệ.`
        : `Đã thêm ${addedCount} nguyên liệu vừa mua vào tủ lạnh!`;
      renderDashboard(state);
      if (typeof onFridgeUpdated === 'function') onFridgeUpdated();
      renderShoppingList(state);
    }
  });
}