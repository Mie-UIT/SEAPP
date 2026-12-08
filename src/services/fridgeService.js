/**
 * Nghiệp vụ Quản lý Kho Thực Phẩm / Tủ Lạnh:
 * 1. Thêm / Sửa / Xóa thực phẩm vào kho (LocalStorage).
 * 2. Tự động so sánh ngày hết hạn (chuẩn DD-MM-YYYY) để gán nhãn màu Đỏ / Vàng / Xanh.
 * 3. Xử lý phân loại Đồ ăn thừa (Leftovers) chỉ cảnh báo hạn dùng (warning_only: true).
 */

import {
  formatDate,
  toDayTimestamp,
  calculateExpiryDate,
  evaluateExpiryByDate,
} from "../utils/dateUtils.js";
import {
  getFridgeItems as getStoredFridgeItems,
  saveFridgeItems,
} from "./storageService.js";
import {
  convertFromDefaultUnitApprox,
  convertToDefaultUnitApprox,
  getSupportedUnits,
} from "./unitService.js";
import {
  logAddEvent,
  logUseEvent,
  logDiscardEvent,
} from "./activityLogService.js";

let itemSequence = 0;

/**
 * Sinh mã định danh duy nhất cho từng lô thực phẩm trong tủ lạnh
 * @returns {string}
 */
function generateItemId() {
  itemSequence += 1;
  return `item_${Date.now()}_${itemSequence}`;
}

export const INTEGER_UNITS = [
  "bó",
  "gói",
  "hũ",
  "hộp",
  "lon",
  "viên",
  "nhánh",
  "tép",
  "cây",
  "chiếc",
  "cái",
  "bông",
];

export const HALF_STEP_UNITS = [
  "quả",
  "trái",
  "củ",
  "miếng",
  "ổ",
  "khúc",
  "phần",
];

export const COUNTABLE_UNITS = [...INTEGER_UNITS, ...HALF_STEP_UNITS];

/**
 * Chuẩn hóa số lượng theo đơn vị:
 * - Nhóm nguyên (bó, gói, hũ, trứng...): số nguyên >= 1
 * - Nhóm nửa đơn vị (quả dưa leo, củ, trái, miếng...): bội số của 0.5 >= 0.5
 * @param {number} amount
 * @param {string} unit
 * @param {string} [name='']
 * @returns {number}
 */
export function normalizeAmountByUnit(amount, unit, name = "") {
  const num = Number(amount);
  if (!Number.isFinite(num) || num <= 0) return num;
  const normalizedUnit = String(unit || "")
    .trim()
    .toLowerCase();
  const isEgg =
    normalizedUnit === "quả" &&
    String(name || "")
      .toLowerCase()
      .includes("trứng");

  if (INTEGER_UNITS.includes(normalizedUnit) || isEgg) {
    return Math.max(1, Math.round(num));
  }
  if (HALF_STEP_UNITS.includes(normalizedUnit)) {
    return Math.max(0.5, Math.round(num * 2) / 2);
  }
  return Math.round(num * 100) / 100;
}

/**
 * Tìm nguyên liệu trong danh mục ingredients của data.json theo ingredient_id
 * @param {string} ingredientId
 * @param {Array} ingredientsCatalog
 * @returns {Object|null}
 */
export function findIngredientById(ingredientId, ingredientsCatalog = []) {
  if (!ingredientId || !Array.isArray(ingredientsCatalog)) return null;
  return ingredientsCatalog.find((ing) => ing.id === ingredientId) || null;
}

const UNIT_KEYWORD_RULES = [
  { unit: "bông", keywords: ["bông cải", "nấm tuyết"] },
  { unit: "g", keywords: ["lá chanh"] },
  { unit: "cái", keywords: ["đùi gà"] },
  { unit: "viên", keywords: ["bò viên", "cá viên"] },
  { unit: "chiếc", keywords: ["lạp xưởng"] },
  { unit: "khúc", keywords: ["mía"] },
  {
    unit: "bó",
    keywords: [
      "rau cải",
      "cải thìa",
      "cải ngọt",
      "cải xanh",
      "cải bó xôi",
      "rau muống",
      "rau ngót",
      "mồng tơi",
      "rau dền",
      "rau răm",
      "húng lủi",
      "rau thơm",
      "xà lách",
      "tần ô",
      "rau đắng",
      "ngò om",
      "ngò gai",
      "rau má",
    ],
  },
  {
    unit: "nhánh",
    keywords: ["hành lá", "ngò rí", "gừng", "nghệ", "riềng", "lá lốt"],
  },
  { unit: "cây", keywords: ["sả", "xúc xích", "cần tây"] },
  {
    unit: "quả",
    keywords: [
      "trứng",
      "chanh",
      "ớt",
      "cà chua",
      "bí đỏ",
      "bí đao",
      "dưa leo",
      "đậu bắp",
      "táo",
      "cam",
      "chuối",
      "bơ",
      "xoài",
      "ổi",
      "thơm",
      "dứa",
    ],
  },
  {
    unit: "củ",
    keywords: [
      "hành tím",
      "hành tây",
      "tỏi",
      "cà rốt",
      "khoai tây",
      "khoai lang",
      "khoai môn",
      "củ cải",
      "su hào",
      "củ sắn",
    ],
  },
  {
    unit: "ml",
    keywords: [
      "nước mắm",
      "nước tương",
      "nước dừa",
      "sữa tươi",
      "sữa đậu nành",
      "dầu ăn",
      "dầu hào",
      "dầu mè",
      "giấm",
      "mật ong",
      "rượu nấu ăn",
      "nước lọc",
    ],
  },
  {
    unit: "gói",
    keywords: [
      "mì gói",
      "mì tôm",
      "mì ăn liền",
      "miến",
      "hủ tiếu khô",
      "lá kim",
      "rong biển cuộn",
      "bột nêm",
      "hạt nêm",
    ],
  },
  { unit: "hũ", keywords: ["sữa chua", "sa tế", "chao", "mắm tôm"] },
  { unit: "ổ", keywords: ["bánh mì"] },
  { unit: "miếng", keywords: ["đậu hũ", "đậu phụ", "chả lụa"] },
  {
    unit: "hộp",
    keywords: ["thịt hộp", "cá mòi", "pate", "phô mai", "bơ thực vật"],
  },
  { unit: "lon", keywords: ["nước cốt dừa", "nước ngọt", "bia"] },
  {
    unit: "g",
    keywords: [
      "thịt",
      "sườn",
      "ba chỉ",
      "nạc",
      "bò",
      "gà",
      "heo",
      "cá",
      "tôm",
      "mực",
      "nghêu",
      "sò",
      "nấm",
      "bắp cải",
      "giá đỗ",
      "đậu đũa",
      "gạo",
      "bún",
      "phở",
      "bột",
      "đường",
      "muối",
      "tiêu",
      "kimchi",
    ],
  },
];

