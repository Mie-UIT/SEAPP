import { buildWeeklyReport, getReportHistory, computeStreak } from '../services/weeklyReportService.js';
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

    const urgentCount = Array.isArray(top.urgent_ingredient_ids) ? top.urgent_ingredient_ids.length : 0;
    const fridgeMap = toUserFridgeMap(undefined, state.catalog);
    const matchedNames = [];
    (recipe.ingredients_required || []).forEach(req => {
        const ingInfo = state.catalog.find(i => i.id === req.ingredient_id);
        const ingName = ingInfo ? ingInfo.name : req.ingredient_id;
        if (fridgeMap[req.ingredient_id] && !matchedNames.includes(ingName)) {
            matchedNames.push(ingName);
        }
    });

    if ($('banner-desc')) {
        if (urgentCount > 0) {
            $('banner-desc').textContent = `Dùng ${urgentCount} nguyên liệu sắp hết hạn`;
        } else if (matchedNames.length > 0) {
            $('banner-desc').textContent = `Dùng ngay nguyên liệu: ${matchedNames.join(', ')}`;
        } else {
            $('banner-desc').textContent = top.match_ratio ? `Phù hợp ${top.match_ratio}% nguyên liệu trong tủ` : 'Gợi ý phù hợp nhất cho bạn';
        }
    }
}

export function renderDashboard(state) {
    const grouped = getFridgeGroupedByStatus();
    const items = listFridgeItems();

    // Tách riêng nhóm đã quá hạn (remaining_days < 0) khỏi nhóm sắp hết hạn (0..2 ngày)
    const expiredItems = items.filter(it => Number(it.remaining_days) < 0);
    const dangerItems = items.filter(it => Number(it.remaining_days) >= 0 && Number(it.remaining_days) <= 2);
    const warningItems = grouped.warning || items.filter(it => Number(it.remaining_days) >= 3 && Number(it.remaining_days) <= 5);
    const safeItems = grouped.safe || items.filter(it => Number(it.remaining_days) > 5);

    if ($('stat-expired')) $('stat-expired').textContent = expiredItems.length;
    if ($('stat-red')) $('stat-red').textContent = dangerItems.length;
    if ($('stat-yellow')) $('stat-yellow').textContent = warningItems.length;
    if ($('stat-green')) $('stat-green').textContent = safeItems.length;

    const sub = cls => document.querySelector(`.stat-card.${cls} .sub`);
    if (sub('expired')) sub('expired').textContent = 'Cần bỏ';
    if (sub('red')) sub('red').textContent = '≤ 2 ngày';
    if (sub('yellow')) sub('yellow').textContent = '3-5 ngày';
    if (sub('green')) sub('green').textContent = '> 5 ngày';

    if ($('fridge-summary')) {
        const parts = [`${items.length} nguyên liệu`, `${dangerItems.length} sắp hết hạn`];
        if (expiredItems.length > 0) {
            parts.push(`${expiredItems.length} quá hạn`);
        }
        $('fridge-summary').textContent = parts.join(' · ');
    }

    const hasItems = items.length > 0;
    if ($('fridge-has-items')) $('fridge-has-items').style.display = hasItems ? 'block' : 'none';

    const emptyState = $('fridge-empty-state');
    if (emptyState) {
        emptyState.style.display = hasItems ? 'none' : 'flex';
    }

    // Sắp xếp nguyên liệu theo hạn gần nhất tăng dần
    const sortedItems = [...items].sort((a, b) => Number(a.remaining_days) - Number(b.remaining_days));

    if ($('ingredient-list')) {
        $('ingredient-list').innerHTML = sortedItems.map(item => {
            const isExpired = Number(item.remaining_days) < 0;
            const color = isExpired ? '#4A524D' : (COLORS[item.status] || '#1B6B3A');
            const badgeBg = isExpired ? '#EFEFEF' : `${color}15`;
            const badgeBorder = isExpired ? '#D5D8D6' : `${color}40`;

            return `
            <div class="ingredient-card" data-id="${esc(item.item_id)}" style="cursor: pointer;">
              <div class="ingredient-info">
                <div class="indicator" style="background-color: ${color};"></div>
                <div>
                  <h4>${esc(item.name)}</h4>
                  <p>${esc(item.amount)} ${esc(item.unit)}${item.is_leftover ? ' · Đồ ăn thừa' : ''}</p>
                </div>
              </div>
              <span class="badge-expiry" style="color: ${color}; background-color: ${badgeBg}; border: 1px solid ${badgeBorder};">
                ${expiryText(item.remaining_days)}
              </span>
            </div>
            `;
        }).join('');
    }

    renderBanner(state);
    renderDashboardSummaryWidget(state);
}
const MINI_OWL_WIDE = `
  <svg width="38" height="38" viewBox="0 0 56 56" fill="none">
    <rect width="56" height="56" rx="28" fill="white"/>
    <circle cx="40" cy="22" r="8" fill="#1B2A1F"/>
    <circle cx="16" cy="22" r="8" fill="#1B2A1F"/>
    <circle cx="42" cy="20" r="3" fill="white"/>
    <circle cx="18" cy="20" r="3" fill="white"/>
    <path d="M28 42L32.3301 36H23.6699L28 42Z" fill="#F2B705"/>
  </svg>`;

