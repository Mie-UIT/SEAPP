import {
    listFridgeItems,
    addFridgeItem,
    updateFridgeItem,
    deleteFridgeItem,
    getAllowedUnitsForIngredient,
    INTEGER_UNITS,
    HALF_STEP_UNITS
} from '../services/fridgeService.js';
import { $, esc, toInputDate, normalizeText } from './domUtils.js';
import { getLanguage, trName, matchSearchQuery, matchesDishSearchQuery, toDisplayText, toCanonicalViText } from '../services/i18nService.js';

const UNIT_LABELS = {
    g: 'Gram (g)', kg: 'Kilogram (kg)', ml: 'Ml', l: 'Lít (l)',
    quả: 'Quả', gói: 'Gói', hũ: 'Hũ', nhánh: 'Nhánh', củ: 'Củ',
    trái: 'Trái', miếng: 'Miếng', bó: 'Bó', phần: 'Phần', tép: 'Tép',
    cây: 'Cây', hộp: 'Hộp', lon: 'Lon', ổ: 'Ổ', chiếc: 'Chiếc',
    cái: 'Cái', viên: 'Viên', bông: 'Bông', khúc: 'Khúc'
};

export const DEFAULT_ALL_UNITS = ['g', 'kg', 'ml', 'l', 'quả', 'gói', 'hũ', 'nhánh', 'củ', 'trái', 'miếng', 'bó', 'phần'];

const INGREDIENT_SYNONYMS = {
    'dau phu': ['dau hu', 'dau hu non', 'dau hu trang'],
    'dau hu': ['dau phu', 'dau hu non', 'dau hu trang'],
    'trung ga': ['trung vit/trung ga', 'hot ga', 'trung ga ta', 'trung ga cong nghiep'],
    'trung vit': ['trung vit/trung ga', 'hot vit'],
    'thit heo': ['thit lon'],
    'thit lon': ['thit heo'],
    'thom': ['dua', 'trai thom'],
    'dua': ['thom', 'trai thom'],
    'ngo ri': ['rau mui'],
    'ngo gai': ['mui tau']
};

function expandSearchTerms(normText) {
    const terms = new Set([normText]);
    if (INGREDIENT_SYNONYMS[normText]) {
        INGREDIENT_SYNONYMS[normText].forEach(t => terms.add(t));
    }
    Object.entries(INGREDIENT_SYNONYMS).forEach(([key, list]) => {
        if (list.includes(normText)) {
            terms.add(key);
            list.forEach(t => terms.add(t));
        }
    });
    return Array.from(terms);
}

function getCatalogVariants(rawName) {
    // Tách cả dấu ngoặc "(" và dấu gạch chéo "/" (vd: "Trứng vịt/Trứng gà" -> ["trung vit/trung ga", "trung vit", "trung ga"])
    const base = String(rawName || '').split('(')[0].trim();
    const parts = base.split('/').map(p => normalizeText(p)).filter(Boolean);
    const full = normalizeText(base);
    return Array.from(new Set([full, ...parts].filter(Boolean)));
}

function normalizeQuery(str) {
    return normalizeText(String(str || '')).trim().toLowerCase();
}

/**
 * Kiểm tra chuỗi tìm kiếm (VI / EN / JA, có hoặc không dấu) có khớp với bất kỳ ứng viên nào không.
 * Dùng chung được cho cả thanh tìm kiếm nguyên liệu và thanh tìm kiếm món ăn.
 */
export function matchesTrilingual(query, candidates = []) {
    const q = normalizeQuery(query);
    if (!q) return true;

    const terms = q.split(/\s+/).filter(Boolean);
    const normalizedCandidates = candidates
        .flat()
        .map(v => normalizeQuery(v))
        .filter(Boolean);

    if (normalizedCandidates.length === 0) return false;

    return normalizedCandidates.some(target =>
        target.includes(q) || (terms.length > 1 && terms.every(t => target.includes(t)))
    );
}

/**
 * Tạo danh sách từ khóa 3 ngôn ngữ (VI - EN - JA) cho 1 nguyên liệu
 */
