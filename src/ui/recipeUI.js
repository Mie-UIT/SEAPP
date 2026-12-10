import {
  listFridgeItems,
  getFridgeGroupedByStatus,
  toUserFridgeMap,
  HALF_STEP_UNITS,
  COUNTABLE_UNITS,
  getIngredientSubstitutes,
  deductFridgeIngredients,
} from "../services/fridgeService.js";
import { convertToDefaultUnitApprox } from "../services/unitService.js";
import { toDisplayText, getLanguage } from "../services/i18nService.js";
import { scaleAmount } from "../services/recipeScaling.js";
import { getUserSettings, getServingsForMealSlot } from "../services/userSettingsService.js";
import { logCookEvent } from "../services/activityLogService.js";
import { addMissingIngredientsFromRecipe } from "../services/shoppingListService.js";
import {
  STORE_PRESETS,
  getStoreSearchUrl,
  openMapsUrl,
  requestUserLocation,
  isGeolocationSupported,
} from "../services/locationService.js";
import {
  createCookingTimer,
  triggerCookingAlarm,
  triggerVibration,
  unlockAlarmAudio,
} from "../services/timerService.js";
import { playMiauSound, playTimerTickSound } from "../services/soundService.js";
import {
  showLocalPopupNotification,
  requestExpiryNotificationPermission,
} from "../services/notificationService.js";
import {
  getCurrentSlotContext,
  refreshWeatherContext,
  markMealSlotCooked,
} from "./contextHelper.js";
import { $, esc, expiryText } from "./domUtils.js";
import { computeSuggestions, renderDashboard } from "./dashboardUI.js";
import { getLanguage, trName, matchesDishSearchQuery } from '../services/i18nService.js';

/**
 * Khớp chip lọc đang chọn trong #all-recipes-filters với dữ liệu món ăn.
 */
function defaultMatchFilterChip(dish, filterKey, ctx = {}) {
  if (!filterKey || filterKey === 'all') return true;
  if (filterKey === 'favorites') {
    const favSet = ctx.favoriteIds instanceof Set ? ctx.favoriteIds : new Set(ctx.favoriteIds || []);
    return favSet.has(dish.id) || Boolean(dish.isFavorite);
  }

  const catNorm = String(dish?.category || dish?.mealType || '').toLowerCase();
  const tags = Array.isArray(dish?.tags) ? dish.tags.map(t => String(t).toLowerCase()) : [];
  const prepMinutes = Number(dish?.prepTime || dish?.cookTime || dish?.minutes || 0);

  switch (filterKey) {
    case 'sang':
      return catNorm.includes('sáng') || catNorm.includes('sang') || catNorm.includes('breakfast') || tags.includes('sang');
    case 'trua':
      return catNorm.includes('trưa') || catNorm.includes('trua') || catNorm.includes('lunch') || tags.includes('trua');
    case 'toi':
      return catNorm.includes('tối') || catNorm.includes('toi') || catNorm.includes('dinner') || tags.includes('toi');
    case 'canh':
      return catNorm.includes('canh') || catNorm.includes('soup') || tags.includes('canh');
    case 'xao_rau':
      return (
        catNorm.includes('xào') ||
        catNorm.includes('xao') ||
        catNorm.includes('rau') ||
        catNorm.includes('veggie') ||
        catNorm.includes('stir') ||
        tags.includes('xao_rau')
      );
    case 'quick':
      return (prepMinutes > 0 && prepMinutes <= 15) || tags.includes('quick');
    default:
      return true;
  }
}

export function initAllRecipesSearch({
  getRecipes,
  renderAllRecipes,
  matchFilterChip = defaultMatchFilterChip,
  getFilterContext = () => ({})
}) {
  const searchInput = document.getElementById('all-recipes-search');
  const filterRow = document.getElementById('all-recipes-filters');
  const countEl = document.getElementById('all-recipes-count-text');

  let activeFilter =
    filterRow?.querySelector('.all-recipes-filter-chip.active')?.dataset?.filter || 'all';

  function updateCountText(filteredCount, totalCount, query) {
    if (!countEl) return;
    const lang = getLanguage();
    const trimmedQuery = String(query || '').trim();

    if (lang === 'en') {
      countEl.textContent = trimmedQuery
        ? `${filteredCount} of ${totalCount} recipes match "${trimmedQuery}"`
        : `${filteredCount} recipes available`;
    } else if (lang === 'ja') {
      countEl.textContent = trimmedQuery
        ? `${totalCount}件中 ${filteredCount}件が「${trimmedQuery}」に一致`
        : `${filteredCount}件のレシピを利用可能`;
    } else {
      countEl.textContent = trimmedQuery
        ? `Tìm thấy ${filteredCount}/${totalCount} món cho "${trimmedQuery}"`
        : `${filteredCount} món ăn có sẵn để tham khảo`;
    }
  }

  function applyAllRecipesFilter() {
    const query = searchInput ? searchInput.value || '' : '';
    const source = typeof getRecipes === 'function' ? getRecipes() : [];
    const list = Array.isArray(source) ? source : [];
    const ctx = typeof getFilterContext === 'function' ? getFilterContext() : {};

    const filtered = list.filter(dish => {
      const okChip = matchFilterChip(dish, activeFilter, ctx);
      if (!okChip) return false;
      return matchesDishSearchQuery(dish, query);
    });

    updateCountText(filtered.length, list.length, query);

    if (typeof renderAllRecipes === 'function') {
      renderAllRecipes(filtered, { query, activeFilter, totalCount: list.length });
    }
  }

  if (searchInput) {
    searchInput.addEventListener('input', applyAllRecipesFilter);
    searchInput.addEventListener('search', applyAllRecipesFilter);
  }

  if (filterRow) {
    filterRow.addEventListener('click', e => {
      const chip = e.target.closest('.all-recipes-filter-chip');
      if (!chip) return;

      filterRow.querySelectorAll('.all-recipes-filter-chip').forEach(btn => {
        btn.classList.remove('active');
      });
      chip.classList.add('active');
      activeFilter = chip.dataset.filter || 'all';
      applyAllRecipesFilter();
    });
  }

  // Trả về hàm refresh để gọi lại khi đổi ngôn ngữ hoặc thêm món mới
  return applyAllRecipesFilter;
}


let cachedCoords = null;

function round2(val) {
  return Math.round(Number(val || 0) * 100) / 100;
}