const MINI_OWL_CHILL = `
  <svg width="38" height="38" viewBox="0 0 56 56" fill="none">
    <rect width="56" height="56" rx="28" fill="white"/>
    <circle cx="40" cy="22" r="8" fill="#1B2A1F"/>
    <circle cx="16" cy="22" r="8" fill="#1B2A1F"/>
    <path d="M12 22Q16 24 20 22M36 22Q40 24 44 22" stroke="white" stroke-width="2.2" stroke-linecap="round"/>
    <path d="M28 42L32.3301 36H23.6699L28 42Z" fill="#F2B705"/>
  </svg>`;

export function renderDashboardSummaryWidget(state) {
    const widget = $('dashboard-summary-card');
    if (!widget) return;

    const history = getReportHistory(12);
    const report = buildWeeklyReport(new Date(), { catalog: state.catalog || [] });
    const streak = computeStreak(history);

    const savedLots = (report.lots || []).filter(l => Number(l.ratio) > 0).length;
    const totalLots = report.total_lots || 0;
    const savedMoney = Number(report.estimated_saved_vnd || 0).toLocaleString('vi-VN') + 'đ';

    let status = 'first';
    if (history.length === 0) status = 'first';
    else if (report.is_rest_week) status = 'rest';
    else if (streak.status === 'paused') status = 'paused';
    else status = report.passed_threshold ? 'green' : 'red';

    const configMap = {
        green: {
            cls: 'theme-green',
            tag: 'TUẦN XANH',
            title: `Chuỗi ${Math.max(1, streak.current_streak)} tuần`,
            owl: MINI_OWL_WIDE
        },
        red: {
            cls: 'theme-red',
            tag: 'TUẦN ĐỎ',
            title: 'Cần cố gắng thêm',
            owl: MINI_OWL_WIDE
        },
        paused: {
            cls: 'theme-amber',
            tag: 'TẠM DỪNG',
            title: 'Chuỗi tạm dừng',
            owl: MINI_OWL_CHILL
        },
        rest: {
            cls: 'theme-slate',
            tag: 'TUẦN NGHỈ',
            title: 'Chuỗi giữ nguyên',
            owl: MINI_OWL_CHILL
        },
        first: {
            cls: 'theme-slate',
            tag: 'TUẦN ĐẦU',
            title: 'Chào mừng!',
            owl: MINI_OWL_CHILL
        }
    };

    const cfg = configMap[status];
    widget.className = `dash-summary-widget ${cfg.cls}`;
    widget.style.display = 'flex';

    if ($('dash-summary-mascot')) $('dash-summary-mascot').innerHTML = cfg.owl;
    if ($('dash-summary-tag')) $('dash-summary-tag').textContent = cfg.tag;
    if ($('dash-summary-title')) $('dash-summary-title').textContent = cfg.title;
    if ($('dash-summary-sub')) {
        $('dash-summary-sub').textContent = `${savedLots}/${totalLots} lô cứu được · Tiết kiệm ~${savedMoney}`;
    }
}