export function getIngredientSearchTexts(item) {
    const viName = String(item?.name || '').trim();
    const viCat = String(item?.category || '').trim();
    const aliases = Array.isArray(item?.aliases) ? item.aliases : [];
    const normClean = normalizeQuery(viName.split('(')[0]);
    const synonyms = normClean ? expandSearchTerms(normClean) : [];

    return [
        viName,
        item?.nameEn,
        item?.nameJa,
        trName(viName, 'vi'),
        trName(viName, 'en'),
        trName(viName, 'ja'),
        viCat,
        trName(viCat, 'vi'),
        trName(viCat, 'en'),
        trName(viCat, 'ja'),
        ...aliases,
        ...synonyms
    ];
}

/**
 * Helper dùng chung cho thanh tìm kiếm nguyên liệu (ở màn Tủ lạnh / Danh sách nguyên liệu)
 */
export function matchesIngredientTrilingual(item, query) {
    if (!String(query || '').trim()) return true;
    return (
        matchesTrilingual(query, getIngredientSearchTexts(item)) ||
        matchSearchQuery(item?.name || '', query, [
            item?.category || '',
            trName(item?.category || '', 'en'),
            trName(item?.category || '', 'ja')
        ])
    );
}

/**
 * Helper dùng chung cho thanh tìm kiếm món ăn (ở màn Món ăn / Thực đơn)
 */
export function matchesDishTrilingual(dish, query) {
    if (!String(query || '').trim()) return true;
    const viName = String(dish?.name || dish?.title || '').trim();
    const viCat = String(dish?.category || dish?.mealType || '').trim();
    const extra = [
        ...(Array.isArray(dish?.tags) ? dish.tags : []),
        ...(Array.isArray(dish?.ingredients)
            ? dish.ingredients.flatMap(ing => {
                const n = typeof ing === 'string' ? ing : (ing?.name || '');
                return [n, trName(n, 'en'), trName(n, 'ja')];
            })
            : [])
    ];

    return (
        matchesTrilingual(query, [
            viName,
            dish?.nameEn,
            dish?.nameJa,
            trName(viName, 'vi'),
            trName(viName, 'en'),
            trName(viName, 'ja'),
            viCat,
            trName(viCat, 'en'),
            trName(viCat, 'ja'),
            ...extra
        ]) ||
        matchSearchQuery(viName, query, [
            viCat,
            trName(viCat, 'en'),
            trName(viCat, 'ja')
        ])
    );
}

function findCatalogItemByAnyLang(rawValue, catalog = []) {
    const q = String(rawValue || '').trim();
    if (!q) return null;
    const qLower = q.toLowerCase();

    return (
        catalog.find(item => {
            const vi = String(item.name || '').trim();
            const en = trName(vi, 'en');
            const ja = trName(vi, 'ja');
            return (
                vi.toLowerCase() === qLower ||
                en.toLowerCase() === qLower ||
                ja.toLowerCase() === qLower
            );
        }) || null
    );
}

function findIngredientInState(rawLabel, state) {
    const label = toCanonicalViText(String(rawLabel || '').trim());
    if (!label || !state) return null;

    if (state.labelToIngredient instanceof Map && state.labelToIngredient.has(label)) {
        return state.labelToIngredient.get(label);
    }

    const cleanName = label.split('(')[0].trim();
    const normClean = normalizeText(cleanName);
    if (!normClean) return null;

    const catalogList = Array.isArray(state.catalog) ? state.catalog : [];
    const mapList = state.labelToIngredient instanceof Map ? Array.from(state.labelToIngredient.values()) : [];
    const all = [...mapList, ...catalogList];

    const byLang = findCatalogItemByAnyLang(cleanName, all);
    if (byLang) return byLang;

    const searchTerms = expandSearchTerms(normClean);

    // 1. Khớp CHÍNH XÁC tên gốc, các vế sau dấu "/" (như "Trứng vịt/Trứng gà"), alias hoặc từ đồng nghĩa
    const exact = all.find(i => {
        const variants = getCatalogVariants(i.name);
        if (variants.some(v => searchTerms.includes(v))) return true;
        if (Array.isArray(i.aliases)) {
            return i.aliases.some(a => searchTerms.includes(normalizeText(a)));
        }
        return false;
    });
    if (exact) return exact;

    // 2. Khớp tiền tố bắt đầu bằng cụm từ đã nhập
    const startsWithMatch = all.find(i => {
        const variants = getCatalogVariants(i.name);
        return variants.some(v =>
            searchTerms.some(term => v.startsWith(`${term} `) || term.startsWith(`${v} `))
        );
    });
    if (startsWithMatch) return startsWithMatch;

    return null;
}

