// services/unitService.js

// Quy đổi chung cho mọi nguyên liệu (không phụ thuộc loại nguyên liệu)
const GLOBAL_CONVERSIONS = {
    g:  { kg: 1000 },
    ml: { l: 1000 },
};

// Hệ số: 1 `unit` = bao nhiêu default_unit của nguyên liệu
function getFactor(ing, unit) {
    if (unit === ing.default_unit) return 1;
    const own = ing.conversions?.[unit];
    if (own !== undefined) return own;
    return GLOBAL_CONVERSIONS[ing.default_unit]?.[unit]; // có thể là undefined
}

// Danh sách đơn vị UI được phép cho người dùng chọn
export function getSupportedUnits(ing) {
    const units = new Set([ing.default_unit]);
    Object.keys(ing.conversions || {}).forEach(u => units.add(u));
    Object.keys(GLOBAL_CONVERSIONS[ing.default_unit] || {}).forEach(u => units.add(u));
    return [...units];
}

// User nhập -> default_unit (đưa vào userFridge)
export function toDefaultUnit(ing, amount, unit) {
    const factor = getFactor(ing, unit);
    if (factor === undefined) {
        throw new Error(`Chưa hỗ trợ đơn vị "${unit}" cho ${ing.name}`);
    }
    return amount * factor;
}

// default_unit -> đơn vị hiển thị (đọc kết quả thuật toán)
export function fromDefaultUnit(ing, amount, unit) {
    const factor = getFactor(ing, unit);
    if (factor === undefined) {
        throw new Error(`Chưa hỗ trợ đơn vị "${unit}" cho ${ing.name}`);
    }
    return amount / factor;
}

// Dùng cho danh sách đi chợ: đơn vị đếm được thì làm tròn lên
const COUNTABLE_UNITS = ['bó', 'quả', 'củ', 'tép', 'nhánh', 'cây', 'miếng', 'con'];
export function formatForShopping(ing, amountInDefault, unit = ing.default_unit) {
    const value = fromDefaultUnit(ing, amountInDefault, unit);
    return COUNTABLE_UNITS.includes(unit) ? Math.ceil(value) : Math.round(value);
}

// Bảng quy đổi xấp xỉ sang gram (g) cho các nguyên liệu có nhiều đơn vị thực tế
const APPROX_GRAMS_BY_ID = {
    ing_001: { 'bó': 300, g: 1, kg: 1000 }, // Rau ngót
    ing_003: { 'củ': 15, g: 1, kg: 1000 },  // Hành tím
    ing_004: { 'tép': 4, 'củ': 24, g: 1, kg: 1000 }, // Tỏi (1 củ ≈ 6 tép ≈ 24g)
    ing_007: { 'nhánh': 5, 'bó': 50, g: 1, kg: 1000 }, // Hành lá
    ing_008: { 'quả': 15, 'trái': 15, g: 1, kg: 1000 }, // Ớt sừng
    ing_009: { 'bó': 300, g: 1, kg: 1000 }, // Rau cải thìa
    ing_011: { 'nhánh': 20, 'củ': 40, g: 1, kg: 1000 }, // Gừng
    ing_012: { 'bó': 300, g: 1, kg: 1000 }, // Rau muống
    ing_013: { 'quả': 150, 'trái': 150, g: 1, kg: 1000 }, // Dưa leo
    ing_014: { 'củ': 100, g: 1, kg: 1000 }, // Cà rốt
    ing_016: { 'trái': 600, 'quả': 600, g: 1, kg: 1000 }, // Thơm
    ing_019: { 'quả': 120, 'trái': 120, g: 1, kg: 1000 }, // Cà chua
    ing_024: { 'quả': 40, 'trái': 40, g: 1, kg: 1000 }, // Chanh
    ing_028: { 'bó': 300, g: 1, kg: 1000 }, // Rau mồng tơi
    ing_029: { 'nhánh': 5, 'bó': 50, g: 1, kg: 1000 }, // Ngò rí
    ing_035: { 'quả': 1000, 'trái': 1000, g: 1, kg: 1000 }, // Bí đỏ
    ing_032: { 'bông': 300, g: 1, kg: 1000 }, // Bông cải trắng
    ing_033: { 'bông': 300, g: 1, kg: 1000 }, // Bông cải xanh
    ing_038: { 'củ': 150, g: 1, kg: 1000 }, // Khoai tây
    ing_039: { 'miếng': 100, g: 1, kg: 1000 }, // Đậu hũ
    ing_045: { 'cây': 20, 'bó': 100, g: 1, kg: 1000 }, // Sả
    ing_046: { 'củ': 150, g: 1, kg: 1000 }, // Hành tây
    ing_047: { 'bó': 50, g: 1, kg: 1000 }, // Rau răm
    ing_048: { 'bó': 50, g: 1, kg: 1000 }, // Rau húng lủi
    ing_053: { 'quả': 600, 'trái': 600, g: 1, kg: 1000 }, // Bí đao
    ing_054: { 'bó': 300, g: 1, kg: 1000 }, // Rau dền
    ing_056: { 'củ': 150, g: 1, kg: 1000 }, // Khoai tây
    ing_061: { 'quả': 150, 'trái': 150, g: 1, kg: 1000 }, // Ớt chuông
    ing_063: { 'cây': 50, g: 1, kg: 1000 }, // Xúc xích
    ing_067: { 'cây': 50, g: 1, kg: 1000 }, // Xúc xích ăn liền
    ing_070: { 'ổ': 80, g: 1, kg: 1000 } // Bánh mì
};

