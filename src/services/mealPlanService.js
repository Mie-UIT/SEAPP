/**
 * mealPlanService.js [F2 - Bàn ăn dinh dưỡng, F4 - Khẩu phần]
 *
 * Xếp thực đơn nhiều ngày (mặc định 7 ngày x 3 bữa). Hàm thuần: không đọc/ghi storage,
 * không sửa object đầu vào.
 *
 * Nguyên tắc:
 *  - Món dùng nguyên liệu sắp hết hạn được ưu tiên và xếp vào các ngày gần nhất.
 *    Hàng trong tủ chỉ dùng được cho ngày D nếu remaining_days >= D (D = 0 là hôm nay).
 *  - Không lặp món trong 2 ngày liền (và không lặp trong cùng ngày). Nếu hết món để chọn thì
 *    nới lỏng quy tắc này, có ghi vào `warnings`.
 *  - Ghép bữa theo `meal_type` (sáng/trưa/tối) và `recipe_type` (vai trò: món mặn, canh, rau...).
 *    Công thức thiếu `meal_type` được coi là dùng được cho mọi bữa.
 *  - Mỗi bữa có số người riêng (F4). Lượng nguyên liệu dùng từ tủ được nhân theo số người.
 *  - Nếu có mục tiêu calo (nutritionService), ưu tiên bữa có calo mỗi người gần mục tiêu của bữa đó.
 *
 * Tinh bột (cơm/bún/mì) cho bữa ghép — hai mức:
 *  - Mức đơn giản (mặc định, không cần `ingredientCatalog`): cộng thẳng một con số kcal ước tính
 *    (DEFAULT_STAPLE_CALORIES), không tính vào danh sách đi chợ. Hành vi giữ nguyên như trước (200kcal)
 *  - Mức đầy đủ (truyền `ingredientCatalog`): chọn một NGUYÊN LIỆU THẬT trong catalog (mặc định
 *    Gạo tẻ, có thể đổi sang Bún tươi hoặc Mì tôm qua `mealStaples`), tính calo từ chính
 *    base_nutrition của nguyên liệu đó, và gắn vào `meal.staple_ingredient` để
 *    weeklyShoppingService.js tính luôn vào danh sách đi chợ — thứ mà mức đơn giản không làm được.
 *
 * Dạng kết quả (weeklyShoppingService đọc đúng dạng này, và Frontend có thể sửa tay rồi truyền lại):
 *   {
 *     days: [{
 *       day: 0,                              // 0 = hôm nay
 *       meals: [{
 *         slot: 'sang' | 'trua' | 'toi',
 *         servings: 2,                       // số người của bữa này
 *         recipes: [{ recipe_id, name, role, calories_per_person }],
 *         staple_calories: 200,              // phần cơm/tinh bột mỗi người (0 nếu không có)
 *         staple_ingredient: { ingredient_id: 'ing_078', amount_per_person: 150 } | null,
 *                                            // CHỈ có giá trị khi dùng ingredientCatalog (mức đầy đủ);
 *                                            // amount_per_person theo default_unit của nguyên liệu đó
 *         calories: 650,                     // calo MỖI NGƯỜI của cả bữa
 *         calories_complete: true,           // false nếu có món thiếu dữ liệu calo
 *         uses_expiring: ['ing_012'],        // nguyên liệu sắp hết hạn được dùng trong bữa
 *         locked: false
 *       }],
 *       calories: 1800, target_calories: 1850 | null, uses_expiring: [...]
 *     }],
 *     summary: { unused_expiring: [{ ingredient_id, remaining_days, initial_amount, leftover_amount }] },
 *     warnings: [{ type, day, slot, ... }]
 *   }
 */
import { assertValidServings, scaleAmount } from './recipeScaling.js';

export const SLOTS = ['sang', 'trua', 'toi'];

// Tỷ lệ calo mỗi bữa trong ngày (tự chuẩn hóa nếu chỉ xếp một vài bữa)
export const DEFAULT_CALORIE_SHARE = { sang: 0.25, trua: 0.4, toi: 0.35 };

// Cấu trúc bữa ăn: danh sách mẫu thử theo thứ tự; mỗi mẫu là các vai trò cần ghép
//   complete = món ăn một mình (is_complete_meal), main = món mặn/xào, soup = canh, veg = rau, side = ăn kèm
export const DEFAULT_TEMPLATES = {
    sang: [['complete'], ['main']],
    trua: [['complete'], ['main', 'soup', 'veg']],
    toi: [['complete'], ['main', 'soup', 'veg']]
};