export function renderUnitOptions(unitSelect, units, selectedUnit) {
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

export function resetAddForm() {
    $('add-form').reset();
    if ($('add-name')) {
        delete $('add-name').dataset.prevValue;
        delete $('add-name').dataset.viName;
    }
    if ($('add-name-list')) $('add-name-list').classList.remove('open');
    if ($('add-unit-list')) $('add-unit-list').classList.remove('open');
    if ($('add-expiry-popup')) $('add-expiry-popup').classList.remove('open');
    if ($('add-expiry') && typeof $('add-expiry')._syncDateDisplay === 'function') {
        $('add-expiry')._syncDateDisplay();
    }
    renderUnitOptions($('add-unit'), DEFAULT_ALL_UNITS, 'g');
}

export function onAddNameInput(state) {
    const inputEl = $('add-name');
    if (!inputEl) return;

    const lang = getLanguage();
    const rawLabel = inputEl.value.trim();
    const cleanLabel = rawLabel.split('(')[0].trim();
    const isLeftover = Boolean($('add-leftover')?.checked);

    let resolvedViName = '';
    if (inputEl.dataset.viName && trName(inputEl.dataset.viName, lang) === rawLabel) {
        resolvedViName = inputEl.dataset.viName;
    } else {
        const catalogHit = findCatalogItemByAnyLang(cleanLabel || rawLabel, state?.catalog || []);
        resolvedViName = catalogHit ? catalogHit.name : cleanLabel;
    }

    const ing =
        findIngredientInState(resolvedViName, state) ||
        findIngredientInState(rawLabel, state);

    if (ing && ing.category === 'Đồ ăn thừa' && $('add-leftover')) {
        $('add-leftover').checked = true;
    }

    if (!resolvedViName && !isLeftover) {
        renderUnitOptions($('add-unit'), DEFAULT_ALL_UNITS, 'g');
        return;
    }

    const targetName = ing ? ing.name : resolvedViName;
    const allowed = getAllowedUnitsForIngredient(
        targetName,
        ing ? ing.category : '',
        { isLeftover: Boolean($('add-leftover')?.checked), catalogItem: ing }
    );
    renderUnitOptions($('add-unit'), allowed, allowed[0]);
}

export function onAddSubmit(e, state, onSaved) {
    e.preventDefault();
    try {
        const inputEl = $('add-name');
        const lang = getLanguage();
        const rawLabel = inputEl.value.trim();
        const cleanName = rawLabel.split('(')[0].trim();

        let resolvedViName = '';
        if (inputEl?.dataset?.viName && trName(inputEl.dataset.viName, lang) === rawLabel) {
            resolvedViName = inputEl.dataset.viName;
        } else {
            const catalogHit = findCatalogItemByAnyLang(cleanName || rawLabel, state?.catalog || []);
            resolvedViName = catalogHit ? catalogHit.name : '';
        }

        const ing =
            findIngredientInState(resolvedViName, state) ||
            findIngredientInState(rawLabel, state);

        const userCheckedLeftover = Boolean($('add-leftover')?.checked);
        const isCatalogLeftover = Boolean(ing && ing.category === 'Đồ ăn thừa');
        // Nếu người dùng nhập món hoàn toàn không có trong data.json (không có ing.id),
        // fridgeService bắt buộc phải đánh dấu is_leftover = true mới cho phép lưu.
        const isLeftover = userCheckedLeftover || isCatalogLeftover || !ing;

        const payload = {
            amount: Number($('add-amount').value),
            unit: $('add-unit').value.trim(),
            expiry_date: $('add-expiry').value || undefined,
            is_leftover: isLeftover,
            merge_if_exists: !isLeftover
        };

        if (ing) {
            payload.ingredient_id = ing.id;
            // Giữ đúng tên bạn vừa nhập (vd: "Trứng gà") nếu catalog lưu tên chung ("Trứng")
            payload.name = cleanName || ing.name;
        } else if (rawLabel) {
            payload.name = cleanName || rawLabel;
            payload.merge_if_exists = false;
        } else {
            throw new Error('Vui lòng chọn hoặc nhập tên nguyên liệu.');
        }

        addFridgeItem(payload, state.catalog);
        window.showScreen('dashboard-screen');
        if (typeof onSaved === 'function') onSaved();
    } catch (err) {
        alert(err.message);
    }
}

export function openEdit(itemId, state) {
    const item = listFridgeItems().find(i => i.item_id === itemId);
    if (!item) return;
    state.editingId = itemId;
    const editNameEl = $('edit-name');
    editNameEl.value = toDisplayText(item.name);
    delete editNameEl.dataset.prevValue;
    $('edit-amount').value = item.amount;

    const ing = state.catalog.find(c => c.id === item.ingredient_id) || findIngredientInState(item.name, state);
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

export function onEditNameInput(state) {
    const rawName = $('edit-name').value.trim();
    if (!rawName) return;
    const existing = listFridgeItems().find(i => i.item_id === state.editingId);
    const ing = findIngredientInState(rawName, state);
    const allowed = getAllowedUnitsForIngredient(
        ing ? ing.name : rawName,
        ing ? ing.category : (existing?.category || ''),
        { isLeftover: Boolean(existing?.is_leftover && !ing), catalogItem: ing }
    );
    renderUnitOptions($('edit-unit'), allowed, allowed[0]);
}

export function onEditSubmit(e, state, onSaved) {
    e.preventDefault();
    try {
        const existing = listFridgeItems().find(i => i.item_id === state.editingId);
        const rawName = $('edit-name').value.trim();
        const ing = findIngredientInState(rawName, state);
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
            updates.is_leftover = true;
        }

        updateFridgeItem(state.editingId, updates, state.catalog);
        window.showScreen('dashboard-screen');
        if (typeof onSaved === 'function') onSaved();
    } catch (err) {
        alert(err.message);
    }
}

export function onDelete(state, onDeleted) {
    if (!state.editingId) return;
    if (!confirm('Xóa nguyên liệu này khỏi tủ lạnh?')) return;
    deleteFridgeItem(state.editingId);
    state.editingId = null;
    window.showScreen('dashboard-screen');
    if (typeof onDeleted === 'function') onDeleted();
}

export function rankIngredientsByQuery(query, catalog = []) {
    const q = normalizeText(query);
    const seen = new Set();
    const uniqueCatalog = catalog.filter(ing => {
        if (!ing || !ing.name) return false;
        const key = ing.name.trim().toLowerCase();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
    });

    if (!q) {
        return [...uniqueCatalog].sort((a, b) => a.name.localeCompare(b.name, 'vi'));
    }

    const words = q.split(/\s+/).filter(Boolean);
    const scored = [];

    uniqueCatalog.forEach(ing => {
        const candidateNames = [
            ing.name,
            trName(ing.name, 'en'),
            trName(ing.name, 'ja')
        ].filter(Boolean);

        let bestScore = -1;
        let bestLen = Infinity;

        candidateNames.forEach(rawCandidate => {
            const normName = normalizeText(rawCandidate);
            if (!normName) return;
            const nameWords = normName.split(/\s+/);
            let score = -1;
            if (normName === q) score = 0;
            else if (normName.startsWith(q)) score = 1;
            else if (nameWords.some(w => w.startsWith(q))) score = 2;
            else if (normName.includes(q)) score = 3;
            else if (words.length > 1 && words.every(w => normName.includes(w))) score = 4;

            if (score !== -1 && (bestScore === -1 || score < bestScore || (score === bestScore && normName.length < bestLen))) {
                bestScore = score;
                bestLen = normName.length;
            }
        });

        if (bestScore !== -1) {
            scored.push({ ing, score: bestScore, len: bestLen });
        }
    });

    scored.sort((a, b) => a.score - b.score || a.len - b.len || a.ing.name.localeCompare(b.ing.name, 'vi'));
    return scored.slice(0, 12).map(s => s.ing);
}

export function setupAutocomplete({ inputEl, listEl, arrowEl, getCatalog, onSelect }) {
    if (!inputEl || !listEl) return;

    let currentItems = [];
    let activeIndex = -1;

    function closeList() {
        listEl.classList.remove('open');
        arrowEl?.classList.remove('open');
        listEl.innerHTML = '';
        currentItems = [];
        activeIndex = -1;
    }

    function selectItem(ing) {
        if (!ing) return;
        const lang = getLanguage();
        inputEl.value = trName(ing.name, lang) || ing.name;
        inputEl.dataset.viName = ing.name;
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
        const lang = getLanguage();
        activeIndex = 0;
        listEl.innerHTML = items.map((ing, idx) => {
            const displayName = trName(ing.name, lang) || ing.name;
            const displayCat = ing.category ? (trName(ing.category, lang) || ing.category) : '';
            return `
                <div class="autocomplete-item${idx === 0 ? ' active' : ''}" data-idx="${idx}">
                  <span>${esc(displayName)}</span>
                  <span class="ac-cat">${esc(displayCat)}</span>
                </div>
            `;
        }).join('');
        listEl.classList.add('open');
    }

    function filterCatalog(query) {
        const catalog = typeof getCatalog === 'function' ? getCatalog() : [];
        const trimmed = String(query || '').trim();
        if (!trimmed) {
            return rankIngredientsByQuery('', catalog);
        }

        const ranked = rankIngredientsByQuery(trimmed, catalog);
        const matched = catalog.filter(item => matchesIngredientTrilingual(item, trimmed));

        const seen = new Set();
        const merged = [];
        for (const item of [...ranked, ...matched]) {
            const key = String(item.name || '').trim().toLowerCase();
            if (key && !seen.has(key)) {
                seen.add(key);
                merged.push(item);
            }
        }
        return merged.slice(0, 12);
    }

    inputEl.addEventListener('input', () => {
        delete inputEl.dataset.viName;
        const val = inputEl.value.trim();
        if (!val) {
            closeList();
            return;
        }
        openList(filterCatalog(val));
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
        if (e.target.closest('.autocomplete-item')) {
            e.preventDefault();
        }
    });

    listEl.addEventListener('click', e => {
        const itemNode = e.target.closest('.autocomplete-item');
        if (!itemNode) return;
        e.preventDefault();
        e.stopPropagation();
        const idx = Number(itemNode.dataset.idx);
        selectItem(currentItems[idx]);
    });

    if (arrowEl) {
        arrowEl.addEventListener('mousedown', e => {
            e.preventDefault();
        });
        arrowEl.addEventListener('click', e => {
            e.preventDefault();
            e.stopPropagation();
            if (listEl.classList.contains('open')) {
                closeList();
            } else {
                openList(rankIngredientsByQuery('', getCatalog()));
            }
        });
    }

    document.addEventListener('click', e => {
        if (!listEl.classList.contains('open')) return;
        const target = e.target;
        if (inputEl.contains(target) || listEl.contains(target) || arrowEl?.contains(target)) return;
        closeList();
    });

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

export function setupUnitDropdown({ selectEl, displayEl, listEl, arrowEl, amountInputEl, nameInputEl }) {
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

export function setupDatePicker({ inputEl, displayEl, arrowEl, popupEl, allowClear = true, placeholder = 'Chọn ngày (tự tính nếu để trống)' }) {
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
        const startWeekday = (firstDay.getDay() + 6) % 7;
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