const FEATURED_CAT_HUGGER_SVG = `
  <svg class="featured-cat-hugger" viewBox="0 0 120 74" width="76" height="47" aria-hidden="true">
    <!-- Mũ đầu bếp mini -->
    <circle cx="48" cy="18" r="8" fill="#FFFFFF"/>
    <circle cx="60" cy="14" r="10" fill="#FFFFFF"/>
    <circle cx="72" cy="18" r="8" fill="#FFFFFF"/>
    <rect x="44" y="18" width="32" height="10" rx="4" fill="#FFFFFF"/>
    <rect x="44" y="25" width="32" height="4" rx="2" fill="#E3F1E6"/>
    <!-- Tai mèo -->
    <path d="M26 42 L32 16 L50 30 Z" fill="#FFF1DC"/>
    <path d="M31 37 L35 22 L45 31 Z" fill="#F8B9B9"/>
    <path d="M94 42 L88 16 L70 30 Z" fill="#FFF1DC"/>
    <path d="M89 37 L85 22 L75 31 Z" fill="#F8B9B9"/>
    <!-- Đầu mèo -->
    <ellipse cx="60" cy="46" rx="34" ry="24" fill="#FFF1DC"/>
    <!-- Má hồng & mắt -->
    <ellipse cx="40" cy="50" rx="5" ry="3.2" fill="#F8B9B9"/>
    <ellipse cx="80" cy="50" rx="5" ry="3.2" fill="#F8B9B9"/>
    <g class="hugger-eyes">
      <circle cx="48" cy="44" r="3.4" fill="#333333"/>
      <circle cx="49" cy="43" r="1.2" fill="#FFFFFF"/>
      <circle cx="72" cy="44" r="3.4" fill="#333333"/>
      <circle cx="73" cy="43" r="1.2" fill="#FFFFFF"/>
    </g>
    <!-- Mũi & miệng -->
    <path d="M57 48 L63 48 L60 51 Z" fill="#E98693"/>
    <path d="M60 51 Q57 55 54 54 M60 51 Q63 55 66 54" stroke="#333333" stroke-width="1.8" stroke-linecap="round" fill="none"/>
    <!-- Hai bàn chân bám mép thẻ -->
    <ellipse cx="30" cy="60" rx="11" ry="8" fill="#FFF1DC" stroke="#E8D8BE" stroke-width="1.2"/>
    <line x1="27" y1="57" x2="27" y2="63" stroke="#E5C39C" stroke-width="1.4" stroke-linecap="round"/>
    <line x1="33" y1="57" x2="33" y2="63" stroke="#E5C39C" stroke-width="1.4" stroke-linecap="round"/>
    <ellipse cx="90" cy="60" rx="11" ry="8" fill="#FFF1DC" stroke="#E8D8BE" stroke-width="1.2"/>
    <line x1="87" y1="57" x2="87" y2="63" stroke="#E5C39C" stroke-width="1.4" stroke-linecap="round"/>
    <line x1="93" y1="57" x2="93" y2="63" stroke="#E5C39C" stroke-width="1.4" stroke-linecap="round"/>
  </svg>
`;

function getLocalizedYouTubeUrl(recipe, guide, lang = getLanguage()) {
  const recipeName = String(recipe?.name || "").trim();
  if (lang === "en") {
    const enName = toDisplayText(recipeName, "en") || recipeName;
    return `https://www.youtube.com/results?search_query=${encodeURIComponent(`how to cook ${enName}`)}`;
  }
  if (lang === "ja") {
    const jaName = toDisplayText(recipeName, "ja") || recipeName;
    return `https://www.youtube.com/results?search_query=${encodeURIComponent(`${jaName} 作り方 レシピ`)}`;
  }
  if (guide && guide.video_url) return guide.video_url;
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(`cách nấu ${recipeName}`)}`;
}

function renderYouTubeGuideLink(recipe, guide) {
  if (!guide || !guide.video_url) return "";
  const url = getLocalizedYouTubeUrl(recipe, guide);
  return `<a href="${esc(url)}" data-recipe-name="${esc(recipe?.name || "")}" data-vi-url="${esc(guide.video_url)}" target="_blank" rel="noopener noreferrer" class="btn-youtube-guide">${YOUTUBE_PLAY_SVG}<span>Xem video hướng dẫn trên YouTube</span></a>`;
}

if (typeof document !== "undefined" && !document.__miauYtLangBound) {
  document.__miauYtLangBound = true;
  document.addEventListener("click", (e) => {
    const link = e.target.closest?.(".btn-youtube-guide[data-recipe-name]");
    if (!link) return;
    const recipeName = link.dataset.recipeName || "";
    const viUrl = link.dataset.viUrl || "";
    link.href = getLocalizedYouTubeUrl({ name: recipeName }, { video_url: viUrl });
  });
}

const YOUTUBE_PLAY_SVG = `
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <rect x="2" y="4" width="20" height="16" rx="5" fill="#FF0000"/>
    <path d="M10 8.5L16 12L10 15.5V8.5Z" fill="#FFFFFF"/>
  </svg>
