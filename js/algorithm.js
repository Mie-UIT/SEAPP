import { assertValidServings, scaleAmount } from '../src/services/recipeScaling.js';

// Dung sai cho sai số dấu phẩy động (ví dụ 0.1 * 3 = 0.30000000000000004)
const EPSILON = 1e-9;

/**
 * Thuật toán So khớp & Xếp hạng món ăn cho MiauCook
 *
 * Quy ước: mọi số lượng (userFridge và recipe) đều ở default_unit của nguyên liệu.
 * Việc đổi đơn vị (bó, kg...) do unitService.js lo, hàm này không gọi service nào.
 *
 * @param {Object} userFridge - { ingredient_id: { amount, remaining_days } }
 * @param {Array}  recipesList - Danh sách công thức từ data.json
 * @param {Object} [options]
 * @param {number} [options.servings] - [F4] Số người ăn. Lượng cần của mỗi nguyên liệu được nhân
 *   theo `servings / recipe.base_portion`. Không truyền (hoặc null/undefined) thì giữ nguyên
 *   lượng gốc của công thức, y như phiên bản trước.
 * @returns {Array} Danh sách món, sắp xếp theo final_score giảm dần.
 *   missing_ingredients có dạng: [{ ingredient_id, missing_amount }]
 *   (missing_amount tính theo default_unit của nguyên liệu, đã nhân theo số người nếu có servings)
 * @throws {TypeError} servings không phải số hữu hạn > 0
 * @throws {RangeError} có servings nhưng công thức thiếu base_portion hợp lệ
 */
export function matchAndRankRecipes(userFridge, recipesList, options = {}) {
    const servings = options?.servings ?? null;
    if (servings !== null) assertValidServings(servings); // báo lỗi sớm, trước khi duyệt công thức

    const scoredRecipes = [];

    recipesList.forEach(recipe => {
        const requiredIngredients = recipe.ingredients_required;
        const totalRequired = requiredIngredients.length;

        let matchedCount = 0;
        let maxUrgency = 0;             // điểm khẩn cấp cao nhất trong món (1..10)
        const missingIngredients = [];

        requiredIngredients.forEach(req => {
            const ingId = req.ingredient_id;
            // [F4] Lượng cần đã nhân theo số người (không có servings thì giữ nguyên req.amount)
            const reqAmount = scaleAmount(req.amount, recipe, servings);

            const lot = userFridge[ingId];
            // Đã hết hạn (remaining_days < 0) thì KHÔNG coi là có sẵn và KHÔNG tính vào điểm khẩn
            // cấp: hàng đã hỏng thì không nấu được, nên gợi ý món không được "thưởng" vì dùng nó.
            // remaining_days === 0 (hết hạn đúng hôm nay) vẫn coi là còn dùng được, không đổi.
            if (Object.hasOwn(userFridge, ingId) && lot.remaining_days >= 0) {
                const { amount: userAmount, remaining_days: remainingDays } = lot;

                // Điểm khẩn cấp: càng ít ngày càng cao, chặn trong [1, 10]
                const urgencyWeight = Math.min(10, Math.max(1, 10 - remainingDays));
                maxUrgency = Math.max(maxUrgency, urgencyWeight);

                if (userAmount + EPSILON >= reqAmount) {
                    matchedCount += 1;
                } else {
                    // Có nhưng không đủ: tính một phần và ghi lại phần còn thiếu
                    matchedCount += userAmount / reqAmount;
                    missingIngredients.push({
                        ingredient_id: ingId,
                        missing_amount: roundAmount(reqAmount - userAmount)
                    });
                }
            } else {
                // Không có trong tủ, hoặc có nhưng đã hết hạn: coi như thiếu toàn bộ
                missingIngredients.push({
                    ingredient_id: ingId,
                    missing_amount: roundAmount(reqAmount)
                });
            }
        });

        const matchRatio = totalRequired > 0 ? matchedCount / totalRequired : 0;
        const urgencyNorm = maxUrgency / 10;   // chuẩn hóa về 0..1

        // 60% khả năng nấu, 40% chống lãng phí (cả hai cùng thang 0..1)
        const finalScore = matchRatio * 60 + urgencyNorm * 40;

        scoredRecipes.push({
            recipe_id: recipe.id,
            recipe_name: recipe.name,
            recipe_type: recipe.recipe_type,
            match_ratio: Math.round(matchRatio * 100),
            urgency_score: Math.round(urgencyNorm * 100),
            final_score: Math.round(finalScore * 100) / 100,
            missing_count: missingIngredients.length,
            missing_ingredients: missingIngredients
        });
    });

    scoredRecipes.sort((a, b) => b.final_score - a.final_score);

    return scoredRecipes;
}

// Làm tròn 2 chữ số thập phân
function roundAmount(value) {
    return Math.round((value + (value >= 0 ? 1e-9 : -1e-9)) * 100) / 100;
}