// Tỷ lệ calo của từng vai trò trong một bữa ghép (không tính tinh bột)
export const ROLE_CALORIE_SHARE = { main: 0.5, soup: 0.25, veg: 0.25, side: 0.1 };

// Ước tính 1 chén cơm cho mỗi người ở bữa trưa/tối khi bữa là mâm ghép (mức đơn giản).
// Đặt `staple: null` để tắt.
export const DEFAULT_STAPLE_CALORIES = 200;
const STAPLE_SLOTS = ['trua', 'toi'];

/**
 * Mức đầy đủ: các nguyên liệu tinh bột được phép chọn thay cơm, và lượng mặc định mỗi người
 * (theo default_unit của chính nguyên liệu đó trong data.json). Đây là ước lượng của app,
 * Data dev có thể chỉnh lại:
 *   - Gạo tẻ (ing_078): 150 g  (≈ 195 kcal, gần với mức 200 kcal của DEFAULT_STAPLE_CALORIES)
 *   - Bún tươi (ing_022): 200 g (≈ 220 kcal)
 *   - Mì tôm (ing_065): 1 gói  (≈ 350 kcal — một gói là khẩu phần tự nhiên của món này)
 * Lưu ý: data.json hiện còn một mục tên "Mì gói" (ing_073) nhìn giống hệt Mì tôm (ing_065) —
 * có thể là lỗi trùng dữ liệu, nhóm nên nhờ Data dev xác nhận. Danh sách này cố ý không gồm nó.
 */
export const DEFAULT_STAPLE_OPTIONS = ['ing_078', 'ing_022', 'ing_065'];
export const DEFAULT_STAPLE_AMOUNTS = { ing_078: 150, ing_022: 200, ing_065: 1 };

// Trọng số chấm điểm (có thể ghi đè qua options.weights)
export const DEFAULT_WEIGHTS = {
    expiry: 3,     // dùng nguyên liệu sắp hết hạn
    calorie: 1,    // calo bữa gần mục tiêu
    coverage: 0.3, // tận dụng nguyên liệu đang có trong tủ
    repeat: 0.5    // trừ điểm mỗi lần món đã xuất hiện trong kế hoạch
};

const EPSILON = 1e-9;
const RELAX_PENALTY = 1;     // trừ điểm cho mỗi mức nới lỏng quy tắc lặp món
const AVOID_PENALTY = 2.5;   // trừ điểm mạnh các món vừa xuất hiện khi ấn "Tạo lại"
const JITTER = 0.45;         // độ xáo trộn tối đa khi có seed
const MAX_DAYS = 31;

// ---------------------------------------------------------------------------
// Tiện ích nhận diện công thức
// ---------------------------------------------------------------------------

function normalizeText(value) {
    return String(value ?? '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd')
        .toLowerCase()
        .trim();
}

/**
 * Vai trò của công thức trong bữa ăn: 'complete' | 'main' | 'soup' | 'veg' | 'side'.
 *  - is_complete_meal === true  -> 'complete'
 *  - is_complete_meal === false -> theo recipe_type (nhưng "Món chính" coi là 'main')
 *  - chưa có is_complete_meal   -> theo recipe_type ("Món chính" tạm coi là 'complete')
 *  - recipe_type lạ hoặc thiếu  -> 'main'
 */
export function getRecipeRole(recipe) {
    if (recipe?.is_complete_meal === true) return 'complete';

    const type = normalizeText(recipe?.recipe_type);
    if (type.includes('canh')) return 'soup';
    if (type.includes('rau')) return 'veg';
    if (type.includes('kem')) return 'side';
    if (type.includes('chinh')) return recipe?.is_complete_meal === false ? 'main' : 'complete';
    return 'main';
}

const SLOT_ALIASES = {
    sang: 'sang', breakfast: 'sang',
    trua: 'trua', lunch: 'trua',
    toi: 'toi', dinner: 'toi'
};

/**
 * Các bữa mà công thức dùng được. Thiếu meal_type (hoặc không có giá trị nào nhận ra được)
 * thì coi là dùng được cho mọi bữa.
 */
export function getRecipeSlots(recipe) {
    const raw = recipe?.meal_type;
    const list = Array.isArray(raw) ? raw : (raw === undefined || raw === null ? [] : [raw]);
    const slots = list
        .map(item => SLOT_ALIASES[normalizeText(item)])
        .filter(Boolean);
    return slots.length > 0 ? [...new Set(slots)] : [...SLOTS];
}