`;

function updateContextHeader(state) {
  const slotCtx = getCurrentSlotContext();
  const mealChipSpan = document.querySelector("#context-meal-chip span");
  if (mealChipSpan) {
    mealChipSpan.textContent = `${slotCtx.label} · ${slotCtx.timeStr}`;
  }

  const weatherChipSpan = document.querySelector("#context-weather-chip span");
  if (weatherChipSpan) {
    if (state.weather && Number.isFinite(state.weather.temp_c)) {
      weatherChipSpan.textContent = `${state.weather.label} · ${Math.round(state.weather.temp_c)}°C`;
    } else if (state.weather) {
      weatherChipSpan.textContent = state.weather.label;
    } else {
      weatherChipSpan.textContent = "Đang tải thời tiết...";
    }
  }

  const heading = $("recipes-section-heading");
  if (heading) {
    heading.textContent = slotCtx.heading;
  }
}

export function renderRecipes(state) {
  updateContextHeader(state);

  if (!state.weather && !state._weatherLoading) {
    state._weatherLoading = true;
    refreshWeatherContext(state, cachedCoords).then(() => {
      state._weatherLoading = false;
      updateContextHeader(state);
    });
  }

  const suggestions = computeSuggestions(state);
  const urgentCount = getFridgeGroupedByStatus().danger.length;
  const slotCtx = getCurrentSlotContext();
  const defaultServings = getServingsForMealSlot(slotCtx.slot);

  const infoText = $("recipes-info-text");
  if (infoText) {
    infoText.textContent =
      urgentCount > 0
        ? `Ưu tiên ${urgentCount} nguyên liệu sắp hết hạn của bạn`
        : "Gợi ý từ những nguyên liệu bạn đang có trong tủ";
  }

  const recipeList = $("recipe-list");
  if (!recipeList) return;

  if (!suggestions || suggestions.length === 0) {
    recipeList.innerHTML = `<p style="padding: 16px; color: #666;">Chưa có món phù hợp. Hãy thêm nguyên liệu vào tủ lạnh để nhận gợi ý nhé.</p>`;
    return;
  }

  const fridgeMap = toUserFridgeMap(undefined, state.catalog);

  recipeList.innerHTML = suggestions
    .map((s, i) => {
      const recipeId = s.recipe_id || s.id || (s.recipe && s.recipe.id);
      const recipe =
        state.recipes.find((r) => r.id === recipeId) || s.recipe || s;
      const matchRatio = s.match_ratio !== undefined ? s.match_ratio : 100;

      const matchedNames = [];
      const urgentNames = [];
      (recipe.ingredients_required || []).forEach((req) => {
        const ingInfo = state.catalog.find((c) => c.id === req.ingredient_id);
        const ingName = ingInfo ? ingInfo.name : req.ingredient_id;
        const lot = fridgeMap[req.ingredient_id];
        if (lot) {
          if (!matchedNames.includes(ingName)) matchedNames.push(ingName);
          if (
            lot.remaining_days >= 0 &&
            lot.remaining_days <= 2 &&
            !urgentNames.includes(ingName)
          ) {
            urgentNames.push(ingName);
          }
        }
      });

      const tags = [];
      if (urgentNames.length > 0) {
        tags.push(
          `<span class="pill-urgent">Dùng ${esc(urgentNames[0])} sắp hết hạn</span>`,
        );
      }
      if (s.matches_slot) {
        tags.push(
          `<span class="pill-context">Hợp ${esc(slotCtx.label.toLowerCase())}</span>`,
        );
      }
      if (s.matches_weather && state.weather?.label) {
        tags.push(
          `<span class="pill-context">${esc(state.weather.label)}</span>`,
        );
      }
      if (s.habit_breakdown?.cooked_count_in_slot > 0) {
        tags.push(`<span class="pill-context">Hay nấu giờ này</span>`);
      }

      const descText =
        matchedNames.length > 0
          ? `Có sẵn (${matchRatio}%): ${matchedNames.join(", ")}`
          : `${recipe.recipe_type || "Món chính"} · Khớp ${matchRatio}%`;

      const perPersonKcal = recipe.nutrition_per_portion?.calories
        ? Math.round(recipe.nutrition_per_portion.calories)
        : 0;
      const kcalText = perPersonKcal
        ? defaultServings > 1
          ? ` · Phần bạn: ${perPersonKcal} kcal`
          : ` · ${perPersonKcal} kcal/người`
        : "";

      return `
        <div class="recipe-list-card ${i === 0 ? "featured" : ""}" data-id="${esc(recipeId || recipe.id || "")}" style="cursor: pointer;">
          ${i === 0 ? FEATURED_CAT_HUGGER_SVG : ""}
          <div>
            <span class="tag">GỢI Ý ${String(i + 1).padStart(2, "0")}</span>
            <h3>${esc(recipe.name || "Món ăn")}</h3>
            ${tags.length > 0 ? `<div class="recipe-tags-row">${tags.join("")}</div>` : ""}
            <p class="desc">${esc(descText)}</p>
            <div class="meta" style="display: flex; align-items: center; gap: 6px; margin-top: 6px;">
              <span>${recipe.cook_time_minutes || 0} phút · ${defaultServings} người ăn${kcalText}</span>
            </div>
          </div>
          <span class="arrow">❯</span>
        </div>
        `;
    })
    .join("");
}

const FAVORITE_RECIPES_KEY = "miaucook_favorite_recipes";

export function getFavoriteRecipeIds() {
  try {
    if (typeof localStorage === "undefined") return [];
    const raw = localStorage.getItem(FAVORITE_RECIPES_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function toggleFavoriteRecipe(recipeId) {
  if (!recipeId) return false;
  const current = new Set(getFavoriteRecipeIds());
  let isFav = false;
  if (current.has(recipeId)) {
    current.delete(recipeId);
    isFav = false;
  } else {
    current.add(recipeId);
    isFav = true;
  }
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(FAVORITE_RECIPES_KEY, JSON.stringify(Array.from(current)));
    }
  } catch {}
  return isFav;
}

function normalizeSearchText(str) {
  return String(str || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim();
}

function matchesAllRecipesFilter(recipe, filter, favSet) {
  if (!filter || filter === "all") return true;
  if (filter === "favorites") {
    return favSet ? favSet.has(recipe.id) : false;
  }
  const mealTypes = Array.isArray(recipe.meal_type)
    ? recipe.meal_type
    : recipe.meal_type
      ? [recipe.meal_type]
      : [];
  if (filter === "sang" || filter === "trua" || filter === "toi") {
    return mealTypes.includes(filter);
  }
  if (filter === "canh") return recipe.recipe_type === "Món canh";
  if (filter === "xao_rau") {
    return recipe.recipe_type === "Món xào" || recipe.recipe_type === "Món rau";
  }
  if (filter === "quick") {
    return Boolean(recipe.is_quick_cook) || Number(recipe.cook_time_minutes || 0) <= 20;
  }
  return true;
}

function matchesQueryAllLangs(viText, query) {
  if (!viText || !query) return false;
  return [viText, toDisplayText(viText, "en"), toDisplayText(viText, "ja")].some(
    (cand) => cand && normalizeSearchText(cand).includes(query),
  );
}

export function renderAllRecipes(state) {
  const listEl = $("all-recipes-list");
  if (!listEl) return;

  const recipes = Array.isArray(state.recipes) ? state.recipes : [];
  const catalog = Array.isArray(state.catalog) ? state.catalog : [];
  const fridgeMap = toUserFridgeMap(undefined, catalog);
  const query = normalizeSearchText(state.allRecipesQuery || "");
  const activeFilter = state.allRecipesFilter || "all";

  const slotCtx = getCurrentSlotContext();
  const defaultServings = getServingsForMealSlot(slotCtx.slot);
  const favSet = new Set(getFavoriteRecipeIds());

  const filtered = recipes.filter((recipe) => {
    if (!matchesAllRecipesFilter(recipe, activeFilter, favSet)) return false;
    if (!query) return true;
    if (matchesQueryAllLangs(recipe.name, query)) return true;
    if (matchesQueryAllLangs(recipe.recipe_type, query)) return true;
    return (recipe.ingredients_required || []).some((req) => {
      const info = catalog.find((c) => c.id === req.ingredient_id);
      return matchesQueryAllLangs(info ? info.name : req.ingredient_id, query);
    });
  });

  const countEl = $("all-recipes-count-text");
  if (countEl) {
    countEl.textContent =
      filtered.length === recipes.length
        ? `${recipes.length} công thức để tham khảo`
        : `Hiển thị ${filtered.length}/${recipes.length} công thức`;
  }

  if (filtered.length === 0) {
    listEl.innerHTML = `<p style="padding: 20px 16px; color: #666; text-align: center;">Không tìm thấy công thức phù hợp. Thử từ khóa khác nhé.</p>`;
    return;
  }

  listEl.innerHTML = filtered
    .map((recipe) => {
      const reqs = recipe.ingredients_required || [];
      let matchedCount = 0;
      const missingNames = [];
      const ingredientNames = [];

      reqs.forEach((req) => {
        const info = catalog.find((c) => c.id === req.ingredient_id);
        const ingName = info ? info.name : req.ingredient_id;
        if (!ingredientNames.includes(ingName)) ingredientNames.push(ingName);
        if (fridgeMap[req.ingredient_id]) {
          matchedCount += 1;
        } else if (!missingNames.includes(ingName)) {
          missingNames.push(ingName);
        }
      });

      const totalReq = reqs.length;
      let stockClass = "none";
      let stockLabel = "Chưa có nguyên liệu";
      if (totalReq > 0 && matchedCount === totalReq) {
        stockClass = "ready";
        stockLabel = "Đủ nguyên liệu";
      } else if (matchedCount > 0) {
        stockClass = "partial";
        stockLabel = `Có ${matchedCount}/${totalReq} nguyên liệu`;
      }

      const perPersonKcal = recipe.nutrition_per_portion?.calories
        ? Math.round(recipe.nutrition_per_portion.calories)
        : 0;
      const kcalText = perPersonKcal ? ` · ${perPersonKcal} kcal/người` : "";

      const descText =
        missingNames.length > 0 && matchedCount > 0
          ? `Cần thêm: ${missingNames.slice(0, 4).join(", ")}${missingNames.length > 4 ? "..." : ""}`
          : `Nguyên liệu: ${ingredientNames.slice(0, 4).join(", ")}${ingredientNames.length > 4 ? "..." : ""}`;

      return `
        <div class="recipe-list-card" data-id="${esc(recipe.id || "")}" style="cursor: pointer;">
          <div>
            <div class="all-recipe-badges">
              <span class="tag">${esc((recipe.recipe_type || "Món ăn").toUpperCase())}</span>
              <span class="recipe-stock-pill ${stockClass}">${esc(stockLabel)}</span>
            </div>
            <h3>${esc(recipe.name || "Món ăn")}</h3>
            <p class="desc">${esc(descText)}</p>
            <div class="meta" style="display: flex; align-items: center; gap: 6px; margin-top: 6px;">
              <span>${recipe.cook_time_minutes || 0} phút · ${defaultServings} người ăn${kcalText}</span>
            </div>
          </div>
          <div class="all-recipe-right">
            <button type="button" class="btn-fav-recipe ${favSet.has(recipe.id) ? "active" : ""}" data-fav-id="${esc(recipe.id || "")}" aria-label="Lưu món yêu thích" title="Lưu món yêu thích">${favSet.has(recipe.id) ? "♥" : "♡"}</button>
            <span class="arrow">❯</span>
          </div>
        </div>
      `;
    })
    .join("");
}

let pawStampTimer = null;
function triggerPawStampAnimation() {
  const overlay = $("paw-stamp-overlay");
  if (!overlay) return;
  overlay.classList.remove("active");
  void overlay.offsetWidth;
  overlay.classList.add("active");
  if (pawStampTimer) clearTimeout(pawStampTimer);
  pawStampTimer = setTimeout(() => {
    overlay.classList.remove("active");
  }, 950);
}

let continuousAlarmTimer = null;

function stopContinuousCookingAlarm() {
  if (continuousAlarmTimer) {
    clearInterval(continuousAlarmTimer);
    continuousAlarmTimer = null;
  }
  if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
    try {
      navigator.vibrate(0);
    } catch {}
  }
  const stopBtn = $("cook-alarm-stop-btn");
  if (stopBtn) stopBtn.style.display = "none";
}

if (typeof window !== "undefined") {
  window.addEventListener("miaucook:stop-alarm", stopContinuousCookingAlarm);
}

function startContinuousCookingAlarm(recipeName, label) {
  stopContinuousCookingAlarm();
  const stopBtn = $("cook-alarm-stop-btn");
  if (stopBtn) {
    stopBtn.style.display = "block";
    stopBtn.onclick = () => stopContinuousCookingAlarm();
  }

  const ringOnce = () => {
    playMiauSound();
    triggerVibration([500, 250, 500, 250, 700]);
  };
  ringOnce();
  triggerCookingAlarm(label || recipeName || "Món ăn");
  continuousAlarmTimer = setInterval(ringOnce, 2400);

  showLocalPopupNotification({
    title: "MiauCook - Hết giờ nấu!",
    body: `${recipeName || "Món ăn"} đã hết thời gian hẹn giờ. Chạm để kiểm tra ngay!`,
    tag: `cook-alarm-${Date.now()}`,
    dedupe: false,
    requireInteraction: true,
    vibrate: [500, 250, 500, 250, 700],
  }).catch(() => {});
}

export function stopActiveCookingTimer(state) {
  stopContinuousCookingAlarm();
  if (state.activeTimer) {
    state.activeTimer.stop();
    state.activeTimer = null;
  }
  state.timerLabel = "";
}

function updateTimerControlsUI(state) {
  const box = $("cook-timer-box");
  if (!box || !state.activeTimer) return;
  const st = state.activeTimer.getState();
  const clockEl = $("cook-timer-clock");
  const toggleBtn = $("cook-timer-toggle");
  if (clockEl) clockEl.textContent = st.formattedTime;
  if (toggleBtn) {
    if (st.isFinished) toggleBtn.textContent = "Chạy lại";
    else if (st.isRunning) toggleBtn.textContent = "Tạm dừng";
    else if (st.isPaused) toggleBtn.textContent = "Tiếp tục";
    else toggleBtn.textContent = "Bắt đầu";
  }
}

function formatMmSs(totalSec) {
  const s = Math.max(0, Math.round(Number(totalSec) || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
}

function updateCircularTimerVisual(totalSeconds, remainingSeconds, maxDragMin = 60) {
  const clockEl = $("cook-popup-clock");
  const progressEl = $("cook-circular-progress");
  const lapEl = $("cook-circular-progress-lap");
  const knobEl = $("cook-circular-knob");
  const wrapEl = $("cook-circular-wrap");
  if (clockEl) clockEl.textContent = formatMmSs(remainingSeconds);

  const r = 88;
  const circumference = 2 * Math.PI * r;
  const maxTurnSec = maxDragMin * 60;
  const modSec = remainingSeconds % maxTurnSec;
  const minsRatio =
    remainingSeconds > 0 && modSec === 0
      ? 1
      : Math.min(1, Math.max(0, modSec / maxTurnSec));

  const completedTurns = Math.floor(Math.max(0, remainingSeconds - 1) / maxTurnSec);
  const baseRatio = remainingSeconds >= maxTurnSec ? 1 : minsRatio;

  if (progressEl) {
    progressEl.style.strokeDasharray = `${circumference}`;
    progressEl.style.strokeDashoffset = `${circumference * (1 - baseRatio)}`;
    progressEl.style.stroke = completedTurns >= 2 ? "#1b5e20" : "#43a047";
  }

  if (lapEl) {
    lapEl.style.strokeDasharray = `${circumference}`;
    if (completedTurns >= 1) {
      lapEl.style.opacity = "1";
      lapEl.style.stroke = completedTurns >= 2 ? "#0d3b13" : "#1b5e20";
      lapEl.style.strokeDashoffset = `${circumference * (1 - minsRatio)}`;
    } else {
      lapEl.style.opacity = "0";
      lapEl.style.strokeDashoffset = `${circumference}`;
    }
  }

  if (knobEl && wrapEl) {
    const angleRad = minsRatio * 2 * Math.PI - Math.PI / 2;
    const cx = 105;
    const cy = 105;
    const knobRadius = 84;
    const x = cx + knobRadius * Math.cos(angleRad);
    const y = cy + knobRadius * Math.sin(angleRad);
    knobEl.style.left = `${x}px`;
    knobEl.style.top = `${y}px`;
    knobEl.setAttribute("aria-valuenow", String(Math.max(1, Math.round(remainingSeconds / 60))));
  }
}

function bindCircularCookingTimer(state, defaultMinutes = 5, recipeName = "") {
  let configuredMinutes = Math.max(1, Math.min(180, Math.round(Number(defaultMinutes) || 5)));
  const manualInput = $("cook-manual-minutes");
  const toggleBtn = $("cook-popup-timer-toggle");
  const resetBtn = $("cook-popup-timer-reset");
  const applyBtn = $("cook-manual-apply");
  const wrapEl = $("cook-circular-wrap");
  const knobEl = $("cook-circular-knob");

  if (manualInput) manualInput.value = String(configuredMinutes);

  const syncPopupToggleBtn = () => {
    if (!toggleBtn) return;
    if (!state.activeTimer) {
      toggleBtn.textContent = "Bắt đầu";
      return;
    }
    const st = state.activeTimer.getState();
    if (st.isFinished) toggleBtn.textContent = "Chạy lại";
    else if (st.isRunning) toggleBtn.textContent = "Tạm dừng";
    else if (st.isPaused) toggleBtn.textContent = "Tiếp tục";
    else toggleBtn.textContent = "Bắt đầu";
  };

  const setTimerMinutes = (mins, autoStart = false) => {
    configuredMinutes = Math.max(1, Math.min(180, Math.round(Number(mins) || 1)));
    if (manualInput) manualInput.value = String(configuredMinutes);
    stopActiveCookingTimer(state);
    state.timerLabel = `Hẹn giờ ${configuredMinutes} phút`;
    const totalSec = configuredMinutes * 60;
    updateCircularTimerVisual(totalSec, totalSec);

    state.activeTimer = createCookingTimer(totalSec, {
      onTick: (rem) => {
        updateCircularTimerVisual(totalSec, rem);
        if (rem > 0) playTimerTickSound();
      },
      onStateChange: syncPopupToggleBtn,
      onFinish: () => {
        updateCircularTimerVisual(totalSec, 0);
        syncPopupToggleBtn();
        startContinuousCookingAlarm(recipeName, state.timerLabel);
      },
    });
    syncPopupToggleBtn();
    if (autoStart) {
      unlockAlarmAudio();
      state.activeTimer.start();
    }
  };

  setTimerMinutes(configuredMinutes, false);

  if (toggleBtn) {
    toggleBtn.onclick = () => {
      stopContinuousCookingAlarm();
      if (!state.activeTimer) setTimerMinutes(configuredMinutes, false);
      const st = state.activeTimer.getState();
      unlockAlarmAudio();
      requestExpiryNotificationPermission().catch(() => {});
      if (st.isRunning) state.activeTimer.pause();
      else if (st.isPaused) state.activeTimer.resume();
      else {
        state.activeTimer.reset();
        state.activeTimer.start();
      }
      syncPopupToggleBtn();
    };
  }

  if (resetBtn) {
    resetBtn.onclick = () => {
      setTimerMinutes(configuredMinutes, false);
    };
  }

  if (applyBtn && manualInput) {
    applyBtn.onclick = () => {
      setTimerMinutes(manualInput.value, false);
    };
    manualInput.onkeydown = (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        setTimerMinutes(manualInput.value, false);
        manualInput.blur();
      }
    };
  }

  if (wrapEl && knobEl) {
    let dragging = false;
    let prevDeg = null;
    let turns = Math.floor(Math.max(0, configuredMinutes - 1) / 60);
    const updateFromPointer = (clientX, clientY) => {
      const rect = wrapEl.getBoundingClientRect();
      const dx = clientX - (rect.left + rect.width / 2);
      const dy = clientY - (rect.top + rect.height / 2);
      let deg = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
      if (deg < 0) deg += 360;

      if (prevDeg !== null) {
        if (prevDeg > 270 && deg < 90) {
          turns = Math.min(2, turns + 1);
        } else if (prevDeg < 90 && deg > 270) {
          turns = Math.max(0, turns - 1);
        }
      }
      prevDeg = deg;

      const stepInTurn = Math.round((deg / 360) * 60);
      const mins = Math.max(1, Math.min(180, turns * 60 + stepInTurn));
      if (mins !== configuredMinutes) {
        playTimerTickSound();
      }
      setTimerMinutes(mins, false);
    };

    knobEl.onpointerdown = (e) => {
      dragging = true;
      turns = Math.floor(Math.max(0, configuredMinutes - 1) / 60);
      prevDeg = ((configuredMinutes % 60) / 60) * 360;
      knobEl.setPointerCapture?.(e.pointerId);
      updateFromPointer(e.clientX, e.clientY);
    };
    wrapEl.onpointermove = (e) => {
      if (!dragging) return;
      updateFromPointer(e.clientX, e.clientY);
    };
    const stopDrag = () => {
      dragging = false;
      prevDeg = null;
    };
    wrapEl.onpointerup = stopDrag;
    wrapEl.onpointercancel = stopDrag;
  }

  return setTimerMinutes;
}

function openCookingModePopup(recipe, guide, state) {
  const modal = $("cooking-mode-modal");
  if (!modal || !recipe) return;

  const titleEl = $("cook-popup-title");
  if (titleEl) titleEl.textContent = recipe.name;

  const ytWrap = $("cook-popup-youtube-wrap");
  if (ytWrap) {
    ytWrap.innerHTML = renderYouTubeGuideLink(recipe, guide);
  }

  const defaultMins = Math.max(1, Math.min(60, Math.round(Number(recipe.cook_time_minutes) || 10)));
  const setTimerMinutes = bindCircularCookingTimer(state, defaultMins, recipe.name);

  const stepsEl = $("cook-popup-steps");
  if (stepsEl) {
    const stepsHtml =
      guide && guide.steps
        ? guide.steps
            .map((s) => {
              const timeMatch = String(s.content || "").match(/(\d+)(?:\s*-\s*(\d+))?\s*phút/i);
              const stepMin = timeMatch ? Number(timeMatch[2] || timeMatch[1]) : null;
              const timerBtn = stepMin
                ? `<button type="button" class="btn-step-timer" data-popup-step-min="${stepMin}">Đặt ${stepMin} phút</button>`
                : "";
              return `
                <div class="step-item">
                  <div class="step-num">${s.step}</div>
                  <div class="step-content">
                    <h4>Bước ${s.step}: ${esc(s.title)}</h4>
                    <p>${esc(s.content)}</p>
                    ${timerBtn}
                  </div>
                </div>`;
            })
            .join("")
        : "<p>Chưa có hướng dẫn chi tiết cho món này.</p>";
    const tipHtml =
      guide && guide.tips
        ? `<div class="spice-note" style="background:#FFF8E1;padding:10px 12px;border-radius:10px;margin-top:10px;font-size:13px;"><strong>Mẹo:</strong> ${esc(guide.tips)}</div>`
        : "";
    stepsEl.innerHTML = stepsHtml + tipHtml;
    stepsEl.onclick = (e) => {
      const btn = e.target.closest("[data-popup-step-min]");
      if (!btn) return;
      setTimerMinutes(Number(btn.dataset.popupStepMin), true);
    };
  }

  const closePopup = () => {
    stopContinuousCookingAlarm();
    modal.classList.remove("open");
    modal.setAttribute("aria-hidden", "true");
  };
  const closeBtn = $("cook-popup-close");
  if (closeBtn) closeBtn.onclick = closePopup;
  modal.onclick = (e) => {
    if (e.target === modal) closePopup();
  };

  const completeBtn = $("cook-popup-complete");
  if (completeBtn) {
    completeBtn.onclick = () => {
      closePopup();
      completeCookingSession(state);
    };
  }

  modal.classList.add("open");
  modal.setAttribute("aria-hidden", "false");
}

function startStepTimer(minutes, label, state) {
  stopActiveCookingTimer(state);
  const safeMin = Math.max(1, Math.round(Number(minutes) || 5));
  state.timerLabel = label || `Bấm giờ ${safeMin} phút`;
  unlockAlarmAudio();

  state.activeTimer = createCookingTimer(safeMin * 60, {
    onTick: (_rem, formatted) => {
      const clockEl = $("cook-timer-clock");
      if (clockEl) clockEl.textContent = formatted;
    },
    onStateChange: () => {
      updateTimerControlsUI(state);
    },
    onFinish: () => {
      const labelEl = $("cook-timer-label");
      if (labelEl) labelEl.textContent = `Đã hết giờ (${state.timerLabel})!`;
      updateTimerControlsUI(state);
      triggerCookingAlarm(state.timerLabel);
    },
  });

  renderRecipeDetail(state);
  state.activeTimer.start();
}

export function openRecipe(recipeId, state, backScreen = "recipes-screen") {
  const recipe = state.recipes.find((r) => r.id === recipeId);
  if (!recipe) return;
  stopActiveCookingTimer(state);
  const slotCtx = getCurrentSlotContext();
  const defaultServings =
    getServingsForMealSlot(slotCtx.slot) || recipe.base_portion || 2;
  state.currentRecipeId = recipeId;
  state.recipeBackScreen = backScreen || "recipes-screen";
  state.servings = defaultServings;
  state.cookMode = false;
  state.usageMode = "recipe";
  state.customUsage = {};
  state.ingredientSwaps = {};
  state.addedMissingFeedback = false;
  renderRecipeDetail(state);
  window.showScreen("recipe-detail-screen");
}

function getEffectiveRecipeRows(recipe, fridgeItemsList, state) {
  const servings = Number(state.servings) || recipe.base_portion || 2;
  return (recipe.ingredients_required || []).map((req) => {
    const origInfo = state.catalog.find((i) => i.id === req.ingredient_id);
    const origName = origInfo ? origInfo.name : req.ingredient_id;
    const swappedId = state.ingredientSwaps[req.ingredient_id] || null;
    const effectiveId = swappedId || req.ingredient_id;
    const info = state.catalog.find((i) => i.id === effectiveId) || origInfo;
    const ingName = info ? info.name : effectiveId;
    const unit = info ? info.default_unit : req.unit || "";

    let scaledRequired = req.amount;
    try {
      scaledRequired = round2(scaleAmount(req.amount, recipe, servings));
    } catch {
      scaledRequired = round2(req.amount);
    }
    if (COUNTABLE_UNITS.includes(String(unit || "").trim().toLowerCase())) {
      scaledRequired = Math.max(1, Math.round(scaledRequired));
    }

    const matchedItems = fridgeItemsList.filter((item) => {
      if (item.remaining_days < 0) return false;
      if (item.ingredient_id === effectiveId) return true;
      const itemNorm = item.name.toLowerCase().trim();
      const targetNorm = ingName.toLowerCase().trim();
      if (itemNorm === targetNorm) return true;
      if (itemNorm.includes("đậu phụ") && targetNorm.includes("đậu hũ")) return true;
      if (itemNorm.includes("đậu hũ") && targetNorm.includes("đậu phụ")) return true;
      if (itemNorm.includes("trứng") && targetNorm.includes("trứng")) return true;
      return false;
    });

    let availableAmount = 0;
    let minRemainingDays = null;
    matchedItems.forEach((item) => {
      const converted = info
        ? convertToDefaultUnitApprox(info, item.amount, item.unit)
        : Number(item.amount) || 0;
      availableAmount += converted;
      if (minRemainingDays === null || item.remaining_days < minRemainingDays) {
        minRemainingDays = item.remaining_days;
      }
    });

    const roundedAvail = round2(availableAmount);
    const isEnough = matchedItems.length > 0 && roundedAvail >= scaledRequired;
    const isPartial =
      matchedItems.length > 0 &&
      roundedAvail > 0 &&
      roundedAvail < scaledRequired;
    const substitutes =
      !isEnough && !swappedId
        ? getIngredientSubstitutes(
            req.ingredient_id,
            state.catalog,
            fridgeItemsList,
          )
        : [];

    const rawPlanned =
      state.customUsage[effectiveId] !== undefined
        ? state.customUsage[effectiveId]
        : state.usageMode === "fridge"
          ? Math.min(scaledRequired, roundedAvail)
          : scaledRequired;

    const planned =
      state.usageMode === "fridge"
        ? Math.min(roundedAvail, Math.max(0, round2(rawPlanned)))
        : Math.max(0, round2(rawPlanned));

    return {
      id: effectiveId,
      origId: req.ingredient_id,
      origName,
      isSwapped: Boolean(swappedId),
      name: ingName,
      unit,
      required: scaledRequired,
      available: roundedAvail,
      planned,
      inFridge: matchedItems.length > 0,
      isEnough,
      isPartial,
      remaining_days: minRemainingDays,
      substitutes,
    };
  });
}

export function renderRecipeDetail(state) {
  const box = $("recipe-detail-content");
  const recipe = state.recipes.find((r) => r.id === state.currentRecipeId);
  if (!recipe) {
    box.innerHTML = "<p>Không tìm thấy món ăn.</p>";
    return;
  }

  const guide =
    state.instructions.find((g) => g.recipe_id === recipe.id) || null;
  const fridgeItemsList = listFridgeItems();
  const rows = getEffectiveRecipeRows(recipe, fridgeItemsList, state);

  const missingRows = rows.filter((r) => !r.isEnough);
  const enoughCount = rows.length - missingRows.length;
  const matchSum = rows.reduce((sum, r) => {
    if (r.isEnough) return sum + 1;
    if (r.required > 0 && r.available > 0)
      return sum + Math.min(1, r.available / r.required);
    return sum;
  }, 0);
  const matchPct =
    rows.length > 0 ? Math.round((matchSum / rows.length) * 100) : 0;
  const progressPct = matchPct;
  const canStartCook = matchPct >= 50;

  const ingredientRows = rows
    .map((r) => {
      const icon = r.isEnough
        ? '<span class="ing-status-icon ok">✓</span>'
        : r.isPartial
          ? '<span class="ing-status-icon partial">!</span>'
          : '<span class="ing-status-icon missing">✕</span>';

      let rightText;
      if (r.isEnough) {
        rightText = `<span class="ing-badge ok">${expiryText(r.remaining_days) || "Đủ"}</span>`;
      } else if (r.isPartial) {
        const missingAmt = round2(r.required - r.available);
        rightText = `<span class="ing-badge partial">Thiếu ${missingAmt} ${esc(r.unit)}</span>`;
      } else {
        rightText = '<span class="ing-badge missing">Chưa có</span>';
      }

      let subHtml = "";
      if (r.isSwapped) {
        subHtml = `<div class="sub-hint">Thay cho <strong>${esc(r.origName)}</strong> <button type="button" class="btn-undo-swap" data-act="undo-swap" data-orig="${esc(r.origId)}">Hoàn tác</button></div>`;
      } else if (r.substitutes.length > 0) {
        subHtml = `<div class="sub-hint">Thay thế: ${r.substitutes.map((s) => `<button type="button" class="sub-badge sub-swap-btn ${s.inFridge ? "in-fridge" : ""}" data-act="swap-ing" data-orig="${esc(r.origId)}" data-sub="${esc(s.id)}">${esc(s.name)}${s.inFridge ? " (có sẵn)" : ""}</button>`).join("")}</div>`;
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
    })
    .join("");

  const usageRowsHtml = rows
    .map((r) => {
      const isFridgeMode = state.usageMode === "fridge";
      const emptyInFridge = isFridgeMode && r.available <= 0;
      const minusDisabled = r.planned <= 0 ? "disabled" : "";
      const plusDisabled =
        isFridgeMode && r.planned >= r.available ? "disabled" : "";

      return `
        <div class="usage-row">
          <span>${esc(r.name)} <small style="color:#6b7c70;">(có ${r.available} ${esc(r.unit)})</small></span>
          ${
            emptyInFridge
              ? '<span style="font-size:12px;color:#b3261e;font-weight:600;">Không có trong tủ</span>'
              : `<div class="qty-stepper">
                <button type="button" class="qty-btn" data-act="qty-minus" data-ing="${esc(r.id)}" data-unit="${esc(r.unit)}" ${minusDisabled}>−</button>
                <span class="qty-val">${r.planned} ${esc(r.unit)}</span>
                <button type="button" class="qty-btn" data-act="qty-plus" data-ing="${esc(r.id)}" data-unit="${esc(r.unit)}" ${plusDisabled}>+</button>
              </div>`
          }
        </div>`;
    })
    .join("");

  const steps =
    guide && guide.steps
      ? guide.steps
          .map((s) => {
            const timeMatch = String(s.content || "").match(
              /(\d+)(?:\s*-\s*(\d+))?\s*phút/i,
            );
            const stepMin = timeMatch
              ? Number(timeMatch[2] || timeMatch[1])
              : null;
            const timerBtnHtml =
              state.cookMode && stepMin
                ? `<button type="button" class="btn-step-timer" data-act="step-timer" data-min="${stepMin}" data-label="Bước ${s.step}: ${esc(s.title)} (${stepMin} phút)">Bấm giờ ${stepMin} phút</button>`
                : "";

            return `
        <div class="step-item">
          <div class="step-num">${s.step}</div>
          <div class="step-content">
            <h4>Bước ${s.step}: ${esc(s.title)}</h4>
            <p>${esc(s.content)}</p>
            ${timerBtnHtml}
          </div>
        </div>`;
          })
          .join("")
      : "<p>Chưa có hướng dẫn chi tiết cho món này.</p>";

  const activeServings = Number(state.servings) || recipe.base_portion || 2;
  const perPersonKcal = recipe.nutrition_per_portion?.calories
    ? Math.round(recipe.nutrition_per_portion.calories)
    : 0;
  const totalDishKcal = perPersonKcal ? perPersonKcal * activeServings : 0;

  const isFavDetail = getFavoriteRecipeIds().includes(recipe.id);

  box.innerHTML = `
        ${guide && guide.image_url ? `<img src="${esc(guide.image_url)}" alt="${esc(recipe.name)}" loading="lazy" style="width:100%;height:180px;object-fit:cover;border-radius:16px;margin-bottom:16px;">` : ""}

        <div class="recipe-hero-box" style="background: #E8F5E9; padding: 18px; border-radius: 18px; margin-bottom: 16px;">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
            <span class="hero-tag" style="font-size: 12px; color: #2E7D32; font-weight: bold;">TỪ TỦ LẠNH ĐẾN BÀN ĂN</span>
            <button type="button" class="btn-fav-recipe detail ${isFavDetail ? "active" : ""}" data-fav-id="${esc(recipe.id)}" aria-label="Lưu món yêu thích" title="Lưu món yêu thích">${isFavDetail ? "♥" : "♡"}</button>
          </div>
          <div class="hero-title-row">
            <h1 style="margin: 6px 0; font-size: 22px; color: #1B5E20; flex:1; min-width:0;">${esc(recipe.name)}</h1>
            <div class="qty-stepper" style="background:#fff; padding:3px 9px; border-radius:999px; border:1px solid #c8e6c9; flex-shrink:0;">
              <button type="button" class="qty-btn" data-act="servings-minus" ${state.servings <= 1 ? "disabled" : ""} style="width:22px;height:22px;">−</button>
              <span class="qty-val" style="min-width:auto;font-size:12px;">${state.servings} người</span>
              <button type="button" class="qty-btn" data-act="servings-plus" style="width:22px;height:22px;">+</button>
            </div>
          </div>

          <div class="hero-meta-grid">
            <div class="hero-meta-pill">
              <span class="hero-meta-k">Thời gian</span>
              <strong class="hero-meta-v">${recipe.cook_time_minutes} phút</strong>
            </div>
            ${perPersonKcal ? `
            <div class="hero-meta-pill">
              <span class="hero-meta-k">Năng lượng</span>
              <strong class="hero-meta-v">${perPersonKcal} kcal/người</strong>
              ${activeServings > 1 ? `<span class="hero-meta-sub">Cả món ${totalDishKcal} ÷ ${activeServings}</span>` : ""}
            </div>` : ""}
            ${guide && guide.difficulty ? `
            <div class="hero-meta-pill">
              <span class="hero-meta-k">Độ khó</span>
              <strong class="hero-meta-v">${esc(guide.difficulty)}</strong>
            </div>` : ""}
          </div>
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

        ${
          missingRows.length > 0
            ? `
        <div class="missing-box">
          <div class="missing-box-title">Nguyên liệu còn thiếu (${missingRows.length})</div>
          <div class="missing-box-items">${missingRows.map((m) => `${esc(m.name)} (${round2(m.required - m.available)} ${esc(m.unit)})`).join(", ")}</div>
          <div style="display:flex; flex-direction:column; gap:8px;">
            <button type="button" class="btn-find-ing" data-act="add-to-shopping">
              ${state.addedMissingFeedback ? "✓ Đã thêm vào Danh sách đi chợ" : "+ Thêm vào danh sách đi chợ"}
            </button>
            <button type="button" class="btn-find-ing" style="background:#fff;color:#1b6b3a;border:1px solid #1b6b3a;" data-act="find-store" data-missing="${esc(missingRows.map((m) => m.name).join(", "))}">
              Tìm nơi mua gần nhất
            </button>
          </div>
        </div>`
            : ""
        }

        <div class="cook-prep-box">
          <div style="font-size: 13px; font-weight: 700; color: #1B5E20; margin-bottom: 8px;">Chọn lượng nguyên liệu sẽ dùng khi nấu</div>
          <div class="cook-mode-tabs">
            <button type="button" class="cook-mode-btn ${state.usageMode === "recipe" ? "active" : ""}" data-act="mode-recipe">Theo công thức</button>
            <button type="button" class="cook-mode-btn ${state.usageMode === "fridge" ? "active" : ""}" data-act="mode-fridge">Theo tủ lạnh có</button>
          </div>
          ${usageRowsHtml}
        </div>

        <button type="button" class="btn-start-cook" data-act="start-cook" ${canStartCook ? "" : "disabled"}>Bắt đầu nấu</button>
        ${!canStartCook ? `<div class="cook-lock-note">Cần tối thiểu 50% nguyên liệu trong tủ để bắt đầu nấu (hiện tại: ${matchPct}%). Hãy tìm mua thêm hoặc chọn nguyên liệu thay thế.</div>` : ""}

        ${guide && guide.seasonings && guide.seasonings.length > 0 ? `<div class="spice-note" style="margin-bottom: 12px; font-size: 13px; color: #555; display:flex; flex-wrap:wrap; align-items:center; gap:5px;"><strong>Gia vị:</strong> ${guide.seasonings.map(s => `<span class="seasoning-chip">${esc(s)}</span>`).join("")}</div>` : ""}

        <div class="detail-section-header" style="margin-bottom: 10px;">
          <h3 style="margin: 0; font-size: 16px;">Cách làm</h3>
        </div>
        <div style="background: #fff; border-radius: 12px; padding: 12px; box-shadow: 0 1px 3px rgba(0,0,0,0.05); margin-bottom: 16px;">
          ${steps}
        </div>

        ${guide && guide.tips ? `<div class="spice-note" style="background: #FFF8E1; padding: 10px 14px; border-radius: 8px; margin-bottom: 16px; font-size: 13px;"><strong>Mẹo:</strong> <span>${esc(guide.tips)}</span></div>` : ""}

        ${renderYouTubeGuideLink(recipe, guide)}

        ${state.cookMode ? `<button type="button" class="btn-complete-cook" data-act="complete-cook">Hoàn thành món ăn</button>` : ""}

        <button class="btn-submit" type="button" data-act="home" style="width: 100%; padding: 12px; background: #1B6B3A; color: #fff; border: none; border-radius: 12px; font-weight: bold; cursor: pointer; margin-top: 12px;">Về tủ lạnh</button>
    `;
}

function formatConciseMissingSummary(missingText) {
  const raw = String(missingText || "").trim();
  if (!raw) return "Chọn điểm bán gần bạn trên Google Maps:";
  const names = raw
    .split(",")
    .map((part) => part.replace(/\s*\([^)]*\)/g, "").trim())
    .filter(Boolean);
  if (names.length === 0) return "Chọn điểm bán gần bạn trên Google Maps:";
  if (names.length <= 3) return `Cần mua: ${names.join(", ")}`;
  return `Cần mua ${names.length} món: ${names.slice(0, 3).join(", ")} (+${names.length - 3} món)`;
}

export function openLocationModal(missingText) {
  const modal = $("location-modal");
  const desc = $("location-missing-desc");
  const gpsStatus = $("location-gps-status");
  const grid = $("location-store-grid");
  if (!modal || !grid) return;

  if (desc) {
    desc.textContent = formatConciseMissingSummary(missingText);
  }

  const presets = [
    STORE_PRESETS.BACH_HOA_XANH,
    STORE_PRESETS.MARKET,
    STORE_PRESETS.SUPERMARKET,
    STORE_PRESETS.WINMART,
  ];

  grid.innerHTML = presets
    .map(
      (p) => `
        <button type="button" class="store-btn" data-store="${esc(p.id)}">
          <span>${esc(p.icon || "")}</span> <span>${esc(p.name)}</span>
        </button>
    `,
    )
    .join("");

  modal.classList.add("open");
  modal.setAttribute("aria-hidden", "false");

  if (gpsStatus) {
    if (!isGeolocationSupported()) {
      gpsStatus.textContent = "Chưa hỗ trợ GPS — chọn cửa hàng bên dưới.";
    } else if (cachedCoords) {
      gpsStatus.textContent = "Đã có vị trí GPS — chọn cửa hàng gần bạn.";
    } else {
      gpsStatus.textContent = "Đang lấy vị trí GPS...";
      requestUserLocation({
        enableHighAccuracy: false,
        timeout: 5000,
        maximumAge: 300000,
      })
        .then((coords) => {
          cachedCoords = coords;
          if (gpsStatus) {
            gpsStatus.textContent = "Đã có vị trí GPS — chọn cửa hàng gần bạn.";
          }
        })
        .catch(() => {
          if (gpsStatus) {
            gpsStatus.textContent = "Chưa bật vị trí — bấm cửa hàng để tìm trên Maps.";
          }
        });
    }
  }
}

export function closeLocationModal() {
  const modal = $("location-modal");
  if (!modal) return;
  modal.classList.remove("open");
  modal.setAttribute("aria-hidden", "true");
}

export function handleStoreClick(storeId) {
  const url = getStoreSearchUrl(storeId, cachedCoords);
  openMapsUrl(url);
}

function getCurrentPlannedUsages(state) {
  const recipe = state.recipes.find((r) => r.id === state.currentRecipeId);
  if (!recipe) return [];
  return getEffectiveRecipeRows(recipe, listFridgeItems(), state).map((r) => ({
    ingredient_id: r.id,
    name: r.name,
    amount: r.planned,
    available: r.available,
    remaining_days: r.remaining_days,
  }));
}

function getStepDelta(unit) {
  const u = String(unit || "")
    .trim()
    .toLowerCase();
  if (u === "g" || u === "ml") return 50;
  if (u === "kg" || u === "l") return 0.5;
  return 1;
}

export function onDetailClick(e, state) {
  const btn = e.target.closest("[data-act]");
  if (!btn) return;
  const act = btn.dataset.act;

  if (act === "home") {
    stopActiveCookingTimer(state);
    return window.showScreen("dashboard-screen");
  }
  if (act === "find-store") return openLocationModal(btn.dataset.missing || "");

  if (act === "add-to-shopping") {
    const recipe = state.recipes.find((r) => r.id === state.currentRecipeId);
    if (!recipe) return;
    const rows = getEffectiveRecipeRows(recipe, listFridgeItems(), state);
    const missingPayload = rows
      .filter((r) => !r.isEnough)
      .map((r) => ({
        ingredient_id: r.id,
        missing_amount: Math.max(0, round2(r.required - r.available)),
      }))
      .filter((m) => m.missing_amount > 0);
    addMissingIngredientsFromRecipe(
      { ...recipe, missing_ingredients: missingPayload },
      state.catalog,
    );
    state.addedMissingFeedback = true;
    return renderRecipeDetail(state);
  }

  if (act === "servings-plus" || act === "servings-minus") {
    const delta = act === "servings-plus" ? 1 : -1;
    state.servings = Math.max(
      1,
      Math.min(20, (Number(state.servings) || 2) + delta),
    );
    state.customUsage = {};
    state.addedMissingFeedback = false;
    return renderRecipeDetail(state);
  }

  if (act === "swap-ing") {
    state.ingredientSwaps[btn.dataset.orig] = btn.dataset.sub;
    delete state.customUsage[btn.dataset.orig];
    delete state.customUsage[btn.dataset.sub];
    state.addedMissingFeedback = false;
    return renderRecipeDetail(state);
  }
  if (act === "undo-swap") {
    const prevSub = state.ingredientSwaps[btn.dataset.orig];
    if (prevSub) delete state.customUsage[prevSub];
    delete state.ingredientSwaps[btn.dataset.orig];
    state.addedMissingFeedback = false;
    return renderRecipeDetail(state);
  }

  if (act === "mode-recipe") {
    state.usageMode = "recipe";
    state.customUsage = {};
    return renderRecipeDetail(state);
  }
  if (act === "mode-fridge") {
    state.usageMode = "fridge";
    state.customUsage = {};
    return renderRecipeDetail(state);
  }
  if (act === "qty-plus" || act === "qty-minus") {
    const ingId = btn.dataset.ing;
    const delta =
      getStepDelta(btn.dataset.unit) * (act === "qty-plus" ? 1 : -1);
    const row = getCurrentPlannedUsages(state).find(
      (u) => u.ingredient_id === ingId,
    );
    const current = row ? row.amount : 0;
    let nextVal = Math.max(0, round2(current + delta));
    if (state.usageMode === "fridge" && row) {
      nextVal = Math.min(row.available, nextVal);
    }
    state.customUsage[ingId] = nextVal;
    return renderRecipeDetail(state);
  }
  if (act === "start-cook") {
    const recipe = state.recipes.find((r) => r.id === state.currentRecipeId);
    const rows = recipe
      ? getEffectiveRecipeRows(recipe, listFridgeItems(), state)
      : [];
    const matchSum = rows.reduce((sum, r) => {
      if (r.isEnough) return sum + 1;
      if (r.required > 0 && r.available > 0)
        return sum + Math.min(1, r.available / r.required);
      return sum;
    }, 0);
    const matchPct =
      rows.length > 0 ? Math.round((matchSum / rows.length) * 100) : 0;
    if (matchPct < 50) return;

    state.cookMode = true;
    renderRecipeDetail(state);
    triggerPawStampAnimation();
    const guide = state.instructions.find((g) => g.recipe_id === recipe?.id) || null;
    openCookingModePopup(recipe, guide, state);
    return;
  }
  if (act === "step-timer") {
    return startStepTimer(Number(btn.dataset.min), btn.dataset.label, state);
  }
  if (act === "timer-toggle" && state.activeTimer) {
    const st = state.activeTimer.getState();
    if (st.isRunning) state.activeTimer.pause();
    else if (st.isPaused) state.activeTimer.resume();
    else {
      state.activeTimer.reset();
      state.activeTimer.start();
    }
    return updateTimerControlsUI(state);
  }
  if (act === "timer-reset" && state.activeTimer) {
    state.activeTimer.reset();
    return updateTimerControlsUI(state);
  }
  if (act === "complete-cook") {
    completeCookingSession(state);
  }
}

function completeCookingSession(state) {
    let updatedCount = 0;
    let removedCount = 0;
    const recipe = state.recipes.find((r) => r.id === state.currentRecipeId);
    const usages = getCurrentPlannedUsages(state).filter((u) => u.amount > 0);
    try {
      const res = deductFridgeIngredients(usages, state.catalog);
      updatedCount = res.updatedCount;
      removedCount = res.removedCount;
      state.cookMode = false;
      state.customUsage = {};
      markMealSlotCooked(new Date());
    } catch (err) {
      console.error("Lỗi khi trừ nguyên liệu tủ lạnh:", err);
    }

    // Ghi nhận sự kiện nấu ăn vào activityLogService (phục vụ habitScoring & weeklyReportService)
    if (recipe) {
      try {
        const matchedSugg = (state.lastSuggestions || []).find(
          (s) => s.recipe_id === recipe.id,
        );
        const urgentIds = usages
          .filter((u) => u.remaining_days !== null && u.remaining_days <= 2)
          .map((u) => u.ingredient_id);
        logCookEvent({
          recipe_id: recipe.id,
          weatherCategory: state.weather?.tag || null,
          from_suggestion: Boolean(matchedSugg),
          urgent_ingredient_ids: urgentIds,
        });
      } catch (err) {
        console.warn("Không thể ghi log nấu ăn:", err);
      }
    }

    stopActiveCookingTimer(state);
    state.cookMode = false;
    renderDashboard(state);

    const totalAffected = updatedCount + removedCount;
    const msg =
      totalAffected > 0
        ? `Đã tự động cập nhật tủ lạnh (trừ ${updatedCount} món, dùng hết ${removedCount} món).`
        : "Món ăn đã hoàn tất! Chúc bạn có bữa ăn thật ngon miệng.";

    const completeModal = $("cook-complete-modal");
    const completeDesc = $("cook-complete-desc");
    if (completeModal) {
      if (completeDesc) completeDesc.textContent = msg;
      completeModal.classList.add("open");
      completeModal.style.display = "flex";
      completeModal.setAttribute("aria-hidden", "false");
    } else {
      alert(`Chúc bạn ăn ngon miệng!\n${msg}`);
      window.showScreen("dashboard-screen");
    }
}
