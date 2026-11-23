// [F4] Khẩu phần theo đầu người - CORE algorithm làm

/**
 * recipeScaling.js [F4 - Khẩu phần theo đầu người]
 *
 * Quy ước:
 *  - 1 khẩu phần = 1 người ăn.
 *  - `amount` trong data.json là lượng cho `recipe.base_portion` người.
 *  - Lượng cần cho N người = amount * N / base_portion.
 *  - Calo mỗi người (nutrition_per_portion) KHÔNG đổi theo số người, file này không đụng tới.
 *
 * Hàm thuần: không đọc/ghi storage, không sửa object đầu vào.
 * Số lượng trả về giữ nguyên độ chính xác (không làm tròn). Việc làm tròn để hiển thị
 * (1/2, 1/4...) hoặc làm tròn lên khi đi chợ thuộc về tầng hiển thị / shopping.
 */

/**
 * Kiểm tra số người hợp lệ: số hữu hạn lớn hơn 0 (cho phép số lẻ như 0.5).
 * @throws {TypeError} nếu không hợp lệ
 */
export function assertValidServings(servings) {
    if (typeof servings !== 'number' || !Number.isFinite(servings) || servings <= 0) {
        throw new TypeError(`servings phải là số hữu hạn lớn hơn 0 (nhận được: ${String(servings)})`);
    }
}

/**
 * Nhân một lượng theo số người.
 *  - servings là undefined/null  -> trả lại nguyên `amount` (không nhân, giữ hành vi cũ).
 *  - servings === base_portion   -> trả lại nguyên `amount` (tránh sai số dấu phẩy động).
 *
 * @param {number} amount - Lượng trong công thức (theo base_portion)
 * @param {Object} recipe - Công thức, cần có base_portion khi thực sự phải nhân
 * @param {number} [servings] - Số người ăn
 * @returns {number}
 * @throws {TypeError} servings hoặc amount không hợp lệ
 * @throws {RangeError} công thức thiếu base_portion hợp lệ
 */
export function scaleAmount(amount, recipe, servings) {
    if (servings === undefined || servings === null) return amount;

    assertValidServings(servings);

    const base = recipe?.base_portion;
    if (typeof base !== 'number' || !Number.isFinite(base) || base <= 0) {
        throw new RangeError(
            `Công thức "${recipe?.id ?? '?'}" thiếu base_portion hợp lệ nên không thể nhân theo số người`
        );
    }
    if (typeof amount !== 'number' || !Number.isFinite(amount) || amount < 0) {
        throw new TypeError(`amount không hợp lệ (nhận được: ${String(amount)})`);
    }

    if (servings === base) return amount;

    // Nhân trước rồi chia một lần để giảm sai số dấu phẩy động
    return (amount * servings) / base;
}

/**
 * Trả về danh sách nguyên liệu của công thức đã nhân theo số người.
 * Giữ nguyên mọi trường khác của từng nguyên liệu; không sửa `recipe` gốc.
 *
 * @param {Object} recipe - { base_portion, ingredients_required: [{ ingredient_id, amount, ... }] }
 * @param {number} [servings] - Số người ăn. Không truyền thì trả bản sao với lượng gốc.
 * @returns {Array<{ingredient_id: string, amount: number}>}
 */
export function scaleRecipeIngredients(recipe, servings) {
    const required = recipe?.ingredients_required;
    if (!Array.isArray(required)) {
        throw new TypeError('recipe.ingredients_required phải là một mảng');
    }
    return required.map(req => ({
        ...req,
        amount: scaleAmount(req.amount, recipe, servings)
    }));
}
