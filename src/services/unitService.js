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