const GENERIC_WEIGHT_MAP = { g: 1, kg: 1000, 'bó': 300, 'quả': 120, 'trái': 120, 'củ': 100 };

/**
 * Quy đổi số lượng từ đơn vị bất kỳ về default_unit của nguyên liệu (hỗ trợ cả quy đổi xấp xỉ)
 * @param {Object} ing - Nguyên liệu trong data.json
 * @param {number} amount - Số lượng hiện có
 * @param {string} fromUnit - Đơn vị hiện có
 * @returns {number} Số lượng xấp xỉ theo default_unit
 */
export function convertToDefaultUnitApprox(ing, amount, fromUnit) {
    const numAmount = Number(amount) || 0;
    if (!ing || !fromUnit || fromUnit === ing.default_unit) return numAmount;

    try {
        return toDefaultUnit(ing, numAmount, fromUnit);
    } catch {
        // Thử quy đổi xấp xỉ qua gram trung gian
    }

    const fromKey = String(fromUnit).trim().toLowerCase();
    const toKey = String(ing.default_unit || '').trim().toLowerCase();
    const table = APPROX_GRAMS_BY_ID[ing.id] || GENERIC_WEIGHT_MAP;

    if (table[fromKey] && table[toKey]) {
        const converted = (numAmount * table[fromKey]) / table[toKey];
        return Math.round(converted * 100) / 100;
    }

    return numAmount;
}

/**
 * Quy đổi ngược số lượng từ default_unit sang đơn vị đích (hỗ trợ quy đổi xấp xỉ)
 * Dùng khi trừ kho tủ lạnh lúc người dùng nấu xong món ăn.
 * @param {Object} ing
 * @param {number} amountInDefault
 * @param {string} toUnit
 * @returns {number}
 */
export function convertFromDefaultUnitApprox(ing, amountInDefault, toUnit) {
    const numAmount = Number(amountInDefault) || 0;
    if (!ing || !toUnit || toUnit === ing.default_unit) return numAmount;

    try {
        return fromDefaultUnit(ing, numAmount, toUnit);
    } catch {
        // Thử quy đổi xấp xỉ qua gram trung gian
    }

    const fromKey = String(ing.default_unit || '').trim().toLowerCase();
    const toKey = String(toUnit).trim().toLowerCase();
    const table = APPROX_GRAMS_BY_ID[ing.id] || GENERIC_WEIGHT_MAP;

    if (table[fromKey] && table[toKey]) {
        const converted = (numAmount * table[fromKey]) / table[toKey];
        return Math.round(converted * 100) / 100;
    }

    return numAmount;
}