/**
 * Suy luận đơn vị tính mặc định tự nhiên theo tên thực phẩm / danh mục
 * (Ví dụ: "rau cải thìa" -> "bó", "trứng gà" -> "quả", "sữa tươi" -> "ml", "thịt bò" -> "g")
 * @param {string} name - Tên thực phẩm
 * @param {string} [category=''] - Danh mục thực phẩm
 * @param {Object} [options={}] - { isLeftover?: boolean, catalogItem?: Object, ingredientsCatalog?: Array }
 * @returns {string} Đơn vị mặc định phù hợp
 */
export function inferDefaultUnit(name = "", category = "", options = {}) {
  const {
    isLeftover = false,
    catalogItem = null,
    ingredientsCatalog = [],
  } = options;

  if (catalogItem && catalogItem.default_unit) {
    return catalogItem.default_unit;
  }

  const normalizedName = String(name || "")
    .trim()
    .toLowerCase();
  if (
    normalizedName &&
    Array.isArray(ingredientsCatalog) &&
    ingredientsCatalog.length > 0
  ) {
    const matched = ingredientsCatalog.find(
      (ing) =>
        ing && ing.name && ing.name.trim().toLowerCase() === normalizedName,
    );
    if (matched && matched.default_unit) {
      return matched.default_unit;
    }
  }

  if (isLeftover) {
    return "phần";
  }

  for (const rule of UNIT_KEYWORD_RULES) {
    if (rule.keywords.some((kw) => normalizedName.includes(kw))) {
      return rule.unit;
    }
  }

  // Fallback tổng quát nếu tên có chữ "rau" nhưng không nằm trong danh sách cân ký
  if (normalizedName.includes("rau")) {
    return "bó";
  }
  if (normalizedName.includes("sữa") || normalizedName.includes("nước")) {
    return "ml";
  }

  const normalizedCat = String(category || "")
    .trim()
    .toLowerCase();
  if (normalizedCat.includes("trứng")) return "quả";
  if (normalizedCat.includes("đồ uống") || normalizedCat.includes("sữa"))
    return "ml";
  if (normalizedCat.includes("đồ ăn thừa")) return "phần";

  return "g";
}

/**
 * Trả về danh sách các đơn vị phù hợp nhất cho một nguyên liệu để hiển thị trên UI dropdown.
 * Phần tử đầu tiên là đơn vị tự nhiên ưu tiên (ví dụ: Dưa leo -> ['quả', 'g', 'kg'], Rau -> ['bó', 'g', 'kg']).
 * @param {string} name
 * @param {string} [category='']
 * @param {Object} [options={}] - { isLeftover?: boolean, catalogItem?: Object }
 * @returns {Array<string>}
 */
export function getAllowedUnitsForIngredient(
  name = "",
  category = "",
  options = {},
) {
  const { isLeftover = false, catalogItem = null } = options;

  if (
    isLeftover ||
    String(category || "")
      .trim()
      .toLowerCase() === "đồ ăn thừa"
  ) {
    return ["phần", "hộp", "g"];
  }

  // Suy luận đơn vị tự nhiên theo tên (không bị ép cứng bởi default_unit='g' của công thức)
  const naturalUnit = inferDefaultUnit(name, category, { isLeftover: false });
  const catalogUnit = catalogItem?.default_unit;
  const convUnits = catalogItem?.conversions
    ? Object.keys(catalogItem.conversions)
    : [];

  let baseList;
  if (naturalUnit === "bó") {
    baseList = ["bó", "g", "kg"];
  } else if (naturalUnit === "quả" || naturalUnit === "trái") {
    const isEgg = String(name || "")
      .toLowerCase()
      .includes("trứng");
    baseList = isEgg ? ["quả"] : [naturalUnit, "g", "kg"];
  } else if (naturalUnit === "củ") {
    const isGarlic = String(name || "")
      .toLowerCase()
      .includes("tỏi");
    baseList = isGarlic ? ["củ", "tép", "g", "kg"] : ["củ", "g", "kg"];
  } else if (naturalUnit === "nhánh") {
    baseList = ["nhánh", "bó", "g"];
  } else if (naturalUnit === "ml" || naturalUnit === "l") {
    baseList = ["ml", "l"];
  } else if (["gói", "hũ", "ổ", "lon"].includes(naturalUnit)) {
    baseList = [naturalUnit];
  } else if (
    ["miếng", "cây", "hộp", "chiếc", "cái", "viên", "bông", "khúc"].includes(
      naturalUnit,
    )
  ) {
    baseList =
      naturalUnit === "bông" ? ["bông", "g", "kg"] : [naturalUnit, "g"];
  } else {
    baseList = ["g", "kg"];
  }

  const merged = [
    ...(catalogUnit && !baseList.includes(catalogUnit) ? [catalogUnit] : []),
    ...baseList,
    ...convUnits,
  ];

  // Đảm bảo naturalUnit ưu tiên đứng đầu nếu nằm trong nhóm hợp lý (ví dụ quả cho Dưa leo, bó cho Rau cải thìa)
  const unique = Array.from(new Set(merged)).filter((unit) =>
    catalogItem?.default_unit
      ? getSupportedUnits(catalogItem).includes(unit)
      : true,
  );
  if (unique.includes(naturalUnit) && naturalUnit !== "g") {
    return [naturalUnit, ...unique.filter((u) => u !== naturalUnit)];
  }
  return unique;
}

