/**
 * Thuật toán So khớp & Xếp hạng món ăn cho SmartBếp
 * @param {Object} userFridge - Trạng thái tủ lạnh của người dùng { ingredient_id: { amount, remaining_days } }
 * @param {Array} recipesList - Danh sách công thức từ data.json
 * @returns {Array} - Danh sách món ăn được sắp xếp theo điểm ưu tiên giảm dần
 */
export function matchAndRankRecipes(userFridge, recipesList) {
    const scoredRecipes = [];

    recipesList.forEach(recipe => {
        const requiredIngredients = recipe.ingredients_required;
        const totalRequired = requiredIngredients.length;
        
        let matchedCount = 0;
        let urgencyScore = 0;
        let missingIngredients = [];

        requiredIngredients.forEach(req => {
            const ingId = req.ingredient_id;
            const reqAmount = req.amount;

            if (userFridge.hasOwnProperty(ingId)) {
                const userItem = userFridge[ingId];
                const userAmount = userItem.amount;
                const remainingDays = userItem.remaining_days;

                // 1. Tính điểm khẩn cấp dựa trên số ngày còn lại (Càng ít ngày, điểm càng cao)
                const urgencyWeight = Math.max(1, 10 - remainingDays);
                urgencyScore += urgencyWeight;

                // 2. Tính mức độ đáp ứng số lượng
                if (userAmount >= reqAmount) {
                    matchedCount += 1; // Đủ nguyên liệu
                } else {
                    matchedCount += (userAmount / reqAmount); // Có nhưng không đủ phần
                }
            } else {
                missingIngredients.push(ingId); // Không có nguyên liệu này trong tủ
            }
        });

        // Tỷ lệ đáp ứng nguyên liệu (0 đến 1)
        const matchRatio = totalRequired > 0 ? (matchedCount / totalRequired) : 0;

        // Công thức tính Điểm ưu tiên tổng hợp (Score)
        // 60% trọng số dựa vào khả năng nấu, 40% trọng số dựa vào độ khẩn cấp chống lãng phí
        const finalScore = (matchRatio * 60) + (urgencyScore * 40);

        scoredRecipes.push({
            recipe_id: recipe.id,
            recipe_name: recipe.name,
            recipe_type: recipe.recipe_type,
            match_ratio: Math.round(matchRatio * 100), // Phần trăm nguyên liệu sẵn có (%)
            urgency_score: urgencyScore,
            final_score: Math.round(finalScore * 100) / 100,
            missing_count: missingIngredients.length,
            missing_ingredients: missingIngredients
        });
    });

    // Sắp xếp giảm dần theo final_score (Món nào điểm cao nhất lên top)
    scoredRecipes.sort((a, b) => b.final_score - a.final_score);

    return scoredRecipes;
}
