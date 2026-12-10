import { buildWeeklyReport, getReportHistory, computeStreak } from '../services/weeklyReportService.js';
import { listFridgeItems, getFridgeGroupedByStatus, deleteFridgeItem } from '../services/fridgeService.js';
import { convertToDefaultUnitApprox } from '../services/unitService.js';
import { getServingsForMealSlot } from '../services/userSettingsService.js';
import { getActivityLogs } from '../services/activityLogService.js';
import { rankWithHabits } from '../services/habitScoring.js';
import { getRecipeSlots } from '../services/mealPlanService.js';
import { matchAndRankRecipes } from '../../js/algorithm.js';
import { getCurrentSlotContext, isMealSlotCookedToday } from './contextHelper.js';
import { $, esc, expiryText, normalizeText, COLORS } from './domUtils.js';

const DASHBOARD_SYNONYMS = {
    'dau phu': ['dau hu', 'dau hu non', 'dau hu trang'],
    'dau hu': ['dau phu', 'dau hu non', 'dau hu trang'],
    'trung ga': ['trung', 'trung vit', 'hot ga'],
    'trung vit': ['trung', 'trung ga', 'hot vit'],
    'trung': ['trung ga', 'trung vit'],
    'thit heo': ['thit lon', 'thit ba chi', 'thit nac', 'thit bam'],
    'thit lon': ['thit heo', 'thit ba chi', 'thit nac'],
    'thom': ['dua', 'trai thom'],
    'dua': ['thom', 'trai thom'],
    'ngo ri': ['rau mui'],
    'ngo gai': ['mui tau']
};

function getSynonymTerms(normText) {
    const terms = new Set([normText]);
    if (DASHBOARD_SYNONYMS[normText]) {
        DASHBOARD_SYNONYMS[normText].forEach(t => terms.add(t));
    }
    Object.entries(DASHBOARD_SYNONYMS).forEach(([key, list]) => {
        if (list.includes(normText)) {
            terms.add(key);
            list.forEach(t => terms.add(t));
        }
    });
    return Array.from(terms);
}

function resolveCatalogItem(item, catalog = []) {
    if (!item || !Array.isArray(catalog)) return null;
    if (item.ingredient_id && !String(item.ingredient_id).startsWith('leftover_')) {
        const byId = catalog.find(c => c.id === item.ingredient_id);
        if (byId) return byId;
    }
    const cleanName = normalizeText(String(item.name || '').split('(')[0]);
    if (!cleanName) return null;

    const searchTerms = getSynonymTerms(cleanName);

    // 1. Khớp chính xác tên, alias hoặc từ đồng nghĩa
    let found = catalog.find(c => {
        const cName = normalizeText(String(c.name || '').split('(')[0]);
        if (searchTerms.includes(cName)) return true;
        if (Array.isArray(c.aliases)) {
            return c.aliases.some(a => searchTerms.includes(normalizeText(a)));
        }
        return false;
    });
    if (found) return found;

    // 2. Khớp chứa nhau (ví dụ nhập "Trứng gà", catalog ghi "Trứng" hoặc ngược lại)
    found = catalog.find(c => {
        const cName = normalizeText(String(c.name || '').split('(')[0]);
        return cName.length >= 3 && searchTerms.some(term =>
            term.length >= 3 && (cName.includes(term) || term.includes(cName))
        );
    });
    return found || null;
}