/**
 * Tính toán tổng dinh dưỡng của lô thực phẩm dựa vào base_nutrition (trên 1 đơn vị) và số lượng
 * @param {Object|null} baseNutrition - { calories, protein, fat, carbs }
 * @param {number} amount - Số lượng thực phẩm
 * @returns {Object|null}
 */
export function calculateItemNutrition(baseNutrition, amount) {
  if (!baseNutrition || typeof baseNutrition !== "object") return null;
  const numAmount = Number(amount) || 0;
  return {
    calories:
      Math.round((Number(baseNutrition.calories) || 0) * numAmount * 100) / 100,
    protein:
      Math.round((Number(baseNutrition.protein) || 0) * numAmount * 100) / 100,
    fat: Math.round((Number(baseNutrition.fat) || 0) * numAmount * 100) / 100,
    carbs:
      Math.round((Number(baseNutrition.carbs) || 0) * numAmount * 100) / 100,
  };
}

/**
 * Quy đổi số lượng về default_unit trước khi nhân với base_nutrition
 * @param {Object|null} baseNutrition
 * @param {number} amount
 * @param {string} unit
 * @param {string} defaultUnit
 * @param {string|null} [ingredientId]
 * @param {string} [name]
 * @param {Object|null} [catalogItem]
 * @returns {Object|null}
 */
function calculateItemNutritionInDefault(
  baseNutrition,
  amount,
  unit,
  defaultUnit,
  ingredientId = null,
  name = "",
  catalogItem = null,
) {
  if (!baseNutrition || typeof baseNutrition !== "object") return null;
  const resolvedDefault =
    catalogItem?.default_unit || defaultUnit || unit || inferDefaultUnit(name);
  const ingRef = catalogItem || {
    id: ingredientId,
    name,
    default_unit: resolvedDefault,
  };
  let amountInDefault = Number(amount) || 0;
  if (unit && resolvedDefault && unit !== resolvedDefault) {
    try {
      amountInDefault = convertToDefaultUnitApprox(ingRef, amount, unit);
    } catch (error) {
      if (!(error instanceof TypeError)) throw error;
      return null;
    }
  }
  return calculateItemNutrition(baseNutrition, amountInDefault);
}

/**
 * Làm mới thông tin remaining_days, status (danger/warning/safe) và color_label (Đỏ/Vàng/Xanh)
 * của một item theo ngày đối chiếu
 * @param {Object} item
 * @param {string|Date} [referenceDate=new Date()]
 * @returns {Object}
 */
export function refreshItemStatus(item, referenceDate = new Date()) {
  const isLeftoverFlag = Boolean(item.is_leftover);
  const normalizedAdded = item.added_date
    ? formatDate(item.added_date)
    : formatDate(referenceDate);
  const normalizedExpiry = formatDate(item.expiry_date);
  const { remaining_days, status, color_label } = evaluateExpiryByDate(
    normalizedExpiry,
    referenceDate,
    isLeftoverFlag,
  );

  const baseNutrition = item.base_nutrition || null;
  const defaultUnit = item.default_unit || inferDefaultUnit(item.name);
  const totalNutrition =
    item.total_nutrition !== undefined
      ? item.total_nutrition
      : calculateItemNutritionInDefault(
          baseNutrition,
          item.amount,
          item.unit,
          defaultUnit,
          item.ingredient_id,
          item.name,
        );

  return {
    ...item,
    added_date: normalizedAdded,
    expiry_date: normalizedExpiry,
    remaining_days,
    status,
    color_label,
    base_nutrition: baseNutrition,
    total_nutrition: totalNutrition,
    is_leftover: isLeftoverFlag,
    warning_only: isLeftoverFlag, // Đồ ăn thừa chỉ cảnh báo hạn dùng
  };
}

/**
 * Lấy danh sách tất cả thực phẩm trong kho, đã cập nhật số ngày còn lại và sắp xếp ưu tiên đồ sắp hết hạn lên đầu
 * @param {string|Date} [referenceDate=new Date()]
 * @returns {Array}
 */
export function listFridgeItems(referenceDate = new Date()) {
  const items = getStoredFridgeItems().map((item) =>
    refreshItemStatus(item, referenceDate),
  );
  // Sắp xếp: Đồ ăn thừa lên trước, sau đó theo remaining_days tăng dần (sắp hết hạn lên đầu)
  items.sort((a, b) => {
    if (Boolean(a.is_leftover) !== Boolean(b.is_leftover)) {
      return a.is_leftover ? -1 : 1;
    }
    return a.remaining_days - b.remaining_days;
  });
  return items;
}

/**
 * Lấy riêng danh sách Đồ ăn thừa (Leftovers) - nhóm chỉ cảnh báo hạn dùng
 * @param {string|Date} [referenceDate=new Date()]
 * @returns {Array}
 */
export function getLeftoverItems(referenceDate = new Date()) {
  return listFridgeItems(referenceDate).filter((item) => item.is_leftover);
}

/**
 * Lấy riêng danh sách Nguyên liệu tươi sống/nguyên liệu thô trong kho
 * @param {string|Date} [referenceDate=new Date()]
 * @returns {Array}
 */
export function getRawIngredientItems(referenceDate = new Date()) {
  return listFridgeItems(referenceDate).filter((item) => !item.is_leftover);
}

