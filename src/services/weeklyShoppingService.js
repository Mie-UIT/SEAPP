/**
 * weeklyShoppingService.js [F2 - Bàn ăn dinh dưỡng, F4 - Khẩu phần]
 *
 * Từ một kế hoạch thực đơn (mealPlanService.generateWeeklyPlan, hoặc bản người dùng đã sửa tay),
 * tính lượng nguyên liệu còn thiếu so với tủ lạnh. Hàm thuần: không đọc/ghi storage,
 * không sửa object đầu vào.
 *
 * Cách tính:
 *  - Chỉ xét các ngày được chọn, đi theo thứ tự ngày tăng dần.
 *  - Mỗi ngày, cộng lượng cần của mọi món trong ngày (đã nhân theo số người của từng bữa).
 *  - Hàng trong tủ chỉ dùng được cho ngày D nếu remaining_days >= D (D = 0 là hôm nay).
 *    Hàng dùng cho ngày sớm trước, phần còn lại mới dành cho ngày sau.
 *  - Phần nào tủ không đáp ứng được là "còn thiếu", kèm danh sách ngày cần dùng.
 *
 * Kế hoạch đầu vào cần có dạng:
 *   { days: [{ day: 0, meals: [{ servings: 2, recipes: [{ recipe_id: 'rec_001' }] }] }] }
 *
 * Số lượng tính theo default_unit của nguyên liệu và làm tròn 2 chữ số thập phân.
 * Việc làm tròn lên cho đơn vị đếm được (củ, quả...) khi hiển thị đi chợ thuộc về tầng hiển thị.
 */
import { assertValidServings, scaleAmount } from './recipeScaling.js';

const EPSILON = 1e-9;
const round2 = value => Math.round((value + (value >= 0 ? 1e-9 : -1e-9)) * 100) / 100;

function buildRecipeLookup(recipes, recipesById) {
    if (recipesById instanceof Map) return recipesById;
    if (recipesById && typeof recipesById === 'object') return new Map(Object.entries(recipesById));
    if (Array.isArray(recipes)) return new Map(recipes.map(recipe => [recipe.id, recipe]));
    throw new TypeError('Cần truyền recipes (mảng) hoặc recipesById (object/Map)');
}

function resolveSelectedDays(selectedDays, planDays) {
    const available = new Set(planDays.map(entry => entry.day));
    if (selectedDays === undefined || selectedDays === null) {
        return [...available].sort((a, b) => a - b);
    }
    if (!Array.isArray(selectedDays)) throw new TypeError('selectedDays phải là mảng số ngày');
    for (const day of selectedDays) {
        if (!Number.isInteger(day) || day < 0) {
            throw new TypeError(`selectedDays chứa giá trị không hợp lệ: ${String(day)}`);
        }
        if (!available.has(day)) {
            throw new RangeError(`Ngày ${day} được chọn nhưng không có trong kế hoạch`);
        }
    }
    return [...new Set(selectedDays)].sort((a, b) => a - b);
}

/**
 * @param {Object} options
 * @param {{days: Array}} options.plan - Kế hoạch thực đơn
 * @param {number[]} [options.selectedDays] - Các ngày cần đi chợ; không truyền thì lấy mọi ngày trong kế hoạch
 * @param {Object} [options.fridge] - { ingredient_id: { amount, remaining_days } } theo default_unit
 * @param {Array} [options.recipes] - Danh sách công thức (hoặc dùng recipesById)
 * @param {Object|Map} [options.recipesById] - Tra cứu công thức theo id
 * @param {boolean} [options.includeCovered=false] - true thì trả cả nguyên liệu tủ đã đủ (missing_amount = 0)
 * @returns {Array<{
 *   ingredient_id: string,
 *   needed_amount: number,        // tổng lượng cần trong các ngày được chọn
 *   from_fridge_amount: number,   // phần lấy được từ tủ
 *   missing_amount: number,       // phần còn thiếu, cần mua
 *   days: number[],               // các ngày bị thiếu, tăng dần
 *   fridge_expired_before_use: boolean // tủ có hàng nhưng đã hết hạn trước ngày cần dùng
 * }>} Sắp theo ngày thiếu đầu tiên, rồi theo thứ tự xuất hiện trong kế hoạch
 * @throws {TypeError|RangeError} kế hoạch, ngày chọn hoặc công thức không hợp lệ
 */
