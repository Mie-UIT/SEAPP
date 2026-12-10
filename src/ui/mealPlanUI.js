import {
  generateWeeklyPlan,
  getRecipeRole,
  getRecipeSlots,
  mealKey
} from '../services/mealPlanService.js';
import { calculateDailyTarget } from '../services/nutritionService.js';
import { getUserSettings } from '../services/userSettingsService.js';
import { toUserFridgeMap } from '../services/fridgeService.js';
import { buildWeeklyShoppingList } from '../services/weeklyShoppingService.js';
import { replaceWeeklyItems } from '../services/shoppingListService.js';
import { $, esc } from './domUtils.js';
import { openRecipe } from './recipeUI.js';

const MEAL_PLAN_STORAGE_KEY = 'smartbep_meal_plan_v1';

const SLOT_LABELS = {
  sang: 'Sáng',
  trua: 'Trưa',
  toi: 'Tối'
};

const DOW_LABELS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

function pad2(n) {
  return String(n).padStart(2, '0');
}

function toIsoYmd(date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function addDays(base, days) {
  const d = new Date(base);
  d.setDate(d.getDate() + days);
  return d;
}

function formatShortDm(date) {
  return `${pad2(date.getDate())}/${pad2(date.getMonth() + 1)}`;
}

function formatRangeLabel(startDate, daysCount = 7) {
  const endDate = addDays(startDate, daysCount - 1);
  return `${formatShortDm(startDate)} – ${formatShortDm(endDate)}/${endDate.getFullYear()}`;
}

function getSafeDailyTarget() {
  try {
    const settings = getUserSettings();
    return calculateDailyTarget(settings.profile);
  } catch {
    return null;
  }
}

function readStoredMealPlan() {
  try {
    const raw = localStorage.getItem(MEAL_PLAN_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function saveMealPlanState(mealPlan) {
  try {
    localStorage.setItem(MEAL_PLAN_STORAGE_KEY, JSON.stringify({
      startIso: mealPlan.startIso,
      seed: mealPlan.seed,
      selectedDay: mealPlan.selectedDay,
      plan: mealPlan.plan
    }));
  } catch (err) {
    console.warn('Không lưu được thực đơn tuần:', err);
  }
}

function buildPlanFromServices(state, { seed = 1, locked = {}, mealServings = {}, previousPlan = null, avoidByMeal = {}, expandBreakfastPool = false } = {}) {
  const settings = getUserSettings();
  const fridgeMap = toUserFridgeMap(undefined, state.catalog || []);
  const dailyTarget = getSafeDailyTarget();
  const slotDefaults = settings.meal_servings || {};
  const mergedMealServings = {};
  for (let d = 0; d < 7; d++) {
    ['sang', 'trua', 'toi'].forEach(slot => {
      mergedMealServings[`${d}:${slot}`] = slotDefaults[slot] || Number(settings.default_servings) || 2;
    });
  }
  Object.assign(mergedMealServings, mealServings);

  const sourceRecipes = (state.recipes || []).map(r => {
    if (!expandBreakfastPool) return r;
    const slots = getRecipeSlots(r);
    const isQuick = Number(r.cook_time_minutes) <= 20 || r.is_quick_cook === true;
    if (!slots.includes('sang') && isQuick) {
      return { ...r, meal_type: [...slots, 'sang'] };
    }
    return r;
  });

  const plan = generateWeeklyPlan({
    recipes: sourceRecipes,
    fridge: fridgeMap,
    servings: Number(settings.default_servings) || 2,
    mealServings: mergedMealServings,
    dailyTarget,
    days: 7,
    locked,
    ingredientCatalog: state.catalog && state.catalog.length > 0 ? state.catalog : null,
    seed,
    avoidByMeal
  });

  // Giữ lại trạng thái skipped cho các bữa trước đó nếu có
  if (previousPlan && Array.isArray(previousPlan.days)) {
    plan.days.forEach((dayObj, dIdx) => {
      const prevDay = previousPlan.days[dIdx];
      if (!prevDay) return;
      dayObj.meals.forEach(meal => {
        const prevMeal = prevDay.meals.find(m => m.slot === meal.slot);
        if (prevMeal && prevMeal.skipped) {
          meal.skipped = true;
        }
      });
    });
  }

  return plan;
}

export function ensureMealPlanState(state, forceRegenerate = false) {
  const todayIso = toIsoYmd(new Date());

  if (!forceRegenerate && state.mealPlan && state.mealPlan.startIso === todayIso && state.mealPlan.plan) {
    return state.mealPlan;
  }

  if (!forceRegenerate) {
    const stored = readStoredMealPlan();
    if (stored && stored.startIso === todayIso && stored.plan && Array.isArray(stored.plan.days)) {
      state.mealPlan = {
        startIso: stored.startIso,
        seed: stored.seed || 1,
        selectedDay: Number.isInteger(stored.selectedDay) ? stored.selectedDay : 0,
        swappingSlot: null,
        plan: stored.plan
      };
      return state.mealPlan;
    }
  }

  // Nếu tạo lại từ kế hoạch hiện tại: giữ các bữa đã khóa & khẩu phần tùy chỉnh
  const locked = {};
  const mealServings = {};
  const avoidHistory = state.mealPlan?.avoidHistory || {};
  const avoidByMeal = {};
  const settings = getUserSettings();
  const prevPlan = state.mealPlan?.plan || null;

  if (forceRegenerate && prevPlan && Array.isArray(prevPlan.days)) {
    prevPlan.days.forEach(dayObj => {
      dayObj.meals.forEach(meal => {
        const key = mealKey(dayObj.day, meal.slot);
        const ids = Array.isArray(meal.recipes) ? meal.recipes.map(r => r.recipe_id).filter(Boolean) : [];
        if (ids.length > 0) {
          const prevHist = Array.isArray(avoidHistory[key]) ? avoidHistory[key] : [];
          const mergedHist = [...new Set([...prevHist, ...ids])].slice(-6);
          avoidHistory[key] = mergedHist;
          avoidByMeal[key] = mergedHist;
        }
        const slotDefault = settings.meal_servings?.[meal.slot] ?? settings.default_servings;
        if (meal.servings !== slotDefault) {
          mealServings[key] = meal.servings;
        }
        if (meal.locked && ids.length > 0) {
          locked[key] = ids;
        }
      });
    });
  }

  const nextSeed = forceRegenerate ? ((state.mealPlan?.seed || 1) + 1) : 1;
  const generated = state.recipes && state.recipes.length > 0
    ? buildPlanFromServices(state, {
        seed: nextSeed,
        locked,
        mealServings,
        previousPlan: forceRegenerate ? prevPlan : null,
        avoidByMeal,
        expandBreakfastPool: forceRegenerate
      })
    : { days: [], summary: { unused_expiring: [] }, warnings: [] };

  state.mealPlan = {
    startIso: todayIso,
    seed: nextSeed,
    selectedDay: state.mealPlan?.selectedDay ?? 0,
    swappingSlot: null,
    avoidHistory,
    plan: generated
  };
  saveMealPlanState(state.mealPlan);
  return state.mealPlan;
}

export function getActiveMealPlanForShopping(state) {
  const mp = ensureMealPlanState(state, false);
  if (!mp.plan || !Array.isArray(mp.plan.days)) return { days: [] };
  return {
    ...mp.plan,
    days: mp.plan.days.map(dayObj => ({
      ...dayObj,
      meals: (dayObj.meals || []).filter(m => !m.skipped && Array.isArray(m.recipes) && m.recipes.length > 0)
    }))
  };
}

export function syncMealPlanToShoppingList(state) {
  const activePlan = getActiveMealPlanForShopping(state);
  const fridgeMap = toUserFridgeMap(undefined, state.catalog || []);
  const missingList = buildWeeklyShoppingList({
    plan: activePlan,
    fridge: fridgeMap,
    recipes: state.recipes || []
  });

  const catalogMap = new Map((state.catalog || []).map(c => [c.id, c]));
  const shoppingItems = missingList.map(entry => {
    const cat = catalogMap.get(entry.ingredient_id);
    return {
      ingredient_id: entry.ingredient_id,
      name: cat ? cat.name : entry.ingredient_id,
      amount: entry.missing_amount,
      unit: cat ? (cat.default_unit || 'g') : 'g',
      category: cat ? (cat.category || 'Khác') : 'Khác'
    };
  });

  return replaceWeeklyItems('Thực đơn 7 ngày', shoppingItems);
}

const SWAP_ICON_SVG = `
  <svg width="16" height="16" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg">
    <g clip-path="url(#clip0_2735_309)">
      <path d="M1.45825 13.335C2.79409 16.7483 6.11492 19.1667 9.99992 19.1667C15.0624 19.1667 19.1666 15.0625 19.1666 10M18.5416 6.665C17.2074 3.25083 13.8858 0.833333 9.99992 0.833333C4.93742 0.833333 0.833252 4.9375 0.833252 10M7.49992 13.3333H0.833252V20M19.1666 0V6.66667H12.4999" stroke="currentColor" stroke-width="2"/>
    </g>
    <defs>
      <clipPath id="clip0_2735_309">
        <rect width="20" height="20" fill="white"/>
      </clipPath>
    </defs>
  </svg>
`;

const LOCK_ICON_SVG = `
  <svg width="16" height="16" viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M7.00008 25.6667H21.0001C22.2834 25.6667 23.3334 24.6167 23.3334 23.3333V12.8333C23.3334 11.55 22.2834 10.5 21.0001 10.5H19.8334V8.16668C19.8334 4.94668 17.2201 2.33334 14.0001 2.33334C10.7801 2.33334 8.16675 4.94668 8.16675 8.16668V10.5H7.00008C5.71675 10.5 4.66675 11.55 4.66675 12.8333V23.3333C4.66675 24.6167 5.71675 25.6667 7.00008 25.6667ZM10.5001 8.16668C10.5001 6.24168 12.0751 4.66668 14.0001 4.66668C15.9251 4.66668 17.5001 6.24168 17.5001 8.16668V10.5H10.5001V8.16668ZM7.00008 12.8333H21.0001V23.3333H7.00008V12.8333Z" fill="currentColor"/>
  </svg>
`;

const CLOSE_ICON_SVG = `
  <svg width="17" height="17" viewBox="0 0 25 25" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M12.5 1.5625C18.54 1.5625 23.4375 6.45996 23.4375 12.5C23.4375 18.54 18.54 23.4375 12.5 23.4375C6.45996 23.4375 1.5625 18.54 1.5625 12.5C1.5625 6.45996 6.45996 1.5625 12.5 1.5625ZM12.5 3.41797C7.48535 3.41797 3.41797 7.48535 3.41797 12.5C3.41797 17.5146 7.48535 21.582 12.5 21.582C17.5146 21.582 21.582 17.5146 21.582 12.5C21.582 7.48535 17.5146 3.41797 12.5 3.41797ZM15.6253 8.27212C15.6259 8.27229 15.6263 8.27256 15.6273 8.27356L16.7265 9.37266C16.7274 9.37363 16.7277 9.37412 16.7279 9.37468C16.7281 9.37524 16.7281 9.37583 16.7279 9.37639C16.7277 9.37693 16.7274 9.37739 16.7264 9.37839L13.6048 12.5L16.7264 15.6216C16.7269 15.6221 16.7273 15.6226 16.7277 15.6231L16.7279 15.6237C16.7281 15.6242 16.7281 15.6248 16.7279 15.6254C16.7277 15.6259 16.7274 15.6264 16.7264 15.6274L15.6273 16.7265C15.6264 16.7275 15.6259 16.7277 15.6253 16.7279C15.6248 16.7281 15.6242 16.7281 15.6236 16.7279C15.6231 16.7277 15.6226 16.7275 15.6216 16.7265L12.5 13.6048L9.37842 16.7264C9.37739 16.7274 9.37695 16.7277 9.37637 16.7279C9.37581 16.7281 9.37522 16.7281 9.37466 16.7279C9.37412 16.7277 9.37366 16.7274 9.37266 16.7264L8.27354 15.6273C8.2729 15.6268 8.27241 15.6261 8.27212 15.6253C8.27195 15.6248 8.27195 15.6242 8.27212 15.6236C8.27229 15.6231 8.27256 15.6226 8.27356 15.6216L11.3951 12.5L8.27356 9.37842C8.27309 9.37798 8.27268 9.37748 8.27234 9.37693L8.27212 9.37637C8.27195 9.37581 8.27195 9.37522 8.27212 9.37466C8.27229 9.37412 8.27256 9.37366 8.27356 9.37266L9.37266 8.27354C9.37363 8.27256 9.37412 8.27231 9.37468 8.27212C9.37524 8.27195 9.37583 8.27195 9.37639 8.27212C9.37693 8.27229 9.37739 8.27256 9.37839 8.27356L12.5 11.3951L15.6216 8.27356C15.6226 8.27256 15.6231 8.27229 15.6237 8.27212C15.6242 8.27195 15.6248 8.27195 15.6254 8.27212H15.6253Z" fill-rule="evenodd" clip-rule="evenodd" fill="currentColor"/>
  </svg>
`;

export function renderMealPlan(state) {
  const mp = ensureMealPlanState(state);
  const startDate = new Date(`${mp.startIso}T00:00:00`);
  const rangeEl = $('meal-week-range');
  if (rangeEl) rangeEl.textContent = formatRangeLabel(startDate, 7);

  const stripEl = $('meal-week-strip');
  if (stripEl) {
    stripEl.innerHTML = Array.from({ length: 7 }, (_, dayIdx) => {
      const d = addDays(startDate, dayIdx);
      const cls = [
        'day-pill',
        dayIdx === 0 ? 'today' : '',
        dayIdx === mp.selectedDay ? 'active' : ''
      ].filter(Boolean).join(' ');
      return `
        <button type="button" class="${cls}" data-day="${dayIdx}">
          <span class="dow">${DOW_LABELS[d.getDay()]}</span>
          <span class="dom">${d.getDate()}</span>
        </button>
      `;
    }).join('');
  }

  const listEl = $('meal-day-list');
  if (!listEl) return;

  const dayObj = mp.plan?.days?.find(d => d.day === mp.selectedDay);
  if (!dayObj || !Array.isArray(dayObj.meals) || dayObj.meals.length === 0) {
    listEl.innerHTML = `<p style="padding: 16px; color: #666;">Chưa có dữ liệu thực đơn. Hãy thêm công thức hoặc nhấn Tạo lại.</p>`;
    return;
  }

  const recipesById = new Map((state.recipes || []).map(r => [r.id, r]));
  const catalogById = new Map((state.catalog || []).map(c => [c.id, c]));

  const activeDayCalories = dayObj.meals
    .filter(m => !m.skipped)
    .reduce((sum, m) => sum + (Number(m.calories) || 0), 0);
  const targetKcal = dayObj.target_calories;

  const toolbarHtml = `
    <div class="meal-plan-toolbar">
      <div class="meal-kcal-summary">
        <span>Năng lượng của bạn: <strong>${activeDayCalories.toLocaleString('vi-VN')} kcal</strong>${targetKcal ? ` / mục tiêu ${Number(targetKcal).toLocaleString('vi-VN')} kcal` : ''}</span>
      </div>
      <div class="meal-toolbar-actions">
        <button type="button" class="btn-meal-tool" data-act="regenerate-plan">Tạo lại</button>
        <button type="button" class="btn-meal-tool primary" data-act="sync-shopping">Cập nhật đi chợ</button>
      </div>
    </div>
  `;

  const mealsHtml = dayObj.meals.map((m, idx) => {
    const slotLabel = SLOT_LABELS[m.slot] || m.slot;
    const dishTitle = (m.recipes && m.recipes.length > 0)
      ? m.recipes.map(r => r.name).join(' + ')
      : 'Chưa có món';
    const totalMinutes = (m.recipes || []).reduce((maxMin, r) => {
      const full = recipesById.get(r.recipe_id);
      return Math.max(maxMin, Number(full?.cook_time_minutes) || 0);
    }, 0) || 15;

    if (m.skipped) {
      return `
        <div class="meal-card skipped" data-idx="${idx}">
          <div class="meal-card-top">
            <span class="meal-session-badge">${esc(slotLabel)}</span>
            <span class="meal-meta-right">${totalMinutes} phút · Nấu ${m.servings} người · Phần bạn: ${m.calories || 0} kcal</span>
          </div>
          <div class="meal-title-row">
            <h3>${esc(dishTitle)}</h3>
          </div>
          <div class="skipped-footer">
            <span>Đã bỏ bữa</span>
            <button type="button" class="btn-undo-meal" data-act="undo-skip" data-idx="${idx}">Hoàn tác</button>
          </div>
        </div>
      `;
    }

    const expiringNames = (m.uses_expiring || [])
      .map(id => catalogById.get(id)?.name || id)
      .filter(Boolean);

    const badgeHtml = expiringNames.length > 0
      ? `<span class="pill-urgent">Dùng ${esc(expiringNames[0])} sắp hết hạn</span>`
      : `<span class="pill-context">Hợp bữa ${esc(slotLabel.toLowerCase())}</span>`;

    const stapleInfo = m.staple_ingredient
      ? catalogById.get(m.staple_ingredient.ingredient_id)?.name
      : null;

    const dishChipsHtml = (m.recipes || []).map(r => `
      <button type="button" class="meal-dish-chip" data-act="open-recipe" data-recipe-id="${esc(r.recipe_id)}">
        ${esc(r.name)} <span>›</span>
      </button>
    `).join('');

    return `
      <div class="meal-card ${m.locked ? 'locked' : ''}" data-idx="${idx}">
        <div class="meal-card-top">
          <span class="meal-session-badge">${esc(slotLabel)}</span>
          <span class="meal-meta-right">${totalMinutes} phút · ${m.calories || 0} kcal/người</span>
        </div>
        <div class="meal-title-row">
          <h3>${esc(dishTitle)}</h3>
          ${m.locked ? '<span class="locked-text">Đã khóa</span>' : ''}
        </div>
        ${stapleInfo ? `<div style="font-size:12px;color:#5a6b5e;margin-bottom:6px;">Ăn kèm: ${esc(stapleInfo)} (${m.staple_ingredient.amount_per_person} ${esc(catalogById.get(m.staple_ingredient.ingredient_id)?.default_unit || 'g')}/người · cơm tính cứng 200 kcal)</div>` : ''}
        <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-bottom:6px;">
          ${badgeHtml}
        </div>
        ${m.recipes && m.recipes.length > 0 ? `<div class="meal-dish-links">${dishChipsHtml}</div>` : ''}

        <div class="meal-card-controls">
          <div class="serving-stepper">
            <button type="button" class="serving-btn" data-act="minus" data-idx="${idx}" ${m.servings <= 1 ? 'disabled' : ''}>−</button>
            <span class="serving-count">${m.servings}</span>
            <button type="button" class="serving-btn" data-act="plus" data-idx="${idx}">+</button>
          </div>
          <div class="meal-actions">
            <button type="button" class="meal-icon-btn" data-act="swap" data-idx="${idx}" title="Đổi món">${SWAP_ICON_SVG}</button>
            <button type="button" class="meal-icon-btn lock ${m.locked ? 'active' : ''}" data-act="lock" data-idx="${idx}" title="Khóa món">${LOCK_ICON_SVG}</button>
            <button type="button" class="meal-icon-btn skip" data-act="skip" data-idx="${idx}" title="Bỏ bữa">${CLOSE_ICON_SVG}</button>
          </div>
        </div>
      </div>
    `;
  }).join('');

  listEl.innerHTML = toolbarHtml + mealsHtml;
}

export function openSwapModal(state, mealIdx) {
  const mp = ensureMealPlanState(state);
  const dayObj = mp.plan?.days?.find(d => d.day === mp.selectedDay);
  const current = dayObj?.meals?.[mealIdx];
  if (!current) return;

  mp.swappingSlot = mealIdx;
  const modal = $('swap-meal-modal');
  const title = $('swap-modal-title');
  const list = $('swap-options-list');
  if (!modal || !list) return;

  const slotLabel = SLOT_LABELS[current.slot] || current.slot;
  if (title) title.textContent = `Đổi món cho bữa ${slotLabel}`;

  const currentIds = new Set((current.recipes || []).map(r => r.recipe_id));
  const fridgeMap = toUserFridgeMap(undefined, state.catalog || []);

  const candidates = (state.recipes || [])
    .filter(r => !currentIds.has(r.id) && getRecipeSlots(r).includes(current.slot))
    .map(r => {
      let fridgeHits = 0;
      let expiringHits = 0;
      (r.ingredients_required || []).forEach(req => {
        const lot = fridgeMap[req.ingredient_id];
        if (lot && lot.remaining_days >= mp.selectedDay) {
          fridgeHits += 1;
          if (lot.remaining_days <= 3) expiringHits += 1;
        }
      });
      const note = expiringHits > 0
        ? `Dùng ${expiringHits} nguyên liệu sắp hết hạn`
        : (fridgeHits > 0 ? `Có sẵn ${fridgeHits} nguyên liệu` : `Hợp bữa ${slotLabel.toLowerCase()}`);
      return {
        id: r.id,
        name: r.name,
        role: getRecipeRole(r),
        minutes: r.cook_time_minutes || 15,
        kcal: r.nutrition_per_portion?.calories ?? 320,
        score: expiringHits * 10 + fridgeHits,
        note
      };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 6);

  if (candidates.length === 0) {
    list.innerHTML = `<p style="padding:12px;color:#666;">Không tìm thấy món thay thế khác cho bữa này.</p>`;
  } else {
    list.innerHTML = candidates.map((c, idx) => `
      <div class="swap-option-card ${idx === 0 ? 'selected' : ''}">
        <div>
          <h4>${esc(c.name)}</h4>
          <p>${esc(c.note)} · ${c.minutes} phút · ${Math.round(c.kcal)} kcal</p>
        </div>
        <button type="button" class="btn-choose-swap" data-id="${esc(c.id)}" data-name="${esc(c.name)}" data-role="${esc(c.role)}" data-kcal="${c.kcal}">Chọn</button>
      </div>
    `).join('');
  }

  modal.classList.add('open');
  modal.setAttribute('aria-hidden', 'false');
}

export function closeSwapModal() {
  const modal = $('swap-meal-modal');
  if (!modal) return;
  modal.classList.remove('open');
  modal.setAttribute('aria-hidden', 'true');
}

export function bindMealPlanEvents(state) {
  $('meal-week-strip')?.addEventListener('click', e => {
    const btn = e.target.closest('[data-day]');
    if (!btn) return;
    const mp = ensureMealPlanState(state);
    mp.selectedDay = Number(btn.dataset.day) || 0;
    saveMealPlanState(mp);
    renderMealPlan(state);
  });

  $('meal-day-list')?.addEventListener('click', e => {
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    const mp = ensureMealPlanState(state);
    const act = btn.dataset.act;

    if (act === 'regenerate-plan') {
      ensureMealPlanState(state, true);
      renderMealPlan(state);
      return;
    }

    if (act === 'sync-shopping') {
      syncMealPlanToShoppingList(state);
      window.showScreen('shopping-screen');
      return;
    }

    if (act === 'open-recipe') {
      const recipeId = btn.dataset.recipeId;
      if (recipeId) openRecipe(recipeId, state, 'meal-plan-screen');
      return;
    }

    const idx = Number(btn.dataset.idx);
    const dayObj = mp.plan?.days?.find(d => d.day === mp.selectedDay);
    const meal = dayObj?.meals?.[idx];
    if (!meal) return;

    if (act === 'plus') meal.servings += 1;
    else if (act === 'minus' && meal.servings > 1) meal.servings -= 1;
    else if (act === 'lock') meal.locked = !meal.locked;
    else if (act === 'skip') meal.skipped = true;
    else if (act === 'undo-skip') meal.skipped = false;
    else if (act === 'swap') return openSwapModal(state, idx);

    saveMealPlanState(mp);
    renderMealPlan(state);
  });

  $('swap-options-list')?.addEventListener('click', e => {
    const btn = e.target.closest('.btn-choose-swap');
    if (!btn) return;
    const mp = ensureMealPlanState(state);
    const idx = mp.swappingSlot;
    const dayObj = mp.plan?.days?.find(d => d.day === mp.selectedDay);
    const meal = dayObj?.meals?.[idx];
    if (meal) {
      const chosenId = btn.dataset.id;
      const chosenName = btn.dataset.name;
      const chosenRole = btn.dataset.role || 'complete';
      const chosenKcal = Number(btn.dataset.kcal) || 300;
      const chosenRecipe = (state.recipes || []).find(r => r.id === chosenId);

      meal.recipes = [{
        recipe_id: chosenId,
        name: chosenName,
        role: chosenRole,
        calories_per_person: chosenKcal
      }];
      meal.staple_calories = chosenRole === 'complete' ? 0 : (meal.staple_calories || 0);
      if (chosenRole === 'complete') meal.staple_ingredient = null;
      meal.calories = Math.round(chosenKcal + (meal.staple_calories || 0));
      meal.skipped = false;
      meal.locked = true;

      if (chosenRecipe) {
        const fridgeMap = toUserFridgeMap(undefined, state.catalog || []);
        meal.uses_expiring = (chosenRecipe.ingredients_required || [])
          .map(req => req.ingredient_id)
          .filter(id => fridgeMap[id] && fridgeMap[id].remaining_days <= 3);
      }

      if (dayObj) {
        dayObj.calories = dayObj.meals.reduce((sum, m) => sum + (Number(m.calories) || 0), 0);
      }
      saveMealPlanState(mp);
    }
    closeSwapModal();
    renderMealPlan(state);
  });

  $('btn-cancel-swap')?.addEventListener('click', closeSwapModal);
  $('swap-meal-modal')?.addEventListener('click', e => {
    if (e.target.id === 'swap-meal-modal') closeSwapModal();
  });
}

export function skipTodayMealSlotInPlan(state, slot, date = new Date()) {
  if (!state || !slot) return false;
  const mp = ensureMealPlanState(state, false);
  const days = mp?.plan?.days;
  if (!Array.isArray(days) || days.length === 0) return false;

  const startDate = new Date(`${mp.startIso}T00:00:00`);
  const todayYmd = toIsoYmd(date);
  const dayObj = days.find(d => toIsoYmd(addDays(startDate, Number(d.day || 0))) === todayYmd);
  if (!dayObj || !Array.isArray(dayObj.meals)) return false;

  const meal = dayObj.meals.find(m => m.slot === slot);
  if (!meal || meal.skipped) return false;

  meal.skipped = true;
  saveMealPlanState(mp);
  syncMealPlanToShoppingList(state);
  if (document.getElementById('meal-plan-screen')?.classList.contains('active')) {
    renderMealPlan(state);
  }
  return true;
}