/**
 * 1. THÊM THỰC PHẨM VÀO KHO (CREATE)
 * - Với Nguyên liệu thô (is_leftover = false): Tự động ánh xạ name, category, default_unit, safe_days từ data.json.
 * - Với Đồ ăn thừa (is_leftover = true): Cho phép truyền tên món thừa tự do (payload.name) hoặc ingredient_id,
 *   mặc định hạn bảo quản tối đa 2 ngày, gán warning_only = true (chỉ cảnh báo hạn dùng).
 *
 * @param {Object} payload
 * @param {string} [payload.ingredient_id] - Mã nguyên liệu chuẩn trong data.json (bắt buộc nếu là nguyên liệu thô)
 * @param {string} [payload.name] - Tên thực phẩm / tên món đồ ăn thừa
 * @param {number} payload.amount - Số lượng thực phẩm (> 0)
 * @param {string} [payload.unit] - Đơn vị tính (nếu là đồ ăn thừa tự nhập, mặc định 'phần')
 * @param {string|Date} [payload.added_date] - Ngày nhập kho (DD-MM-YYYY, mặc định là hôm nay)
 * @param {string|Date} [payload.expiry_date] - Ngày hết hạn (DD-MM-YYYY, nếu bỏ trống sẽ tự tính từ added_date + safe_days)
 * @param {boolean} [payload.is_leftover=false] - Đánh dấu là đồ ăn thừa (chỉ cảnh báo hạn dùng)
 * @param {boolean} [payload.merge_if_exists=false] - Nếu true, cộng dồn số lượng vào nguyên liệu cùng loại đã có
 * @param {Array} [ingredientsCatalog=[]] - Danh sách ingredients từ src/data/data.json
 * @param {string|Date} [referenceDate=new Date()] - Ngày tham chiếu để tính remaining_days
 * @returns {Object} Thực phẩm vừa được thêm hoặc cập nhật trong kho
 */
export function addFridgeItem(
  payload,
  ingredientsCatalog = [],
  referenceDate = new Date(),
) {
  if (!payload || typeof payload !== "object") {
    throw new Error("Dữ liệu thực phẩm thêm vào không hợp lệ.");
  }

  const {
    ingredient_id,
    name,
    amount,
    unit,
    added_date,
    expiry_date,
    is_leftover = false,
    merge_if_exists = false,
  } = payload;

  const isLeftoverFlag = Boolean(is_leftover);

  // Nếu là nguyên liệu thô thì bắt buộc phải có ingredient_id; nếu là Đồ ăn thừa thì có thể chỉ cần name hoặc ingredient_id
  if (
    !isLeftoverFlag &&
    (!ingredient_id || typeof ingredient_id !== "string")
  ) {
    throw new Error(
      "Nguyên liệu nấu ăn bắt buộc phải có mã nguyên liệu (ingredient_id).",
    );
  }
  if (isLeftoverFlag && !ingredient_id && (!name || !String(name).trim())) {
    throw new Error(
      "Đồ ăn thừa cần có tên món ăn (name) hoặc mã nguyên liệu (ingredient_id).",
    );
  }

  const numericAmount = Number(amount);
  if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
    throw new Error("Số lượng thực phẩm (amount) phải là một số lớn hơn 0.");
  }

  // Tra cứu thông tin chuẩn từ data.json (nếu có ingredient_id)
  const catalogItem = ingredient_id
    ? findIngredientById(ingredient_id, ingredientsCatalog)
    : null;
  if (!isLeftoverFlag && ingredientsCatalog.length > 0 && !catalogItem) {
    throw new Error(
      `Nguyên liệu "${ingredient_id}" không tồn tại trong danh mục data.json.`,
    );
  }

  const normalizedAddedDate = formatDate(added_date || referenceDate);

  // Đồ ăn thừa mặc định hạn dùng an toàn là 2 ngày nếu không chỉ định expiry_date riêng
  const defaultSafeDays = catalogItem ? catalogItem.safe_days : 2;
  const effectiveSafeDays = isLeftoverFlag
    ? Math.min(2, defaultSafeDays)
    : defaultSafeDays;

  const normalizedExpiryDate = expiry_date
    ? formatDate(expiry_date)
    : calculateExpiryDate(normalizedAddedDate, effectiveSafeDays);

  const { remaining_days, status, color_label } = evaluateExpiryByDate(
    normalizedExpiryDate,
    referenceDate,
    isLeftoverFlag,
  );

  const resolvedIngredientId = ingredient_id || `leftover_${Date.now()}`;
  const resolvedName = name
    ? String(name).trim()
    : catalogItem
      ? catalogItem.name
      : resolvedIngredientId;
  const resolvedCategory = isLeftoverFlag
    ? "Đồ ăn thừa"
    : catalogItem
      ? catalogItem.category
      : payload.category || "Khác";
  const resolvedUnit = unit
    ? String(unit).trim()
    : inferDefaultUnit(resolvedName, resolvedCategory, {
        isLeftover: isLeftoverFlag,
        catalogItem,
      });

  const finalAmount = normalizeAmountByUnit(
    numericAmount,
    resolvedUnit,
    resolvedName,
  );
  const resolvedDefaultUnit =
    catalogItem?.default_unit ||
    payload.default_unit ||
    inferDefaultUnit(resolvedName);
  const baseNutrition = catalogItem
    ? catalogItem.base_nutrition || null
    : payload.base_nutrition || null;
  const totalNutrition =
    calculateItemNutritionInDefault(
      baseNutrition,
      finalAmount,
      resolvedUnit,
      resolvedDefaultUnit,
      ingredient_id,
      resolvedName,
      catalogItem,
    ) ||
    payload.total_nutrition ||
    null;

  const lotId = generateItemId();
  // Ghi nhận sự kiện add kèm lot_id trước khi thực hiện gộp lô
  logAddEvent({
    lot_id: lotId,
    ingredient_id,
    amount: finalAmount,
    unit: resolvedUnit,
    expiry_date: normalizedExpiryDate,
  });

  const currentItems = getStoredFridgeItems();

  // Trường hợp gộp (merge) nếu cùng ingredient_id và cùng trạng thái is_leftover
  if (merge_if_exists && ingredient_id) {
    const matchingItems = currentItems
      .map((item, index) => ({ item, index }))
      .filter(
        ({ item }) =>
          item.ingredient_id === ingredient_id &&
          Boolean(item.is_leftover) === isLeftoverFlag,
      )
      .sort(
        (a, b) =>
          Number(b.item.unit === resolvedUnit) -
          Number(a.item.unit === resolvedUnit),
      );
    const existingMatch = matchingItems.find(({ item }) => {
      if (!item.unit || item.unit === resolvedUnit) return true;
      try {
        const ingredientRef = catalogItem || {
          id: ingredient_id,
          name: resolvedName,
          default_unit: resolvedDefaultUnit,
        };
        const amountInDefault = convertToDefaultUnitApprox(
          ingredientRef,
          finalAmount,
          resolvedUnit,
        );
        convertFromDefaultUnitApprox(
          ingredientRef,
          amountInDefault,
          item.unit,
        );
        return true;
      } catch (error) {
        if (error instanceof TypeError) return false;
        throw error;
      }
    });
    const existingIndex = existingMatch ? existingMatch.index : -1;

    if (existingIndex !== -1) {
      const existing = currentItems[existingIndex];
      const existingUnit = existing.unit || resolvedUnit;
      const ingredientRef = catalogItem || {
        id: ingredient_id,
        name: resolvedName,
        default_unit: resolvedDefaultUnit,
      };
      const addedInExistingUnit =
        resolvedUnit !== existingUnit
          ? convertFromDefaultUnitApprox(
              ingredientRef,
              convertToDefaultUnitApprox(
                ingredientRef,
                finalAmount,
                resolvedUnit,
              ),
              existingUnit,
            )
          : finalAmount;
      const mergedAmount = normalizeAmountByUnit(
        Number(existing.amount) + addedInExistingUnit,
        existingUnit,
        existing.name || resolvedName,
      );
      const mergedBaseNutrition = existing.base_nutrition || baseNutrition;
      const mergedDefaultUnit = existing.default_unit || resolvedDefaultUnit;
      const mergedTotalNutrition = calculateItemNutritionInDefault(
        mergedBaseNutrition,
        mergedAmount,
        existingUnit,
        mergedDefaultUnit,
        ingredient_id,
        existing.name || resolvedName,
        catalogItem,
      );
      // So sánh bằng timestamp để giữ đúng ngày hết hạn sớm hơn (hỗ trợ chuẩn DD-MM-YYYY qua các tháng)
      const earlierExpiry =
        toDayTimestamp(existing.expiry_date) <=
        toDayTimestamp(normalizedExpiryDate)
          ? formatDate(existing.expiry_date)
          : normalizedExpiryDate;

      const updatedItem = refreshItemStatus(
        {
          ...existing,
          amount: mergedAmount,
          base_nutrition: mergedBaseNutrition,
          total_nutrition: mergedTotalNutrition,
          expiry_date: earlierExpiry,
        },
        referenceDate,
      );

      currentItems[existingIndex] = updatedItem;
      saveFridgeItems(currentItems);
      return updatedItem;
    }
  }

  const newItem = {
    item_id: lotId,
    lot_id: lotId,
    ingredient_id: resolvedIngredientId,
    name: resolvedName,
    category: resolvedCategory,
    amount: finalAmount,
    unit: resolvedUnit,
    default_unit: resolvedDefaultUnit,
    base_nutrition: baseNutrition,
    total_nutrition: totalNutrition,
    added_date: normalizedAddedDate,
    expiry_date: normalizedExpiryDate,
    remaining_days,
    status,
    color_label,
    is_leftover: isLeftoverFlag,
    warning_only: isLeftoverFlag,
  };

  currentItems.push(newItem);
  saveFridgeItems(currentItems);
  return newItem;
}