export function buildWeeklyShoppingList({
    plan,
    selectedDays,
    fridge = {},
    recipes,
    recipesById,
    includeCovered = false
} = {}) {
    if (!plan || !Array.isArray(plan.days)) {
        throw new TypeError('plan.days phải là một mảng');
    }
    const lookup = buildRecipeLookup(recipes, recipesById);
    const days = resolveSelectedDays(selectedDays, plan.days);

    // Tủ mô phỏng (bản sao, không sửa fridge gốc)
    const stock = new Map();
    for (const [ingredientId, item] of Object.entries(fridge ?? {})) {
          const lots = Array.isArray(item?.lots)
              ? item.lots
                  .filter(lot => typeof lot?.amount === 'number' && Number.isFinite(lot.amount) && lot.amount > 0)
                  .map(lot => ({
                      remaining: lot.amount,
                      remaining_days: typeof lot.remaining_days === 'number' && !Number.isNaN(lot.remaining_days)
                          ? lot.remaining_days
                          : Infinity
                  }))
              : [{
                  remaining: item?.amount,
                  remaining_days: typeof item?.remaining_days === 'number' && !Number.isNaN(item.remaining_days)
                      ? item.remaining_days
                      : Infinity
              }];
          const validLots = lots
              .filter(lot => typeof lot.remaining === 'number' && Number.isFinite(lot.remaining) && lot.remaining > 0)
              .sort((a, b) => a.remaining_days - b.remaining_days);
          if (validLots.length > 0) stock.set(ingredientId, { lots: validLots });
    }

    const items = new Map(); // ingredient_id -> tổng hợp

    for (const day of days) {
        // Gộp nhu cầu của mọi món trong ngày theo nguyên liệu
        const dayNeeds = new Map();
        const dayEntries = plan.days.filter(entry => entry.day === day);

        for (const entry of dayEntries) {
            for (const meal of entry.meals ?? []) {
                assertValidServings(meal.servings);
                for (const planned of meal.recipes ?? []) {
                    const recipe = lookup.get(planned.recipe_id);
                    if (!recipe) {
                        throw new RangeError(`Kế hoạch dùng công thức không tồn tại: "${planned.recipe_id}"`);
                    }
                    for (const req of recipe.ingredients_required) {
                        const need = scaleAmount(req.amount, recipe, meal.servings);
                        dayNeeds.set(req.ingredient_id, (dayNeeds.get(req.ingredient_id) ?? 0) + need);
                    }
                }

                // [F2 mức đầy đủ] Tinh bột thật (Gạo tẻ/Bún tươi/Mì tôm...) do mealPlanService gắn
                // vào meal.staple_ingredient — chỉ có khi generateWeeklyPlan được gọi với
                // ingredientCatalog. amount_per_person đã tính theo default_unit, nhân thẳng theo
                // số người của bữa (không qua scaleAmount/base_portion vì đây không phải công thức).
                const staple = meal.staple_ingredient;
                if (staple) {
                    const need = staple.amount_per_person * meal.servings;
                    dayNeeds.set(staple.ingredient_id, (dayNeeds.get(staple.ingredient_id) ?? 0) + need);
                }
            }
        }

        for (const [ingredientId, need] of dayNeeds) {
            const lot = stock.get(ingredientId);
            const usableLots = lot
                ? lot.lots.filter(stockLot => stockLot.remaining_days >= day && stockLot.remaining > EPSILON)
                : [];
            const usable = usableLots.reduce((sum, stockLot) => sum + stockLot.remaining, 0);
            const fromFridge = Math.min(usable, need);
            let remainingToUse = fromFridge;
            for (const stockLot of usableLots) {
                if (remainingToUse <= EPSILON) break;
                const used = Math.min(stockLot.remaining, remainingToUse);
                stockLot.remaining = round2(stockLot.remaining - used);
                remainingToUse = round2(remainingToUse - used);
            }
            const missing = need - fromFridge;

            let item = items.get(ingredientId);
            if (!item) {
                item = { ingredient_id: ingredientId, needed: 0, fromFridge: 0, missing: 0, days: new Set(), expired: false };
                items.set(ingredientId, item);
            }
            item.needed += need;
            item.fromFridge += fromFridge;

            if (missing > EPSILON) {
                item.missing += missing;
                item.days.add(day);
                if (lot && lot.lots.some(stockLot =>
                    stockLot.remaining_days < day && stockLot.remaining > EPSILON
                )) item.expired = true;
            }
        }
    }

    const result = [];
    for (const item of items.values()) {
        const missingAmount = round2(item.missing);
        if (missingAmount <= 0 && !includeCovered) continue;
        result.push({
            ingredient_id: item.ingredient_id,
            needed_amount: round2(item.needed),
            from_fridge_amount: round2(item.fromFridge),
            missing_amount: missingAmount,
            days: [...item.days].sort((a, b) => a - b),
            fridge_expired_before_use: item.expired
        });
    }

    // Ổn định thứ tự: ngày thiếu đầu tiên trước; giữ thứ tự xuất hiện khi bằng nhau
    const order = new Map([...items.keys()].map((id, index) => [id, index]));
    result.sort((a, b) => {
        const firstA = a.days.length > 0 ? a.days[0] : Infinity;
        const firstB = b.days.length > 0 ? b.days[0] : Infinity;
        return firstA - firstB || order.get(a.ingredient_id) - order.get(b.ingredient_id);
    });

    return result;
}
