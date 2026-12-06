import { listFridgeItems, getFridgeGroupedByStatus, toUserFridgeMap } from '../services/fridgeService.js';
import { convertToDefaultUnitApprox } from '../services/unitService.js';
import { getUserSettings } from '../services/userSettingsService.js';
import { getActivityLogs } from '../services/activityLogService.js';
import { rankWithHabits } from '../services/habitScoring.js';
import { getRecipeSlots } from '../services/mealPlanService.js';
import { matchAndRankRecipes } from '../../js/algorithm.js';
import { getCurrentSlotContext } from './contextHelper.js';
import { $, esc, expiryText, COLORS } from './domUtils.js';

export function buildNormalizedFridgeMap(state) {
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

export function computeSuggestions(state) {
    try {
        const fridgeMap = buildNormalizedFridgeMap(state);
        if (!fridgeMap || Object.keys(fridgeMap).length === 0) {
            state.lastSuggestions = [];
            return [];
        }

        const userSettings = getUserSettings();
        const servings = Number(userSettings.default_servings) || 2;
        const slotCtx = getCurrentSlotContext();
        const weatherTag = state.weather?.tag || null;

        let results = [];
        if (typeof matchAndRankRecipes === 'function') {
            try {
                results = matchAndRankRecipes(fridgeMap, state.recipes, { servings }) || [];
            } catch (err) {
                console.warn('Thuật toán algorithm.js gặp lỗi, dùng fallback nội bộ:', err);
            }
        }

        if (!results || results.length === 0) {
            results = state.recipes.map(recipe => {
                const reqs = recipe.ingredients_required || [];
                let matchedCount = 0;
                reqs.forEach(req => {
                    if (fridgeMap[req.ingredient_id] && fridgeMap[req.ingredient_id].remaining_days >= 0) {
                        matchedCount++;
                    }
                });
                const matchRatio = reqs.length > 0 ? Math.round((matchedCount / reqs.length) * 100) : 0;
                return {
                    recipe_id: recipe.id,
                    recipe_name: recipe.name,
                    recipe_type: recipe.recipe_type,
                    match_ratio: matchRatio,
                    urgency_score: 0,
                    final_score: matchRatio * 0.6,
                    missing_count: Math.max(0, reqs.length - matchedCount),
                    missing_ingredients: []
                };
            });
        }

        const matchedOnly = results.filter(r => (r.match_ratio || 0) > 0);
        if (matchedOnly.length === 0) {
            state.lastSuggestions = [];
            return [];
        }

        // Kết hợp chấm điểm hành vi người dùng (khung giờ, độ gần đây, thời tiết)
        let habitRanked = matchedOnly;
        try {
            const cookLogs = getActivityLogs({ type: 'cook' });
            habitRanked = rankWithHabits(matchedOnly, {
                now: new Date(),
                weatherCategory: weatherTag,
                log: cookLogs
            });
        } catch (err) {
            console.warn('Không thể chạy rankWithHabits, giữ thứ tự algorithm.js:', err);
        }

        const enriched = habitRanked.map(item => {
            const recipe = state.recipes.find(r => r.id === item.recipe_id) || item.recipe || null;
            const urgentIds = [];
            (recipe?.ingredients_required || []).forEach(req => {
                const lot = fridgeMap[req.ingredient_id];
                if (lot && lot.remaining_days >= 0 && lot.remaining_days <= 2) {
                    urgentIds.push(req.ingredient_id);
                }
            });
            const matchesSlot = recipe ? getRecipeSlots(recipe).includes(slotCtx.slot) : false;
            const matchesWeather = Boolean(
                weatherTag && Array.isArray(recipe?.weather_tags) && recipe.weather_tags.includes(weatherTag)
            );
            return {
                ...item,
                recipe,
                urgent_ingredient_ids: urgentIds,
                matches_slot: matchesSlot,
                matches_weather: matchesWeather
            };
        });

        state.lastSuggestions = enriched;
        return enriched;
    } catch (err) {
        console.warn('Lỗi tính toán gợi ý:', err);
        state.lastSuggestions = [];
        return [];
    }
}

export function renderBanner(state) {
    const banner = $('today-banner');
    if (!banner) return;
    const suggestions = computeSuggestions(state);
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
    if ($('banner-title')) $('banner-title').textContent = recipe.name || 'Món ngon mỗi ngày';

    const fridgeMap = toUserFridgeMap(undefined, state.catalog);
    const matchedNames = [];
    (recipe.ingredients_required || []).forEach(req => {
        const ingInfo = state.catalog.find(i => i.id === req.ingredient_id);
        const ingName = ingInfo ? ingInfo.name : req.ingredient_id;
        if (fridgeMap[req.ingredient_id]) {
            if (!matchedNames.includes(ingName)) matchedNames.push(ingName);
        }
    });

    if ($('banner-desc')) {
        if (matchedNames.length > 0) {
            $('banner-desc').textContent = `Dùng ngay nguyên liệu: ${matchedNames.join(', ')}`;
        } else {
            $('banner-desc').textContent = top.match_ratio ? `Phù hợp ${top.match_ratio}% nguyên liệu trong tủ` : 'Gợi ý phù hợp nhất cho bạn';
        }
    }
}

export function renderDashboard(state) {
    const grouped = getFridgeGroupedByStatus();
    const items = listFridgeItems();

    if ($('stat-red')) $('stat-red').textContent = grouped.danger.length;
    if ($('stat-yellow')) $('stat-yellow').textContent = grouped.warning.length;
    if ($('stat-green')) $('stat-green').textContent = grouped.safe.length;

    const sub = cls => document.querySelector(`.stat-card.${cls} .sub`);
    if (sub('red')) sub('red').textContent = '≤ 2 ngày';
    if (sub('yellow')) sub('yellow').textContent = '3-5 ngày';
    if (sub('green')) sub('green').textContent = '> 5 ngày';

    if ($('fridge-summary')) {
        $('fridge-summary').textContent = `${grouped.total} nguyên liệu · ${grouped.danger.length} sắp hết hạn`;
    }

    const hasItems = grouped.total > 0;
    if ($('fridge-has-items')) $('fridge-has-items').style.display = hasItems ? 'block' : 'none';

    const emptyState = $('fridge-empty-state');
    if (emptyState) {
        emptyState.style.display = hasItems ? 'none' : 'flex';
    }

    if ($('ingredient-list')) {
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
    }

    renderBanner(state);
}