/**
 * 2. SỬA THÔNG TIN THỰC PHẨM TRONG KHO (UPDATE)
 * Cho phép sửa số lượng (amount), ngày hết hạn (expiry_date), trạng thái đồ ăn thừa (is_leftover) hoặc đổi nguyên liệu
 *
 * @param {string} itemId - Mã item_id của thực phẩm trong kho
 * @param {Object} updates - Các trường cần cập nhật { amount, expiry_date, added_date, is_leftover, ingredient_id, name, unit }
 * @param {Array} [ingredientsCatalog=[]] - Danh mục nguyên liệu từ data.json (nếu có đổi ingredient_id)
 * @param {string|Date} [referenceDate=new Date()] - Ngày tham chiếu
 * @returns {Object} Thực phẩm sau khi cập nhật
 */
export function updateFridgeItem(
  itemId,
  updates = {},
  ingredientsCatalog = [],
  referenceDate = new Date(),
) {
  if (!itemId) {
    throw new Error("Cần cung cấp item_id để cập nhật thực phẩm.");
  }

  const currentItems = getStoredFridgeItems();
  const index = currentItems.findIndex((item) => item.item_id === itemId);

  if (index === -1) {
    throw new Error(`Không tìm thấy thực phẩm với mã "${itemId}" trong kho.`);
  }

  const existingItem = currentItems[index];
  const nextItem = { ...existingItem };

  // Xác định TRẠNG THÁI ĐÍCH trước khi validate (tránh đọc nhầm giá trị is_leftover cũ)
  const wasLeftover = Boolean(existingItem.is_leftover);
  const targetIsLeftover =
    updates.is_leftover !== undefined
      ? Boolean(updates.is_leftover)
      : wasLeftover;
  const targetIngredientId =
    updates.ingredient_id !== undefined
      ? updates.ingredient_id
      : existingItem.ingredient_id;
  const toRaw = wasLeftover && !targetIsLeftover; // Đồ ăn thừa -> Nguyên liệu thô
  const toLeftover = !wasLeftover && targetIsLeftover; // Nguyên liệu thô -> Đồ ăn thừa

  const targetCatalogItem = findIngredientById(
    targetIngredientId,
    ingredientsCatalog,
  );

  // Nguyên liệu thô bắt buộc có ingredient_id chuẩn (không được dùng mã tạm leftover_xxx)
  if (!targetIsLeftover) {
    if (
      !targetIngredientId ||
      typeof targetIngredientId !== "string" ||
      targetIngredientId.startsWith("leftover_")
    ) {
      throw new Error(
        "Nguyên liệu nấu ăn bắt buộc phải có mã nguyên liệu (ingredient_id) hợp lệ trong danh mục.",
      );
    }
    if (ingredientsCatalog.length > 0 && !targetCatalogItem) {
      throw new Error(
        `Nguyên liệu "${targetIngredientId}" không tồn tại trong danh mục data.json.`,
      );
    }
  }

  // Nếu cập nhật sang nguyên liệu khác trong data.json, hoặc chuyển Đồ ăn thừa -> Nguyên liệu thô
  const ingredientChanged =
    updates.ingredient_id !== undefined &&
    updates.ingredient_id !== existingItem.ingredient_id;
  if (ingredientChanged || toRaw) {
    nextItem.ingredient_id = targetIngredientId;
    if (targetCatalogItem) {
      nextItem.name = targetCatalogItem.name;
      nextItem.category = targetCatalogItem.category;
      nextItem.unit = targetCatalogItem.default_unit;
      nextItem.base_nutrition = targetCatalogItem.base_nutrition || null;
    } else if (toRaw) {
      nextItem.category = "Khác";
    }
  }

  if (updates.name !== undefined) {
    nextItem.name = String(updates.name).trim();
  }

  if (updates.unit !== undefined) {
    nextItem.unit = String(updates.unit).trim();
  }

  if (updates.base_nutrition !== undefined) {
    nextItem.base_nutrition = updates.base_nutrition;
  }

  // Nếu cập nhật số lượng (hoặc đổi sang đơn vị đếm được)
  if (updates.amount !== undefined) {
    const numericAmount = Number(updates.amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      throw new Error(
        "Số lượng cập nhật (amount) phải lớn hơn 0. Nếu hết thực phẩm, hãy dùng hàm xóa.",
      );
    }
    nextItem.amount = normalizeAmountByUnit(
      numericAmount,
      nextItem.unit,
      nextItem.name,
    );
  } else if (updates.unit !== undefined) {
    nextItem.amount = normalizeAmountByUnit(
      nextItem.amount,
      nextItem.unit,
      nextItem.name,
    );
  }

  if (
    updates.amount !== undefined ||
    updates.unit !== undefined ||
    updates.ingredient_id !== undefined ||
    updates.base_nutrition !== undefined ||
    toRaw
  ) {
    const matchedCatalog = findIngredientById(
      nextItem.ingredient_id,
      ingredientsCatalog,
    );
    const nextDefaultUnit =
      nextItem.default_unit ||
      matchedCatalog?.default_unit ||
      inferDefaultUnit(nextItem.name);
    nextItem.total_nutrition = calculateItemNutritionInDefault(
      nextItem.base_nutrition,
      nextItem.amount,
      nextItem.unit,
      nextDefaultUnit,
      nextItem.ingredient_id,
      nextItem.name,
      matchedCatalog,
    );
  }

  // Nếu cập nhật ngày thêm (chuẩn hóa về DD-MM-YYYY)
  if (updates.added_date !== undefined) {
    nextItem.added_date = formatDate(updates.added_date);
  }

  // Nếu cập nhật ngày hết hạn (chuẩn hóa về DD-MM-YYYY)
  if (updates.expiry_date !== undefined) {
    nextItem.expiry_date = formatDate(updates.expiry_date);
  }

  // Đồng bộ cờ đồ ăn thừa theo trạng thái đích
  nextItem.is_leftover = targetIsLeftover;
  if (targetIsLeftover) {
    nextItem.category = "Đồ ăn thừa";
  }

  // Nguyên liệu thô -> Đồ ăn thừa: ép hạn bảo quản tối đa 2 ngày (giống addFridgeItem)
  // nếu người dùng không chỉ định expiry_date riêng. Giữ ngày sớm hơn để không kéo dài hạn dùng.
  if (toLeftover && updates.expiry_date === undefined) {
    const safeDays = targetCatalogItem ? targetCatalogItem.safe_days : 2;
    const leftoverExpiry = calculateExpiryDate(
      formatDate(referenceDate),
      Math.min(2, safeDays),
    );
    const currentExpiry = nextItem.expiry_date
      ? formatDate(nextItem.expiry_date)
      : null;
    nextItem.expiry_date =
      currentExpiry &&
      toDayTimestamp(currentExpiry) <= toDayTimestamp(leftoverExpiry)
        ? currentExpiry
        : leftoverExpiry;
  }

  // Tính lại remaining_days, status (danger / warning / safe) và color_label (Đỏ / Vàng / Xanh)
  const refreshedItem = refreshItemStatus(nextItem, referenceDate);
  currentItems[index] = refreshedItem;
  saveFridgeItems(currentItems);

  return refreshedItem;
}

