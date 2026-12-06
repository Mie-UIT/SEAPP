import { listFridgeItems, getFridgeGroupedByStatus, toUserFridgeMap } from '../services/fridgeService.js';
import { convertToDefaultUnitApprox } from '../services/unitService.js';
import { matchAndRankRecipes } from '../js/algorithm.js';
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

export function renderBanner(state) {
    const banner = $('today-banner');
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

export function renderDashboard(state) {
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

    renderBanner(state);
}