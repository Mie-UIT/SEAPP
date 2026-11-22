// services/unitService.js

// Quy đổi chung cho mọi nguyên liệu (không phụ thuộc loại nguyên liệu)
const GLOBAL_CONVERSIONS = {
  g: { kg: 1000 },
  ml: { l: 1000 },
};

// Quy đổi dự phòng khi nguyên liệu không khai báo đơn vị tương ứng trong data.json
const GENERIC_WEIGHT_MAP = {
  g: 1,
  kg: 1000,
  bó: 300,
  quả: 120,
  trái: 120,
  củ: 100,
};

function normalizeUnit(unit) {
  return String(unit || "")
    .trim()
    .toLowerCase();
}

/**
 * Tìm tỷ lệ quy đổi dạng phân số { num, den } sao cho:
 * 1 `unit` = (num / den) * `default_unit`
 *
 * Quy ước trong data.json:
 * - Nếu conversions có chứa key trùng default_unit (VD: default_unit="bó", conversions={ "bó": 300, "g": 1, "kg": 1000 }),
 *   mọi giá trị đều tính theo gram -> tỷ lệ = conversions[unit] / conversions[default_unit].
 * - Nếu không có key trùng default_unit (VD: default_unit="g", conversions={ "bó": 300, "kg": 1000 }),
 *   conversions[unit] là hệ số trực tiếp quy về default_unit (den = 1).
 */
function getRatio(ing, unit) {
  const u = normalizeUnit(unit);
  const def = normalizeUnit(ing?.default_unit);
  if (!u || !def) return null;
  if (u === def) return { num: 1, den: 1 };

  const conv = ing.conversions;
  if (conv && conv[u] !== undefined) {
    const base = conv[def] !== undefined ? conv[def] : 1;
    return { num: conv[u], den: base };
  }

  const globalFactor = GLOBAL_CONVERSIONS[def]?.[u];
  if (globalFactor !== undefined) {
    return { num: globalFactor, den: 1 };
  }

  return null;
}

// Danh sách đơn vị UI được phép cho người dùng chọn
export function getSupportedUnits(ing) {
  const units = new Set([ing.default_unit]);
  Object.keys(ing.conversions || {}).forEach((u) => units.add(u));
  Object.keys(GLOBAL_CONVERSIONS[ing.default_unit] || {}).forEach((u) =>
    units.add(u),
  );
  return [...units];
}

// User nhập -> default_unit (đưa vào userFridge)
export function toDefaultUnit(ing, amount, unit) {
  const ratio = getRatio(ing, unit);
  if (!ratio) {
    throw new Error(`Chưa hỗ trợ đơn vị "${unit}" cho ${ing.name}`);
  }
  return (amount * ratio.num) / ratio.den;
}

// default_unit -> đơn vị hiển thị (đọc kết quả thuật toán)
export function fromDefaultUnit(ing, amount, unit) {
  const ratio = getRatio(ing, unit);
  if (!ratio) {
    throw new Error(`Chưa hỗ trợ đơn vị "${unit}" cho ${ing.name}`);
  }
  return (amount * ratio.den) / ratio.num;
}

// Dùng cho danh sách đi chợ: đơn vị đếm được thì làm tròn lên
const COUNTABLE_UNITS = [
  "bó",
  "quả",
  "trái",
  "củ",
  "tép",
  "nhánh",
  "cây",
  "miếng",
  "con",
  "ổ",
  "gói",
  "hộp",
  "hũ",
  "lon",
  "cái",
  "bắp",
  "bông",
  "chiếc",
  "khúc",
  "viên",
];

export function formatForShopping(
  ing,
  amountInDefault,
  unit = ing.default_unit,
) {
  const value = fromDefaultUnit(ing, amountInDefault, unit);
  return COUNTABLE_UNITS.includes(normalizeUnit(unit))
    ? Math.ceil(value)
    : Math.round(value);
}

/**
 * Quy đổi số lượng từ đơn vị bất kỳ về default_unit của nguyên liệu (hỗ trợ cả quy đổi xấp xỉ)
 * @param {Object} ing - Nguyên liệu trong data.json
 * @param {number} amount - Số lượng hiện có
 * @param {string} fromUnit - Đơn vị hiện có
 * @returns {number} Số lượng xấp xỉ theo default_unit
 */
export function convertToDefaultUnitApprox(ing, amount, fromUnit) {
  const numAmount = Number(amount) || 0;
  if (
    !ing ||
    !fromUnit ||
    normalizeUnit(fromUnit) === normalizeUnit(ing.default_unit)
  ) {
    return numAmount;
  }

  try {
    const converted = toDefaultUnit(ing, numAmount, fromUnit);
    return Math.round(converted * 100) / 100;
  } catch {
    // Thử quy đổi xấp xỉ qua bảng dự phòng
  }

  const fromKey = normalizeUnit(fromUnit);
  const toKey = normalizeUnit(ing.default_unit);

  if (GENERIC_WEIGHT_MAP[fromKey] && GENERIC_WEIGHT_MAP[toKey]) {
    const converted =
      (numAmount * GENERIC_WEIGHT_MAP[fromKey]) / GENERIC_WEIGHT_MAP[toKey];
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
  if (
    !ing ||
    !toUnit ||
    normalizeUnit(toUnit) === normalizeUnit(ing.default_unit)
  ) {
    return numAmount;
  }

  try {
    const converted = fromDefaultUnit(ing, numAmount, toUnit);
    return Math.round(converted * 100) / 100;
  } catch {
    // Thử quy đổi xấp xỉ qua bảng dự phòng
  }

  const fromKey = normalizeUnit(ing.default_unit);
  const toKey = normalizeUnit(toUnit);

  if (GENERIC_WEIGHT_MAP[fromKey] && GENERIC_WEIGHT_MAP[toKey]) {
    const converted =
      (numAmount * GENERIC_WEIGHT_MAP[fromKey]) / GENERIC_WEIGHT_MAP[toKey];
    return Math.round(converted * 100) / 100;
  }

  return numAmount;
}