/**
 * 3. XÓA THỰC PHẨM KHỎI KHO (DELETE)
 *
 * @param {string} itemId - Mã item_id cần xóa
 * @returns {boolean} Trả về true nếu xóa thành công, false nếu không tìm thấy
 */
export function deleteFridgeItem(itemId, options = { reason: "discard" }) {
  if (!itemId) return false;
  const currentItems = getStoredFridgeItems();
  const targetItem = currentItems.find((item) => item.item_id === itemId);
  const filteredItems = currentItems.filter((item) => item.item_id !== itemId);

  if (filteredItems.length === currentItems.length) {
    return false; // Không có phần tử nào bị xóa
  }

  if (targetItem && options?.reason !== "none" && options?.reason !== "use") {
    logDiscardEvent({
      lot_id: targetItem.lot_id || targetItem.item_id,
      ingredient_id: targetItem.ingredient_id,
      amount: targetItem.amount,
      unit: targetItem.unit,
    });
  }

  saveFridgeItems(filteredItems);
  return true;
}

/**
 * Xóa toàn bộ thực phẩm trong kho
 * @returns {Array} Mảng rỗng []
 */
export function clearFridge() {
  return saveFridgeItems([]);
}

/**
 * Phân nhóm thực phẩm trong kho theo 3 mức cảnh báo Đỏ (danger), Vàng (warning), Xanh (safe)
 * và danh sách riêng Đồ ăn thừa (leftovers)
 * @param {string|Date} [referenceDate=new Date()]
 * @returns {{ danger: Array, warning: Array, safe: Array, leftovers: Array, total: number }}
 */