function getNormalizedRecipe(rawRecipe, catalog = []) {
    const id = rawRecipe.id || rawRecipe.recipe_id;
    const name = rawRecipe.name || rawRecipe.recipe_name || 'Món ngon mỗi ngày';

    let reqs = Array.isArray(rawRecipe.ingredients_required)
        ? rawRecipe.ingredients_required
        : (Array.isArray(rawRecipe.ingredients) ? rawRecipe.ingredients : []);

    reqs = reqs
        .map(r => {
            if (typeof r === 'string') {
                const found = resolveCatalogItem({ name: r, ingredient_id: r }, catalog);
                return found ? { ingredient_id: found.id, amount: 1, unit: found.default_unit || 'g' } : null;
            }
            const rawId = r.ingredient_id || r.id;
            const found = resolveCatalogItem({ ingredient_id: rawId, name: r.name || rawId }, catalog);
            if (found) return { ...r, ingredient_id: found.id };
            if (rawId) return { ...r, ingredient_id: rawId };
            return null;
        })
        .filter(Boolean);

    // Fallback cho mẫu data kiểu rec_026 (không có ingredients_required): quét tên + từ đồng nghĩa trong tên món & các bước nấu
    if (reqs.length === 0 && Array.isArray(catalog) && catalog.length > 0) {
        const stepsText = Array.isArray(rawRecipe.steps)
            ? rawRecipe.steps.map(s => `${s.title || ''} ${s.content || ''}`).join(' ')
            : '';
        const haystack = ` ${normalizeText(`${name} ${stepsText}`)} `;
        const matchedIds = new Set();

        catalog.forEach(c => {
            const cNorm = normalizeText(String(c.name || '').split('(')[0]);
            if (!cNorm || cNorm.length < 2 || matchedIds.has(c.id)) return;

            const terms = getSynonymTerms(cNorm);
            if (Array.isArray(c.aliases)) {
                c.aliases.forEach(a => terms.push(normalizeText(a)));
            }

            const isMatched = terms.some(t => t.length >= 2 && haystack.includes(` ${t} `));
            if (isMatched) {
                matchedIds.add(c.id);
                reqs.push({
                    ingredient_id: c.id,
                    amount: 1,
                    unit: c.default_unit || 'g'
                });
            }
        });
    }

    return {
        ...rawRecipe,
        id,
        recipe_id: id,
        name,
        recipe_name: name,
        ingredients_required: reqs
    };
}

export function buildNormalizedFridgeMap(state) {
    const items = listFridgeItems();
    const fridgeMap = {};

    items.forEach(item => {
        const catalogItem = resolveCatalogItem(item, state.catalog);
        // Luôn ưu tiên ID thật từ catalog nếu khớp tên (kể cả khi item.ingredient_id đang là leftover_...)
        const isFakeLeftoverId = String(item.ingredient_id || '').startsWith('leftover_');
        const ingId = catalogItem?.id || (!isFakeLeftoverId ? item.ingredient_id : null);
        if (!ingId) return;

        const convertedAmount = catalogItem
            ? convertToDefaultUnitApprox(catalogItem, item.amount, item.unit)
            : (Number(item.amount) || 1);

        if (!fridgeMap[ingId]) {
            fridgeMap[ingId] = {
                amount: convertedAmount,
                remaining_days: Number(item.remaining_days)
            };
        } else {
            fridgeMap[ingId].amount = Math.round((fridgeMap[ingId].amount + convertedAmount) * 100) / 100;
            fridgeMap[ingId].remaining_days = Math.min(fridgeMap[ingId].remaining_days, Number(item.remaining_days));
        }
    });

    return fridgeMap;
}