function getCaloriesPerPortion(recipe) {
    const calories = recipe?.nutrition_per_portion?.calories;
    return typeof calories === 'number' && Number.isFinite(calories) ? calories : null;
}

export function mealKey(day, slot) {
    return `${day}:${slot}`;
}

function parseMealKey(key) {
    const match = /^(\d+):(\w+)$/.exec(key);
    if (!match) throw new TypeError(`Khóa bữa ăn không hợp lệ: "${key}" (cần dạng "ngày:bữa", ví dụ "0:trua")`);
    return { day: Number(match[1]), slot: match[2] };
}

// ---------------------------------------------------------------------------
// Tủ lạnh mô phỏng
// ---------------------------------------------------------------------------

function createStock(fridge) {
    const stock = new Map();
    for (const [ingredientId, item] of Object.entries(fridge ?? {})) {
        const amount = item?.amount;
        if (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0) continue;
        const days = item.remaining_days;
        stock.set(ingredientId, {
            initial: amount,
            remaining: amount,
            remaining_days: typeof days === 'number' && !Number.isNaN(days) ? days : Infinity
        });
    }
    return stock;
}

function cloneStock(stock) {
    const copy = new Map();
    for (const [id, lot] of stock) copy.set(id, { ...lot });
    return copy;
}

// Càng gần hết hạn thì trọng số càng cao: 0 ngày -> 1, 1 ngày -> 0.5, 3 ngày -> 0.25...
function urgencyWeight(remainingDays) {
    return Number.isFinite(remainingDays) ? 1 / (1 + Math.max(0, remainingDays)) : 0;
}

/**
 * Dự tính việc dùng tủ cho một công thức vào ngày `day` với `servings` người.
 * Không thay đổi stock; dùng applyUsage để trừ thật.
 */
function previewUsage(recipe, servings, day, stock) {
    const lines = [];
    let expiryScore = 0;
    let coverageSum = 0;

    for (const req of recipe.ingredients_required) {
        const need = scaleAmount(req.amount, recipe, servings);
        const lot = stock.get(req.ingredient_id);
        let used = 0;
        if (lot && lot.remaining_days >= day && lot.remaining > EPSILON) {
            used = Math.min(lot.remaining, need);
        }
        if (used > 0 && lot.initial > 0) {
            // phần đáng giá: tỷ lệ lô sắp hết hạn được "cứu" nhờ món này
            expiryScore += urgencyWeight(lot.remaining_days) * (used / lot.initial);
        }
        coverageSum += need > 0 ? used / need : 1;
        lines.push({ ingredient_id: req.ingredient_id, used, lot });
    }

    const count = recipe.ingredients_required.length;
    return { lines, expiryScore, coverage: count > 0 ? coverageSum / count : 0 };
}

function applyUsage(lines) {
    for (const line of lines) {
        if (line.used > 0) line.lot.remaining -= line.used;
    }
}

// ---------------------------------------------------------------------------
// Số ngẫu nhiên có seed (chỉ để "Tạo lại" ra thực đơn khác, vẫn tái lập được)
// ---------------------------------------------------------------------------