export function getFridgeGroupedByStatus(referenceDate = new Date()) {
  const items = listFridgeItems(referenceDate);
  const grouped = {
    danger: [],
    warning: [],
    safe: [],
    leftovers: [],
    total: items.length,
  };

  items.forEach((item) => {
    if (item.is_leftover) {
      grouped.leftovers.push(item);
    }
    if (item.status === "danger") {
      grouped.danger.push(item);
    } else if (item.status === "warning") {
      grouped.warning.push(item);
    } else {
      grouped.safe.push(item);
    }
  });

  return grouped;
}

/**
 * Xuất danh sách nguyên liệu thô trong kho sang cấu trúc Map { [ingredient_id]: { amount, remaining_days } }
 * Loại bỏ Đồ ăn thừa (is_leftover === true) vì Đồ ăn thừa chỉ cảnh báo hạn dùng.
 *
 * @param {Array} [fridgeItems] - Nếu không truyền sẽ tự lấy từ kho hiện tại
 * @param {string|Date} [referenceDate=new Date()]
 * @returns {Object} { [ingredient_id]: { amount: number, remaining_days: number } }
 */
export function toUserFridgeMap(
  fridgeItems,
  catalogOrRefDate = [],
  referenceDate = new Date(),
) {
  const isCatalogArray = Array.isArray(catalogOrRefDate);
  const catalog = isCatalogArray ? catalogOrRefDate : [];
  const resolvedRefDate = isCatalogArray
    ? referenceDate
    : catalogOrRefDate || new Date();

  const catalogMap = new Map();
  catalog.forEach((ing) => {
    if (ing && ing.id) catalogMap.set(ing.id, ing);
  });

  const items = Array.isArray(fridgeItems)
    ? fridgeItems.map((item) => refreshItemStatus(item, resolvedRefDate))
    : listFridgeItems(resolvedRefDate);

  const fridgeMap = {};

  items.forEach((item) => {
    // Đồ ăn thừa (Leftovers) chỉ cảnh báo hạn dùng, không đưa vào map nguyên liệu thô
    if (item.is_leftover) {
      return;
    }

    const ingId = item.ingredient_id;
    const catalogItem = catalogMap.get(ingId);
    let amountInDefault;
    try {
      amountInDefault = catalogItem
        ? convertToDefaultUnitApprox(catalogItem, item.amount, item.unit)
        : Number(item.amount);
    } catch (error) {
      if (!(error instanceof TypeError)) throw error;
      console.warn(
        `Bỏ qua lô "${item.name}" (${item.amount} ${item.unit}) khi tính lượng trong tủ vì không có quy đổi đơn vị.`,
      );
      return;
    }

    if (!fridgeMap[ingId]) {
      fridgeMap[ingId] = {
        amount: Math.round(amountInDefault * 100) / 100,
        remaining_days: item.remaining_days,
        lots: [],
      };
    } else {
      fridgeMap[ingId].amount =
        Math.round((fridgeMap[ingId].amount + amountInDefault) * 100) / 100;
      fridgeMap[ingId].remaining_days = Math.min(
        fridgeMap[ingId].remaining_days,
        item.remaining_days,
      );
    }
    fridgeMap[ingId].lots.push({
      amount: Math.round(amountInDefault * 100) / 100,
      remaining_days: item.remaining_days,
    });
  });

  return fridgeMap;
}

// Gợi ý nguyên liệu thay thế tương đương khi thiếu nguyên liệu chính
export const INGREDIENT_SUBSTITUTES = {
  ing_001: ["ing_009", "ing_028", "ing_012"], // Rau ngót <-> Cải thìa, Mồng tơi, Rau muống
  ing_002: ["ing_010", "ing_005", "ing_043"], // Thịt nạc <-> Thịt băm, Ba chỉ, Thịt gà
  ing_003: ["ing_046"], // Hành tím <-> Hành tây
  ing_005: ["ing_002", "ing_010"], // Thịt ba chỉ <-> Thịt nạc, Thịt băm
  ing_009: ["ing_001", "ing_012", "ing_072"], // Rau cải thìa <-> Rau ngót, Rau muống, Bắp cải
  ing_010: ["ing_002", "ing_005"], // Thịt heo băm <-> Thịt nạc, Ba chỉ
  ing_012: ["ing_009", "ing_028", "ing_054"], // Rau muống <-> Cải thìa, Mồng tơi, Rau dền
  ing_015: ["ing_017", "ing_030", "ing_051"], // Cá thu <-> Cá bông lau, Điêu hồng, Cá nục
  ing_017: ["ing_015", "ing_030"],
  ing_025: ["ing_006", "ing_039"], // Trứng gà/vịt <-> Trứng cút, Đậu hũ
  ing_027: ["ing_055", "ing_002"], // Tôm tươi <-> Mực, Thịt nạc
  ing_028: ["ing_001", "ing_054", "ing_009"], // Mồng tơi <-> Rau ngót, Rau dền, Cải thìa
  ing_030: ["ing_015", "ing_017", "ing_051"],
  ing_031: ["ing_002", "ing_043"], // Thịt bò <-> Thịt nạc, Thịt gà
  ing_032: ["ing_033"], // Bông cải trắng <-> Bông cải xanh
  ing_033: ["ing_032", "ing_009"],
  ing_034: ["ing_040", "ing_062"], // Nấm rơm <-> Nấm đùi gà, Nấm đông cô
  ing_039: ["ing_025"], // Đậu hũ <-> Trứng
  ing_043: ["ing_060", "ing_002"], // Thịt gà <-> Đùi gà, Thịt nạc
  ing_046: ["ing_003"], // Hành tây <-> Hành tím
};

