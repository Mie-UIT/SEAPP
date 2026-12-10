/**
 * Thuật toán So khớp & Xếp hạng món ăn cho MiauCook
 *
 * Quy ước: mọi số lượng (userFridge và recipe) đều ở default_unit của nguyên liệu.
 * Việc đổi đơn vị (bó, kg...) do unitService.js lo, hàm này không gọi service nào.
 *
 * @param {Object} userFridge - { ingredient_id: { amount, remaining_days } }
 * @param {Array}  recipesList - Danh sách công thức từ data.json
 * @returns {Array} Danh sách món, sắp xếp theo final_score giảm dần.
 *   missing_ingredients có dạng: [{ ingredient_id, missing_amount }]
 *   (missing_amount tính theo default_unit của nguyên liệu)
 */
export function matchAndRankRecipes(userFridge, recipesList) {
    const scoredRecipes = [];

    recipesList.forEach(recipe => {
        const requiredIngredients = recipe.ingredients_required;
        const totalRequired = requiredIngredients.length;

        let matchedCount = 0;
        let maxUrgency = 0;              // điểm khẩn cấp cao nhất trong món (1..10)
        const missingIngredients = [];

        requiredIngredients.forEach(req => {
            const ingId = req.ingredient_id;
            const reqAmount = req.amount;

            if (Object.hasOwn(userFridge, ingId)) {
                const { amount: userAmount, remaining_days: remainingDays } = userFridge[ingId];

                // Điểm khẩn cấp: càng ít ngày càng cao, chặn trong [1, 10]
                const urgencyWeight = Math.min(10, Math.max(1, 10 - remainingDays));
                maxUrgency = Math.max(maxUrgency, urgencyWeight);

                if (userAmount >= reqAmount) {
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
                // Không có trong tủ: thiếu toàn bộ
                missingIngredients.push({
                    ingredient_id: ingId,
                    missing_amount: reqAmount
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