function createRng(seed) {
    if (seed === null || seed === undefined) return null;
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6D2B79F5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

// ---------------------------------------------------------------------------
// Kiểm tra đầu vào
// ---------------------------------------------------------------------------

function validateOptions({ recipes, days, slots, dailyTarget, calorieShare }) {
    if (!Array.isArray(recipes)) throw new TypeError('recipes phải là một mảng công thức');
    for (const recipe of recipes) {
        if (!recipe || !Array.isArray(recipe.ingredients_required)) {
            throw new TypeError(`Công thức "${recipe?.id ?? '?'}" thiếu ingredients_required (phải là mảng)`);
        }
    }
    if (!Number.isInteger(days) || days < 1 || days > MAX_DAYS) {
        throw new RangeError(`days phải là số nguyên từ 1 đến ${MAX_DAYS} (nhận được: ${String(days)})`);
    }
    if (!Array.isArray(slots) || slots.length === 0 || slots.some(slot => !SLOTS.includes(slot))
        || new Set(slots).size !== slots.length) {
        throw new TypeError(`slots phải là mảng không rỗng, không trùng, gồm các giá trị: ${SLOTS.join(', ')}`);
    }
    if (dailyTarget !== null && dailyTarget !== undefined) {
        const calories = dailyTarget.calories;
        if (typeof calories !== 'number' || !Number.isFinite(calories) || calories <= 0) {
            throw new TypeError('dailyTarget.calories phải là số lớn hơn 0');
        }
    }
    for (const slot of slots) {
        const share = calorieShare?.[slot] ?? DEFAULT_CALORIE_SHARE[slot];
        if (typeof share !== 'number' || !Number.isFinite(share) || share <= 0) {
            throw new TypeError(`calorieShare.${slot} phải là số lớn hơn 0`);
        }
    }
}

function buildIngredientCatalogMap(ingredientCatalog) {
    if (ingredientCatalog instanceof Map) return ingredientCatalog;
    if (Array.isArray(ingredientCatalog)) return new Map(ingredientCatalog.map(item => [item.id, item]));
    throw new TypeError('ingredientCatalog phải là một mảng nguyên liệu (từ data.json) hoặc Map theo id');
}

/**
 * Kiểm tra nhóm tham số "tinh bột mức đầy đủ". Chỉ được gọi khi ingredientCatalog có giá trị
 * (useIngredientStaple === true); khi đó mọi id nhắc tới (stapleOptions, defaultStapleIngredientId,
 * mealStaples) phải tồn tại trong catalog, có base_nutrition.calories và default_unit hợp lệ, và
 * stapleAmounts phải có đúng một lượng dương cho mỗi id trong stapleOptions.
 */
function validateStapleIngredientOptions({ catalogById, stapleOptions, stapleAmounts, defaultStapleIngredientId, mealStaples }) {
    if (!Array.isArray(stapleOptions) || stapleOptions.length === 0) {
        throw new TypeError('stapleOptions phải là một mảng ingredient_id không rỗng');
    }
    for (const id of stapleOptions) {
        const item = catalogById.get(id);
        if (!item) throw new RangeError(`stapleOptions có ingredient_id không tồn tại trong ingredientCatalog: "${id}"`);
        if (typeof item.base_nutrition?.calories !== 'number' || !Number.isFinite(item.base_nutrition.calories)) {
            throw new TypeError(`Nguyên liệu "${id}" trong stapleOptions thiếu base_nutrition.calories hợp lệ`);
        }
        const amount = stapleAmounts?.[id];
        if (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0) {
            throw new TypeError(`stapleAmounts["${id}"] phải là số lớn hơn 0 (nhận được: ${String(amount)})`);
        }
    }
    if (defaultStapleIngredientId !== null && !stapleOptions.includes(defaultStapleIngredientId)) {
        throw new RangeError(`defaultStapleIngredientId "${defaultStapleIngredientId}" phải nằm trong stapleOptions, hoặc là null`);
    }
    for (const [key, value] of Object.entries(mealStaples ?? {})) {
        parseMealKey(key);
        if (value !== null && value !== 'none' && !stapleOptions.includes(value)) {
            throw new RangeError(`mealStaples["${key}"] = "${value}" phải nằm trong stapleOptions, hoặc là null/'none'`);
        }
    }
}

function computeSlotTargets(dailyCalories, slots, calorieShare) {
    if (dailyCalories === null || dailyCalories === undefined) return null;
    const shares = slots.map(slot => calorieShare?.[slot] ?? DEFAULT_CALORIE_SHARE[slot]);
    const total = shares.reduce((sum, value) => sum + value, 0);
    return Object.fromEntries(slots.map((slot, i) => [slot, (dailyCalories * shares[i]) / total]));
}

const round2 = value => Math.round(value * 100) / 100;

// ---------------------------------------------------------------------------
// Hàm chính
// ---------------------------------------------------------------------------

/**
 * Xếp thực đơn nhiều ngày.
 *
 * @param {Object}  options
 * @param {Array}   options.recipes - Công thức từ data.json (cần base_portion, ingredients_required)
 * @param {Object}  [options.fridge] - { ingredient_id: { amount, remaining_days } } theo default_unit
 * @param {number}  [options.servings=1] - Số người mặc định mỗi bữa
 * @param {Object}  [options.mealServings] - Ghi đè số người từng bữa: { "0:trua": 3 }
 * @param {{calories:number}} [options.dailyTarget] - Mục tiêu calo mỗi người mỗi ngày (calculateDailyTarget)
 * @param {number}  [options.days=7] - Số ngày cần xếp
 * @param {string[]} [options.slots] - Các bữa cần xếp (mặc định cả 3 bữa)
 * @param {Object}  [options.locked] - Bữa đã khóa: { "0:trua": ["rec_001", "rec_004"] }
 * @param {boolean} [options.vegetarianOnly=false] - Chỉ dùng món có is_vegetarian === true
 * @param {number}  [options.expiringWithinDays=3] - Ngưỡng coi là "sắp hết hạn" khi gắn nhãn uses_expiring
 * @param {{calories:number}|null} [options.staple] - Mức ĐƠN GIẢN: calo cơm mỗi người ở bữa
 *   trưa/tối ghép; null để tắt. Bỏ qua hoàn toàn nếu có truyền `ingredientCatalog` (khi đó dùng
 *   mức ĐẦY ĐỦ bên dưới thay thế).
 * @param {Array|Map} [options.ingredientCatalog] - Mức ĐẦY ĐỦ: danh mục nguyên liệu (data.ingredients
 *   hoặc Map theo id). Có truyền tham số này thì bữa trưa/tối ghép sẽ chọn một NGUYÊN LIỆU THẬT
 *   (gắn vào `meal.staple_ingredient`) thay vì chỉ cộng một số kcal cố định, để
 *   weeklyShoppingService.js tính được nó vào danh sách đi chợ.
 * @param {string[]} [options.stapleOptions=DEFAULT_STAPLE_OPTIONS] - Các ingredient_id được phép
 *   chọn làm tinh bột (mặc định: Gạo tẻ, Bún tươi, Mì tôm). Chỉ dùng khi có ingredientCatalog.
 * @param {Object} [options.stapleAmounts=DEFAULT_STAPLE_AMOUNTS] - Lượng mặc định mỗi người cho
 *   từng ingredient_id trong stapleOptions, theo default_unit của chính nguyên liệu đó.
 * @param {string|null} [options.defaultStapleIngredientId] - ingredient_id dùng khi một bữa không
 *   được ghi đè riêng qua mealStaples. Mặc định là stapleOptions[0] (Gạo tẻ). Truyền null để mặc
 *   định KHÔNG có tinh bột (bữa nào muốn có phải khai rõ trong mealStaples).
 * @param {Object} [options.mealStaples] - Ghi đè tinh bột theo từng bữa: { "0:trua": "ing_022" }.
 *   Giá trị null hoặc 'none' nghĩa là bữa đó không có tinh bột. Chỉ dùng khi có ingredientCatalog.
 * @param {Object}  [options.calorieShare] - Tỷ lệ calo mỗi bữa
 * @param {Object}  [options.weights] - Ghi đè DEFAULT_WEIGHTS
 * @param {number}  [options.seed] - Có seed thì thực đơn được xáo nhẹ, cùng seed cho cùng kết quả
 * @returns {{days: Array, summary: Object, warnings: Array}}
 * @throws {TypeError|RangeError} đầu vào không hợp lệ
 */
export function generateWeeklyPlan({
    recipes,
    fridge = {},
    servings = 1,
    mealServings = {},
    dailyTarget = null,
    days = 7,
    slots = SLOTS,
    locked = {},
    vegetarianOnly = false,
    expiringWithinDays = 3,
    staple = { calories: DEFAULT_STAPLE_CALORIES },
    ingredientCatalog = null,
    stapleOptions = DEFAULT_STAPLE_OPTIONS,
    stapleAmounts = DEFAULT_STAPLE_AMOUNTS,
    defaultStapleIngredientId,
    mealStaples = {},
    calorieShare = DEFAULT_CALORIE_SHARE,
    weights = {},
    seed = null,
    avoidByMeal = {}
} = {}) {
    validateOptions({ recipes, days, slots, dailyTarget, calorieShare });
    assertValidServings(servings);
    for (const [key, value] of Object.entries(mealServings ?? {})) {
        parseMealKey(key);
        assertValidServings(value);
    }

    const useIngredientStaple = ingredientCatalog !== null && ingredientCatalog !== undefined;
    if (!useIngredientStaple && Object.keys(mealStaples ?? {}).length > 0) {
        throw new TypeError('mealStaples chỉ có tác dụng khi có truyền ingredientCatalog (mức đầy đủ)');
    }
    const catalogById = useIngredientStaple ? buildIngredientCatalogMap(ingredientCatalog) : null;
    const resolvedDefaultStapleId = defaultStapleIngredientId === undefined ? stapleOptions[0] : defaultStapleIngredientId;
    if (useIngredientStaple) {
        validateStapleIngredientOptions({
            catalogById, stapleOptions, stapleAmounts, mealStaples,
            defaultStapleIngredientId: resolvedDefaultStapleId
        });
    }

    const w = { ...DEFAULT_WEIGHTS, ...weights };
    const rng = createRng(seed);
    const slotTargets = computeSlotTargets(dailyTarget?.calories, slots, calorieShare);
    const stapleCalories = staple && typeof staple.calories === 'number' && staple.calories > 0 ? staple.calories : 0;

    /**
     * Tinh bột cho MỘT bữa cụ thể (chưa biết bữa đó có cộng tinh bột hay không — việc đó do nơi
     * gọi tự kiểm tra STAPLE_SLOTS/is_complete_meal trước khi gọi hàm này).
     * @returns {{calories: number, ingredient: {ingredient_id: string, amount_per_person: number}|null}}
     */
    function resolveStaple(day, slot) {
        if (!useIngredientStaple) return { calories: stapleCalories, ingredient: null };

        const key = mealKey(day, slot);
        const chosenId = mealStaples?.[key] !== undefined ? mealStaples[key] : resolvedDefaultStapleId;
        if (chosenId === null || chosenId === 'none') return { calories: 0, ingredient: null };

        const amount = stapleAmounts[chosenId];
        const calories = catalogById.get(chosenId).base_nutrition.calories * amount;
        return { calories, ingredient: { ingredient_id: chosenId, amount_per_person: amount } };
    }

    const recipesById = new Map(recipes.map(recipe => [recipe.id, recipe]));
    const pool = recipes
        .filter(recipe => !vegetarianOnly || recipe.is_vegetarian === true)
        .map(recipe => ({
            recipe,
            id: recipe.id,
            role: getRecipeRole(recipe),
            slots: getRecipeSlots(recipe),
            calories: getCaloriesPerPortion(recipe)
        }));

    let stock = createStock(fridge);
    const warnings = [];
    const recipeDays = new Map();     // recipe_id -> Set(day)
    const recipeCount = new Map();    // recipe_id -> số lần đã xếp
    const plannedMeals = new Map();   // "day:slot" -> meal

    const servingsFor = (day, slot) => mealServings?.[mealKey(day, slot)] ?? servings;

    const register = (recipeId, day) => {
        if (!recipeDays.has(recipeId)) recipeDays.set(recipeId, new Set());
        recipeDays.get(recipeId).add(day);
        recipeCount.set(recipeId, (recipeCount.get(recipeId) ?? 0) + 1);
    };

    // Mức nới lỏng quy tắc lặp món: 0 = chặt, 1 = cho phép ngày liền kề, 2 = cho phép cả cùng ngày
    const violatesRepeat = (recipeId, day, level) => {
        const usedDays = recipeDays.get(recipeId);
        if (!usedDays) return false;
        if (level < 2 && usedDays.has(day)) return true;
        if (level < 1 && (usedDays.has(day - 1) || usedDays.has(day + 1))) return true;
        return false;
    };

    const buildMealRecipes = (picked, mealServings_, day, workingStock) => {
        const usesExpiring = new Set();
        const items = picked.map(({ entry }) => {
            const preview = previewUsage(entry.recipe, mealServings_, day, workingStock);
            for (const line of preview.lines) {
                if (line.used > 0 && line.lot.remaining_days <= expiringWithinDays) usesExpiring.add(line.ingredient_id);
            }
            applyUsage(preview.lines);
            return entry;
        });
        return { items, usesExpiring: [...usesExpiring] };
    };

    const makeMeal = (day, slot, servingsOfMeal, entries, usesExpiring, isLocked) => {
        const isMealComplete = entries.some(entry => entry.role === 'complete');
        const staple = !isMealComplete && STAPLE_SLOTS.includes(slot)
            ? resolveStaple(day, slot)
            : { calories: 0, ingredient: null };
        let calories = staple.calories;
        let complete = true;
        for (const entry of entries) {
            if (entry.calories === null) complete = false;
            else calories += entry.calories;
        }
        return {
            slot,
            servings: servingsOfMeal,
            recipes: entries.map(entry => ({
                recipe_id: entry.id,
                name: entry.recipe.name,
                role: entry.role,
                calories_per_person: entry.calories
            })),
            staple_calories: round2(staple.calories),
            staple_ingredient: staple.ingredient,
            calories: Math.round(calories),
            calories_complete: complete,
            uses_expiring: usesExpiring,
            locked: isLocked
        };
    };

    // ---- 1) Các bữa đã khóa được đặt trước ----
    const lockedEntries = Object.entries(locked ?? {}).map(([key, ids]) => {
        const { day, slot } = parseMealKey(key);
        if (day >= days) throw new RangeError(`Bữa khóa "${key}" nằm ngoài ${days} ngày của kế hoạch`);
        if (!slots.includes(slot)) throw new RangeError(`Bữa khóa "${key}" có bữa "${slot}" không nằm trong slots`);
        if (!Array.isArray(ids) || ids.length === 0) throw new TypeError(`Bữa khóa "${key}" phải có danh sách recipe_id không rỗng`);
        for (const id of ids) {
            if (!recipesById.has(id)) throw new RangeError(`Bữa khóa "${key}" dùng công thức không tồn tại: "${id}"`);
        }
        return { key, day, slot, ids };
    }).sort((a, b) => a.day - b.day || slots.indexOf(a.slot) - slots.indexOf(b.slot));

    for (const { key, day, slot, ids } of lockedEntries) {
        const servingsOfMeal = servingsFor(day, slot);
        const entries = ids.map(id => {
            const recipe = recipesById.get(id);
            return { recipe, id, role: getRecipeRole(recipe), slots: getRecipeSlots(recipe), calories: getCaloriesPerPortion(recipe) };
        });
        const { usesExpiring } = buildMealRecipes(entries.map(entry => ({ entry })), servingsOfMeal, day, stock);
        entries.forEach(entry => register(entry.id, day));
        plannedMeals.set(key, makeMeal(day, slot, servingsOfMeal, entries, usesExpiring, true));
    }

    // ---- 2) Xếp các bữa còn lại theo thứ tự ngày, bữa ----
    function pickMeal(day, slot) {
        const servingsOfMeal = servingsFor(day, slot);
        const target = slotTargets ? slotTargets[slot] : null;
        const slotPool = pool.filter(entry => entry.slots.includes(slot));

        let best = null;
        for (const template of DEFAULT_TEMPLATES[slot]) {
            const built = buildFromTemplate(template, slotPool, day, slot, servingsOfMeal, target);
            if (built && (best === null || built.score > best.score)) best = built;
        }
        return best;
    }

    function buildFromTemplate(template, slotPool, day, slot, servingsOfMeal, target) {
        const rolePools = new Map(template.map(role => [role, slotPool.filter(entry => entry.role === role)]));
        const activeRoles = template.filter(role => rolePools.get(role).length > 0);
        if (activeRoles.length === 0) return null;

        const isComplete = activeRoles.includes('complete');
        const stapleForMeal = !isComplete && STAPLE_SLOTS.includes(slot) ? resolveStaple(day, slot).calories : 0;
        const dishBudget = target === null ? null : (isComplete ? target : Math.max(target - stapleForMeal, target * 0.3));
        const shareTotal = activeRoles.reduce((sum, role) => sum + (ROLE_CALORIE_SHARE[role] ?? 1), 0);

        const workingStock = cloneStock(stock);
        const picked = [];
        const chosenIds = new Set();
        let relaxedLevels = 0;
        const relaxedRecipes = [];
        const mealAvoidRaw = avoidByMeal?.[mealKey(day, slot)];
        const avoidSet = Array.isArray(mealAvoidRaw)
            ? new Set(mealAvoidRaw)
            : (mealAvoidRaw instanceof Set ? mealAvoidRaw : null);

        for (const role of activeRoles) {
            const candidatesAt = level => rolePools.get(role).filter(entry =>
                !chosenIds.has(entry.id) && !violatesRepeat(entry.id, day, level));

            let level = 0;
            let candidates = candidatesAt(0);
            while (candidates.length === 0 && level < 2) {
                level += 1;
                candidates = candidatesAt(level);
            }
            if (candidates.length === 0) continue;

            const roleBudget = dishBudget === null ? null
                : (isComplete ? dishBudget : (dishBudget * (ROLE_CALORIE_SHARE[role] ?? 1)) / shareTotal);

            let bestEntry = null;
            let bestScore = -Infinity;
            for (const entry of candidates) {
                const preview = previewUsage(entry.recipe, servingsOfMeal, day, workingStock);
                const calorieFit = roleBudget !== null && entry.calories !== null
                    ? 1 - Math.min(1, Math.abs(entry.calories - roleBudget) / roleBudget)
                    : 0;
                const avoidPenalty = avoidSet && avoidSet.has(entry.id) ? AVOID_PENALTY : 0;
                const score = w.expiry * preview.expiryScore
                    + w.coverage * preview.coverage
                    + (roleBudget !== null ? w.calorie * calorieFit : 0)
                    - w.repeat * (recipeCount.get(entry.id) ?? 0)
                    - RELAX_PENALTY * level
                    - avoidPenalty
                    + (rng ? rng() * JITTER : 0);
                if (score > bestScore) {
                    bestScore = score;
                    bestEntry = entry;
                }
            }

            const preview = previewUsage(bestEntry.recipe, servingsOfMeal, day, workingStock);
            applyUsage(preview.lines);
            picked.push({ entry: bestEntry, expiryScore: preview.expiryScore, coverage: preview.coverage, level });
            chosenIds.add(bestEntry.id);
            if (level > 0) {
                relaxedLevels += level;
                relaxedRecipes.push({ recipe_id: bestEntry.id, level });
            }
        }

        if (picked.length === 0) return null;

        // Điểm cả bữa dùng để so sánh giữa các mẫu (complete / mâm ghép)
        const entries = picked.map(item => item.entry);
        let totalCalories = stapleForMeal;
        for (const entry of entries) totalCalories += entry.calories ?? 0;
        const mealFit = target !== null ? 1 - Math.min(1, Math.abs(totalCalories - target) / target) : 0;
        const mealAvoidCount = avoidSet
            ? entries.reduce((sum, entry) => sum + (avoidSet.has(entry.id) ? 1 : 0), 0)
            : 0;
        const score = w.expiry * picked.reduce((sum, item) => sum + item.expiryScore, 0)
            + w.coverage * (picked.reduce((sum, item) => sum + item.coverage, 0) / picked.length)
            + (target !== null ? w.calorie * mealFit : 0)
            - w.repeat * entries.reduce((sum, entry) => sum + (recipeCount.get(entry.id) ?? 0), 0)
            - RELAX_PENALTY * relaxedLevels
            - AVOID_PENALTY * mealAvoidCount
            + (rng ? rng() * (JITTER * 0.5) : 0);

        return { entries, score, relaxedRecipes, servingsOfMeal };
    }

    const orderedSlots = SLOTS.filter(slot => slots.includes(slot));
    const resultDays = [];

    for (let day = 0; day < days; day++) {
        const meals = [];
        for (const slot of orderedSlots) {
            const key = mealKey(day, slot);
            if (plannedMeals.has(key)) {
                meals.push(plannedMeals.get(key));
                continue;
            }

            const choice = pickMeal(day, slot);
            if (choice === null) {
                warnings.push({ type: 'no_recipe', day, slot });
                meals.push(makeMeal(day, slot, servingsFor(day, slot), [], [], false));
                continue;
            }

            // Trừ tủ thật và ghi nhận món đã xếp
            const { usesExpiring } = buildMealRecipes(choice.entries.map(entry => ({ entry })), choice.servingsOfMeal, day, stock);
            choice.entries.forEach(entry => register(entry.id, day));
            for (const relaxed of choice.relaxedRecipes) {
                warnings.push({ type: 'repeat_relaxed', day, slot, recipe_id: relaxed.recipe_id, level: relaxed.level });
            }
            meals.push(makeMeal(day, slot, choice.servingsOfMeal, choice.entries, usesExpiring, false));
        }

        const dayExpiring = [...new Set(meals.flatMap(meal => meal.uses_expiring))];
        resultDays.push({
            day,
            meals,
            calories: meals.reduce((sum, meal) => sum + meal.calories, 0),
            target_calories: dailyTarget ? dailyTarget.calories : null,
            uses_expiring: dayExpiring
        });
    }

    // Nguyên liệu sẽ hết hạn trong kế hoạch mà vẫn còn dư sau khi xếp xong
    const unusedExpiring = [];
    for (const [ingredientId, lot] of stock) {
        if (lot.remaining_days < days && lot.remaining > EPSILON) {
            unusedExpiring.push({
                ingredient_id: ingredientId,
                remaining_days: lot.remaining_days,
                initial_amount: round2(lot.initial),
                leftover_amount: round2(lot.remaining)
            });
        }
    }
    unusedExpiring.sort((a, b) => a.remaining_days - b.remaining_days || a.ingredient_id.localeCompare(b.ingredient_id));

    return { days: resultDays, summary: { unused_expiring: unusedExpiring }, warnings };
}