/**
 * Tìm danh sách nguyên liệu thay thế phù hợp khi thiếu nguyên liệu chính,
 * ưu tiên đưa nguyên liệu đang có sẵn trong tủ lạnh lên đầu.
 * @param {string} ingredientId
 * @param {Array} [catalog=[]]
 * @param {Array} [fridgeItems=[]]
 * @returns {Array<{id: string, name: string, inFridge: boolean}>}
 */
export function getIngredientSubstitutes(
  ingredientId,
  catalog = [],
  fridgeItems = [],
) {
  const subIds = INGREDIENT_SUBSTITUTES[ingredientId];
  if (!Array.isArray(subIds) || subIds.length === 0) return [];

  const fridgeSet = new Set(
    (Array.isArray(fridgeItems) ? fridgeItems : [])
      .filter((i) => !i.is_leftover && i.ingredient_id)
      .map((i) => i.ingredient_id),
  );

  const list = subIds
    .map((id) => {
      const ing = findIngredientById(id, catalog);
      if (!ing) return null;
      return { id: ing.id, name: ing.name, inFridge: fridgeSet.has(ing.id) };
    })
    .filter(Boolean);

  list.sort((a, b) => Number(b.inFridge) - Number(a.inFridge));
  return list;
}

/**
 * Trừ số lượng nguyên liệu đã dùng khi nấu xong khỏi tủ lạnh (LocalStorage).
 * Tự động ưu tiên trừ lô sắp hết hạn trước; nếu lượng còn lại <= 0 thì xóa khỏi kho.
 * @param {Array<{ingredient_id: string, amount: number}>} usages - Danh sách lượng dùng theo default_unit
 * @param {Array} [catalog=[]]
 * @param {string|Date} [referenceDate=new Date()]
 * @returns {{ updatedCount: number, removedCount: number }}
 */
export function deductFridgeIngredients(
  usages = [],
  catalog = [],
  referenceDate = new Date(),
) {
  if (!Array.isArray(usages) || usages.length === 0) {
    return { updatedCount: 0, removedCount: 0 };
  }

  const items = listFridgeItems(referenceDate);
  let updatedCount = 0;
  let removedCount = 0;

  usages.forEach(({ ingredient_id, amount }) => {
    let remainingToDeduct = Number(amount) || 0;
    if (!ingredient_id || remainingToDeduct <= 0) return;

    const catalogItem = findIngredientById(ingredient_id, catalog);
    const catNameLower = catalogItem?.name
      ? catalogItem.name.trim().toLowerCase()
      : "";
    // Lọc các lô nguyên liệu thô khớp mã hoặc khớp tên, sắp xếp theo remaining_days tăng dần (hết hạn sớm trừ trước)
    const matchingLots = items
      .filter(
        (it) =>
          !it.is_leftover &&
          (it.ingredient_id === ingredient_id ||
            (catNameLower &&
              it.name &&
              it.name.trim().toLowerCase() === catNameLower)),
      )
      .sort((a, b) => a.remaining_days - b.remaining_days);

    for (const lot of matchingLots) {
      if (remainingToDeduct <= 0) break;

      const deductInLotUnit = catalogItem
        ? convertFromDefaultUnitApprox(catalogItem, remainingToDeduct, lot.unit)
        : remainingToDeduct;

      const lotAmount = Number(lot.amount) || 0;
      const rawNext = Math.round((lotAmount - deductInLotUnit) * 100) / 100;
      const normalizedNext =
        rawNext > 0 ? normalizeAmountByUnit(rawNext, lot.unit, lot.name) : 0;

      if (rawNext <= 0.01 || normalizedNext <= 0) {
        // Trừ hết lô này -> xóa khỏi tủ lạnh và ghi nhận sự kiện use
        const fullLotInDefault = catalogItem
          ? lot.unit === catalogItem.default_unit
            ? lotAmount
            : deductInLotUnit > 0
              ? remainingToDeduct * (lotAmount / deductInLotUnit)
              : lotAmount
          : lotAmount;
        logUseEvent({
          lot_id: lot.lot_id || lot.item_id,
          ingredient_id: lot.ingredient_id || ingredient_id,
          amount: lotAmount,
          unit: lot.unit,
        });
        deleteFridgeItem(lot.item_id, { reason: "none" });
        removedCount += 1;
        remainingToDeduct = Math.max(
          0,
          Math.round((remainingToDeduct - fullLotInDefault) * 100) / 100,
        );
      } else {
        const usedInLotUnit = Math.max(
          0,
          Math.round((lotAmount - normalizedNext) * 100) / 100,
        );
        logUseEvent({
          lot_id: lot.lot_id || lot.item_id,
          ingredient_id: lot.ingredient_id || ingredient_id,
          amount: usedInLotUnit,
          unit: lot.unit,
        });
        updateFridgeItem(
          lot.item_id,
          { amount: normalizedNext },
          catalog,
          referenceDate,
        );
        updatedCount += 1;
        remainingToDeduct = 0;
      }
    }
  });

  return { updatedCount, removedCount };
}