export function computeSuggestions(state) {
    try {
        const fridgeMap = buildNormalizedFridgeMap(state) || {};
        const slotCtx = getCurrentSlotContext();
        const servings = getServingsForMealSlot(slotCtx.slot);
        const weatherTag = state.weather?.tag || null;

        const normalizedRecipes = (state.recipes || [])
            .map(r => getNormalizedRecipe(r, state.catalog))
            .filter(r => Boolean(r.id));

        let results = [];
        if (typeof matchAndRankRecipes === 'function' && Object.keys(fridgeMap).length > 0) {
            try {
                results = matchAndRankRecipes(fridgeMap, normalizedRecipes, { servings }) || [];
            } catch (err) {
                console.warn('Thuật toán algorithm.js gặp lỗi, dùng fallback nội bộ:', err);
            }
        }

        if (!results || results.length === 0) {
            results = normalizedRecipes.map(recipe => {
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

        // Nếu tủ có đồ khớp thì ưu tiên đồ khớp; nếu tủ rỗng (hoặc chưa khớp món nào) thì lấy toàn bộ để gợi ý theo buổi + thời tiết
        const matchedOnly = results.filter(r => (r.match_ratio || 0) > 0);
        const candidatePool = matchedOnly.length > 0 ? matchedOnly : results;

        let habitRanked = candidatePool;
        try {
            const cookLogs = getActivityLogs({ type: 'cook' });
            habitRanked = rankWithHabits(candidatePool, {
                now: new Date(),
                weatherCategory: weatherTag,
                log: cookLogs
            });
        } catch (err) {
            console.warn('Không thể chạy rankWithHabits, giữ thứ tự mặc định:', err);
        }

        const enriched = habitRanked.map(item => {
            const targetId = item.recipe_id || item.id;
            const recipe = normalizedRecipes.find(r => r.id === targetId) || item.recipe || null;
            const urgentIds = [];
            const matchedIds = [];

            (recipe?.ingredients_required || []).forEach(req => {
                const lot = fridgeMap[req.ingredient_id];
                if (lot && lot.remaining_days >= 0) {
                    matchedIds.push(req.ingredient_id);
                    if (lot.remaining_days <= 2) {
                        urgentIds.push(req.ingredient_id);
                    }
                }
            });

            const matchesSlot = recipe ? getRecipeSlots(recipe).includes(slotCtx.slot) : false;
            const matchesWeather = Boolean(
                weatherTag && Array.isArray(recipe?.weather_tags) && recipe.weather_tags.includes(weatherTag)
            );
            return {
                ...item,
                recipe_id: targetId,
                recipe_name: recipe?.name || item.recipe_name,
                recipe,
                matched_ingredient_ids: matchedIds,
                urgent_ingredient_ids: urgentIds,
                matches_slot: matchesSlot,
                matches_weather: matchesWeather
            };
        });

        // Ưu tiên món dùng nguyên liệu sắp hết hạn, sau đó đến món hợp buổi & thời tiết (đặc biệt khi tủ rỗng)
        enriched.sort((a, b) => {
            if (b.urgent_ingredient_ids.length !== a.urgent_ingredient_ids.length) {
                return b.urgent_ingredient_ids.length - a.urgent_ingredient_ids.length;
            }
            const ctxScoreA = (a.matches_slot ? 2 : 0) + (a.matches_weather ? 1 : 0);
            const ctxScoreB = (b.matches_slot ? 2 : 0) + (b.matches_weather ? 1 : 0);
            return ctxScoreB - ctxScoreA;
        });

        const finalList = matchedOnly.length > 0 ? enriched : enriched.slice(0, 4);
        state.lastSuggestions = finalList;
        return finalList;
    } catch (err) {
        console.warn('Lỗi tính toán gợi ý:', err);
        state.lastSuggestions = [];
        return [];
    }
}

export function renderBanner(state) {
    const banner = $('today-banner');
    if (!banner) return;

    if (isMealSlotCookedToday()) {
        banner.style.display = 'none';
        state.topRecipeId = null;
        return;
    }

    const slotCtx = getCurrentSlotContext();
    if ($('banner-tag')) {
        $('banner-tag').textContent = `GỢI Ý ${slotCtx.label.toUpperCase()}`;
    }

    const suggestions = computeSuggestions(state);
    const top = suggestions.length > 0 ? suggestions[0] : null;

    if (!top) {
        banner.style.display = 'none';
        state.topRecipeId = null;
        return;
    }

    const recipeId = top.recipe_id || top.id || (top.recipe && top.recipe.id);
    const rawRecipe = (state.recipes || []).find(r => (r.id || r.recipe_id) === recipeId);
    const recipe = top.recipe || (rawRecipe ? getNormalizedRecipe(rawRecipe, state.catalog) : null);

    if (!recipe || !recipe.id) {
        banner.style.display = 'none';
        return;
    }

    banner.style.display = 'flex';
    state.topRecipeId = recipe.id;
    if ($('banner-title')) {
        $('banner-title').textContent = recipe.name || recipe.recipe_name || 'Món ngon mỗi ngày';
    }

    const fridgeMap = buildNormalizedFridgeMap(state);
    const urgentNames = [];
    const matchedNames = [];

    (recipe.ingredients_required || []).forEach(req => {
        const lot = fridgeMap[req.ingredient_id];
        if (!lot || lot.remaining_days < 0) return;

        const ingInfo = state.catalog.find(i => i.id === req.ingredient_id);
        const ingName = ingInfo ? ingInfo.name : req.ingredient_id;
        if (!matchedNames.includes(ingName)) {
            matchedNames.push(ingName);
        }
        if (lot.remaining_days <= 2 && !urgentNames.includes(ingName)) {
            urgentNames.push(ingName);
        }
    });

    if ($('banner-desc')) {
        if (urgentNames.length > 0) {
            $('banner-desc').textContent = `Dùng ngay nguyên liệu sắp hết hạn: ${urgentNames.join(', ')}`;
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

    const activeFilter = state.fridgeFilter || 'all';
    const searchRaw = String(state.fridgeSearch || '').trim();
    const searchNorm = searchRaw
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd')
        .replace(/Đ/g, 'D')
        .toLowerCase();
    const viewMode = state.fridgeViewMode || 'grid';
    const collapsedMap = state.fridgeCollapsedGroups || {};

    document.querySelectorAll('.stat-card[data-fridge-filter]').forEach(card => {
        card.classList.toggle('active-filter', card.dataset.fridgeFilter === activeFilter);
    });

    const filterBadge = $('fridge-filter-badge');
    if (filterBadge) {
        const filterNames = {
            expired: 'Hết hạn',
            red: 'Sắp hết hạn',
            yellow: 'Dùng sớm',
            green: 'Còn lâu'
        };
        if (activeFilter !== 'all' && filterNames[activeFilter]) {
            filterBadge.textContent = `${filterNames[activeFilter]} ✕`;
            filterBadge.style.display = 'inline-flex';
        } else {
            filterBadge.style.display = 'none';
        }
    }

    const toggleBtn = $('btn-fridge-view-toggle');
    if (toggleBtn) {
        toggleBtn.textContent = viewMode === 'grid' ? 'Danh sách' : 'Lưới 2 cột';
    }

    const getItemGroupKey = (item) => {
        const days = Number(item.remaining_days);
        if (days < 0) return 'expired';
        if (days <= 2) return 'red';
        if (days <= 5) return 'yellow';
        return 'green';
    };

    const filteredItems = sortedItems.filter(item => {
        const gk = getItemGroupKey(item);
        if (activeFilter !== 'all' && gk !== activeFilter) return false;
        if (!searchNorm) return true;
        const nameNorm = String(item.name || '')
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/đ/g, 'd')
            .replace(/Đ/g, 'D')
            .toLowerCase();
        return nameNorm.includes(searchNorm);
    });

    if ($('ingredient-list')) {
        if (filteredItems.length === 0) {
            $('ingredient-list').innerHTML = `<p class="fridge-empty-filter">Không có nguyên liệu nào khớp bộ lọc hiện tại.</p>`;
        } else {
            const groupDefs = [
                { key: 'expired', label: 'Hết hạn · Cần xử lý', color: '#4A524D' },
                { key: 'red', label: 'Sắp hết hạn (≤ 2 ngày)', color: COLORS.red || '#C62828' },
                { key: 'yellow', label: 'Dùng sớm (3–5 ngày)', color: COLORS.yellow || '#D97706' },
                { key: 'green', label: 'Còn lâu (> 5 ngày)', color: COLORS.green || '#1B6B3A' }
            ];

            const renderItemHtml = (item) => {
                const isExpired = Number(item.remaining_days) < 0;
                const color = isExpired ? '#4A524D' : (COLORS[item.status] || '#1B6B3A');
                const badgeBg = isExpired ? '#EFEFEF' : `${color}15`;
                const badgeBorder = isExpired ? '#D5D8D6' : `${color}40`;

                if (viewMode === 'list') {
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
                }

                return `
                <div class="ingredient-tile" data-id="${esc(item.item_id)}" style="cursor: pointer;">
                  <div class="tile-top-row">
                    <span class="tile-expiry-badge" style="color: ${color}; background-color: ${badgeBg}; border: 1px solid ${badgeBorder};">
                      ${expiryText(item.remaining_days)}
                    </span>
                  </div>
                  <h4 class="tile-name">${esc(item.name)}</h4>
                  <p class="tile-qty">${esc(item.amount)} ${esc(item.unit)}${item.is_leftover ? ' · Thừa' : ''}</p>
                </div>
                `;
            };

            const groupsHtml = groupDefs.map(def => {
                const list = filteredItems.filter(it => getItemGroupKey(it) === def.key);
                if (list.length === 0) return '';
                const hasManualToggle = Object.prototype.hasOwnProperty.call(collapsedMap, def.key);
                const autoCollapse = !searchNorm && activeFilter === 'all' && items.length > 10 && def.key === 'green';
                const isCollapsed = hasManualToggle ? Boolean(collapsedMap[def.key]) : autoCollapse;

                const clearBtnHtml = def.key === 'expired'
                    ? `<button type="button" id="btn-clear-expired" class="btn-clear-expired" title="Xóa tất cả nguyên liệu quá hạn">Dọn tất cả</button>`
                    : '';

                return `
                <div class="fridge-group ${isCollapsed ? 'collapsed' : ''}">
                  <div class="fridge-group-bar">
                    <button type="button" class="fridge-group-header" data-fridge-group="${def.key}" aria-expanded="${!isCollapsed}">
                      <span class="fridge-group-title">
                        <span class="fridge-group-dot" style="background-color: ${def.color};"></span>
                        <span>${def.label}</span>
                        <span class="fridge-group-count">${list.length}</span>
                      </span>
                      <span class="fridge-group-chevron">${isCollapsed ? '▸' : '▾'}</span>
                    </button>
                    ${clearBtnHtml}
                  </div>
                  <div class="${viewMode === 'grid' ? 'ingredient-grid-2' : 'ingredient-list-stack'}" ${isCollapsed ? 'style="display: none;"' : ''}>
                    ${list.map(renderItemHtml).join('')}
                  </div>
                </div>
                `;
            }).join('');

            $('ingredient-list').innerHTML = groupsHtml;
        }
    }

    renderBanner(state);
    renderDashboardSummaryWidget(state);
    renderMiauCompanion(state, {
        totalCount: items.length,
        dangerCount: dangerItems.length,
        expiredCount: expiredItems.length
    });
    syncDashboardAddFab();
}

const MIAU_EXTRA_TIPS = [
    'Mẹo Mèo Méo: Rau lá xanh bọc giấy thấm trước khi cất sẽ tươi lâu hơn đó meo!',
    'Meow~ Bấm vào từng ô thống kê phía trên để lọc nhanh đồ sắp hết hạn nhé!',
    'Mèo Méo nhắc nhỏ: Đồ ăn thừa nên dùng hết trong vòng 2 ngày để giữ vị ngon nha!',
    'Meo! Khi tủ còn ít nguyên liệu, mở Kho công thức để tham khảo thêm món mới nhé!'
];

function buildMiauSpeechPool(state, metrics) {
    const slotCtx = getCurrentSlotContext();
    const cooked = isMealSlotCookedToday(slotCtx.slot);
    const lines = [];

    if (metrics.totalCount === 0) {
        lines.push('Meo! Tủ lạnh trống trơn rồi, thêm vài nguyên liệu để Mèo Méo trổ tài nào!');
    } else {
        if (metrics.expiredCount > 0) {
            lines.push(`Meo! Có ${metrics.expiredCount} món quá hạn rồi, nhớ dọn tủ cho thơm tho nha!`);
        }
        if (metrics.dangerCount > 0) {
            lines.push(`Meow~ Có ${metrics.dangerCount} món sắp hết hạn, nấu sớm cho đỡ lãng phí nhé!`);
        }
        if (cooked) {
            lines.push(`${slotCtx.label} xong xuôi rồi meo! Nghỉ ngơi xíu để bữa sau Mèo Méo gợi ý tiếp nha~`);
        } else if (state?.lastSuggestions?.[0]?.recipe_name) {
            lines.push(`Đến giờ ${slotCtx.label.toLowerCase()} rồi meo! Hay thử làm "${state.lastSuggestions[0].recipe_name}" xem sao?`);
        } else {
            lines.push(`Tủ đang có ${metrics.totalCount} nguyên liệu tươi ngon, cùng vào bếp với Mèo Méo nhé!`);
        }
    }

    return [...lines, ...MIAU_EXTRA_TIPS];
}

export function renderMiauCompanion(state, metrics = null) {
    const speechEl = $('miau-speech-text');
    if (!speechEl) return;

    let resolvedMetrics = metrics;
    if (!resolvedMetrics) {
        const items = listFridgeItems();
        resolvedMetrics = {
            totalCount: items.length,
            dangerCount: items.filter(it => Number(it.remaining_days) >= 0 && Number(it.remaining_days) <= 2).length,
            expiredCount: items.filter(it => Number(it.remaining_days) < 0).length
        };
    }

    const pool = buildMiauSpeechPool(state, resolvedMetrics);
    const idx = Number(state.miauSpeechIdx || 0) % pool.length;
    speechEl.textContent = pool[idx];
}

export function cycleMiauSpeech(state) {
    const items = listFridgeItems();
    const metrics = {
        totalCount: items.length,
        dangerCount: items.filter(it => Number(it.remaining_days) >= 0 && Number(it.remaining_days) <= 2).length,
        expiredCount: items.filter(it => Number(it.remaining_days) < 0).length
    };
    const pool = buildMiauSpeechPool(state, metrics);
    state.miauSpeechIdx = ((Number(state.miauSpeechIdx || 0) + 1) % pool.length);
    renderMiauCompanion(state, metrics);
}

let dashboardFabObserverBound = false;

function updateFabVisibilityByBounds() {
    const fab = $('fab-add-ingredient');
    const bottomBtn = $('btn-dashboard-add-bottom');
    const scrollEl = document.querySelector('#dashboard-screen .content-scroll');
    if (!fab || !bottomBtn || !scrollEl) return;

    const containerRect = scrollEl.getBoundingClientRect();
    const btnRect = bottomBtn.getBoundingClientRect();
    if (containerRect.height <= 0 || btnRect.height <= 0) return;

    const isBottomVisible = btnRect.top < containerRect.bottom - 10 && btnRect.bottom > containerRect.top;
    fab.classList.toggle('is-hidden', isBottomVisible);
}

function syncDashboardAddFab() {
    const fab = $('fab-add-ingredient');
    const bottomBtn = $('btn-dashboard-add-bottom');
    const scrollEl = document.querySelector('#dashboard-screen .content-scroll');
    if (!fab || !bottomBtn || !scrollEl) return;

    if (!dashboardFabObserverBound) {
        dashboardFabObserverBound = true;
        if (typeof IntersectionObserver === 'function') {
            const observer = new IntersectionObserver(
                (entries) => {
                    const entry = entries[0];
                    if (entry) {
                        fab.classList.toggle('is-hidden', entry.isIntersecting);
                    }
                },
                { root: scrollEl, threshold: 0.15 }
            );
            observer.observe(bottomBtn);
        }
        scrollEl.addEventListener('scroll', updateFabVisibilityByBounds, { passive: true });
        window.addEventListener('resize', updateFabVisibilityByBounds);
    }

    if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(updateFabVisibilityByBounds);
    } else {
        updateFabVisibilityByBounds();
    }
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

export function clearExpiredFridgeItems() {
    const expired = listFridgeItems().filter(it => Number(it.remaining_days) < 0);
    let removed = 0;
    expired.forEach(item => {
        if (deleteFridgeItem(item.item_id)) {
            removed += 1;
        }
    });
    return removed;
}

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