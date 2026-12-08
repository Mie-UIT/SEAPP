/**
 * checkData.js - Kiểm tra chất lượng data.json của MiauCook
 *
 * Cách chạy:
 *   node checkData.js                      (đọc ./src/data/data.json)
 *   node checkData.js duong/dan/data.json
 *
 * Script chỉ BÁO các chỗ nghi ngờ, không tự sửa data.
 * Nhóm tự quyết định số nào đúng.
 */

import fs from 'node:fs';
import path from 'node:path';

// ===== Cấu hình ngưỡng (chỉnh tại đây nếu cần) =====
const MIN_AMOUNT_WEIGHT = 10;    // g/ml mà nhỏ hơn mức này -> nghi ngờ
const MAX_AMOUNT_COUNT = 20;     // đơn vị đếm được (quả, củ...) mà từ mức này trở lên -> nghi ngờ
const WEIGHT_UNITS = ['g', 'ml'];
const NON_VEGETARIAN_CATEGORIES = ['Thịt', 'Hải sản'];

// ===== Đọc file =====
const filePath = path.resolve(process.argv[2] || './src/data/data.json');

let data;
try {
    data = JSON.parse(fs.readFileSync(filePath, 'utf8'));
} catch (err) {
    console.error(`Không đọc được file: ${filePath}`);
    console.error(err.message);
    process.exit(1);
}

const warnings = [];
const errors = [];
const reminders = []; // không phải lỗi, chỉ nhắc còn thiếu trường tùy chọn

if (!data || typeof data !== 'object' || Array.isArray(data)) {
    console.error('[LỖI] Dữ liệu gốc phải là một JSON object');
    process.exit(1);
}

if (!Array.isArray(data.ingredients)) {
    errors.push('Trường "ingredients" phải là một mảng');
}

if (!Array.isArray(data.recipes)) {
    errors.push('Trường "recipes" phải là một mảng');
}

const ingredients = Array.isArray(data.ingredients) ? data.ingredients : [];
const recipes = Array.isArray(data.recipes) ? data.recipes : [];
const ingById = new Map();

function isNonEmptyString(value) {
    return typeof value === 'string' && value.trim().length > 0;
}

function isPositiveNumber(value) {
    return typeof value === 'number' &&
        Number.isFinite(value) &&
        value > 0;
}

function isPositiveInteger(value) {
    return isPositiveNumber(value) && Number.isInteger(value);
}

// ===========================================================================
// 1. Kiểm tra nguyên liệu
// ===========================================================================
const idCount = new Map();
const nameGroups = new Map();

ingredients.forEach((ingredient, index) => {
    if (!ingredient || typeof ingredient !== 'object') {
        errors.push(`Nguyên liệu ở vị trí ${index} không phải object`);
        return;
    }

    const location = `Nguyên liệu vị trí ${index}`;

    if (!isNonEmptyString(ingredient.id)) {
        errors.push(`${location}: thiếu hoặc sai "id"`);
    } else {
        idCount.set(
            ingredient.id,
            (idCount.get(ingredient.id) || 0) + 1
        );
        ingById.set(ingredient.id, ingredient);
    }

    if (!isNonEmptyString(ingredient.name)) {
        errors.push(`${location}: thiếu hoặc sai "name"`);
    } else {
        const group = nameGroups.get(ingredient.name) || [];
        group.push(ingredient);
        nameGroups.set(ingredient.name, group);
    }

    if (!isNonEmptyString(ingredient.category)) {
        errors.push(`${location}: thiếu hoặc sai "category"`);
    }

    if (!isNonEmptyString(ingredient.default_unit)) {
        errors.push(`${location}: thiếu hoặc sai "default_unit"`);
    }

    if (
        typeof ingredient.safe_days !== 'number'
        || !Number.isFinite(ingredient.safe_days)
        || ingredient.safe_days < 0
    ) {
        errors.push(
            `${location} (${ingredient.id || 'không có id'}): "safe_days" không hợp lệ`
        );
    }

    if (ingredient.conversions !== undefined) {
        if (
            !ingredient.conversions
            || typeof ingredient.conversions !== 'object'
            || Array.isArray(ingredient.conversions)
        ) {
            errors.push(
                `${location} (${ingredient.id || 'không có id'}): "conversions" phải là object`
            );
        } else {
            Object.entries(ingredient.conversions).forEach(([unit, factor]) => {
                if (!isNonEmptyString(unit)) {
                    errors.push(
                        `${location} (${ingredient.id || 'không có id'}): đơn vị conversion bị rỗng`
                    );
                }

                if (!isPositiveNumber(factor)) {
                    errors.push(
                        `${location} (${ingredient.id || 'không có id'}): conversion "${unit}" phải là số dương`
                    );
                }
            });
        }
    } else {
        reminders.push(
            `${ingredient.name || ingredient.id || location}: chưa có trường "conversions" ` +
            `(chỉ cần thêm nếu UI cho nhập đơn vị khác default_unit)`
        );
    }

    if (ingredient.base_nutrition !== undefined) {
        if (
            !ingredient.base_nutrition
            || typeof ingredient.base_nutrition !== 'object'
            || Array.isArray(ingredient.base_nutrition)
        ) {
            errors.push(
                `${location} (${ingredient.id || 'không có id'}): "base_nutrition" phải là object`
            );
        } else {
            ['calories', 'protein', 'fat', 'carbs'].forEach(field => {
                const value = ingredient.base_nutrition[field];

                if (value !== undefined &&
                    (typeof value !== 'number' ||
                     !Number.isFinite(value) ||
                     value < 0)) {
                    errors.push(
                        `${location} (${ingredient.id || 'không có id'}): nutrition "${field}" không hợp lệ`
                    );
                }
            });
        }
    }
});

idCount.forEach((count, id) => {
    if (count > 1) {
        errors.push(`Trùng id nguyên liệu: ${id} xuất hiện ${count} lần`);
    }
});

nameGroups.forEach((list, name) => {
    if (list.length > 1) {
        const description = list
            .map(i => `${i.id} [${i.default_unit}]`)
            .join(', ');
        errors.push(
            `Nguyên liệu trùng tên "${name}": ${description} (nên gộp thành một)`
        );
    }
});

// ===========================================================================
// 2. Kiểm tra công thức
// ===========================================================================
const recipeIdCount = new Map();
const recipeNameGroups = new Map();

recipes.forEach((recipe, index) => {
    if (!recipe || typeof recipe !== 'object') {
        errors.push(`Công thức ở vị trí ${index} không phải object`);
        return;
    }

    const location = `Công thức vị trí ${index}`;

    if (!isNonEmptyString(recipe.id)) {
        errors.push(`${location}: thiếu hoặc sai "id"`);
    } else {
        recipeIdCount.set(
            recipe.id,
            (recipeIdCount.get(recipe.id) || 0) + 1
        );
    }

    if (!isNonEmptyString(recipe.name)) {
        errors.push(`${location}: thiếu hoặc sai "name"`);
    } else {
        const group = recipeNameGroups.get(recipe.name) || [];
        group.push(recipe);
        recipeNameGroups.set(recipe.name, group);
    }

    // base_portion: bắt buộc và phải là số nguyên dương. Các hàm Core
    // (recipeScaling.js, mealPlanService.js, weeklyShoppingService.js) ném lỗi runtime
    // nếu thiếu/sai trường này khi tính theo số người ăn, nên cần bắt sớm ở đây.
    if (!isPositiveInteger(recipe.base_portion)) {
        errors.push(
            `${recipe.id || location} (${recipe.name || 'không có tên'}): "base_portion" phải là số nguyên dương`
        );
    }

    if (recipe.is_vegetarian !== undefined &&
        typeof recipe.is_vegetarian !== 'boolean') {
        errors.push(`${location}: "is_vegetarian" phải là true hoặc false`);
    }

    if (recipe.is_complete_meal !== undefined &&
        typeof recipe.is_complete_meal !== 'boolean') {
        errors.push(`${location}: "is_complete_meal" phải là true hoặc false`);
    } else if (recipe.is_complete_meal === undefined) {
        reminders.push(`${recipe.name || recipe.id || location}: chưa có "is_complete_meal"`);
    }

    if (recipe.meal_type === undefined) {
        reminders.push(`${recipe.name || recipe.id || location}: chưa có "meal_type"`);
    } else if (
        !Array.isArray(recipe.meal_type)
        || recipe.meal_type.some(slot => !isNonEmptyString(slot))
    ) {
        errors.push(`${recipe.id || location}: "meal_type" phải là một mảng chuỗi`);
    }

    if (recipe.nutrition_per_portion !== undefined) {
        if (
            !recipe.nutrition_per_portion
            || typeof recipe.nutrition_per_portion !== 'object'
            || Array.isArray(recipe.nutrition_per_portion)
        ) {
            errors.push(`${recipe.id || location}: "nutrition_per_portion" phải là object`);
        } else {
            ['calories', 'protein', 'fat', 'carbs'].forEach(field => {
                const value = recipe.nutrition_per_portion[field];

                if (value !== undefined &&
                    (typeof value !== 'number' ||
                     !Number.isFinite(value) ||
                     value < 0)) {
                    errors.push(
                        `${recipe.id || location}: nutrition_per_portion "${field}" không hợp lệ`
                    );
                }
            });
        }
    }

    if (!Array.isArray(recipe.ingredients_required)) {
        errors.push(
            `${recipe.id || location}: "ingredients_required" phải là một mảng`
        );
        return;
    }

    const label = `${recipe.id || location} ${recipe.name || ''}`;
    const required = recipe.ingredients_required;

    if (required.length === 0) {
        warnings.push(`${label}: không có nguyên liệu nào`);
    }

    const seen = new Set();
    let hasNonVegetarianIngredient = false;

    required.forEach((req, reqIndex) => {
        if (!req || typeof req !== 'object') {
            errors.push(`${label}: nguyên liệu ở vị trí ${reqIndex} không hợp lệ`);
            return;
        }

        if (!isNonEmptyString(req.ingredient_id)) {
            errors.push(`${label}: thiếu "ingredient_id"`);
            return;
        }

        if (seen.has(req.ingredient_id)) {
            warnings.push(
                `${label}: ingredient_id "${req.ingredient_id}" xuất hiện nhiều lần`
            );
        }
        seen.add(req.ingredient_id);

        const ingredient = ingById.get(req.ingredient_id);

        if (!ingredient) {
            errors.push(
                `${label}: ingredient_id "${req.ingredient_id}" không có trong danh sách nguyên liệu`
            );
            return;
        }

        if (NON_VEGETARIAN_CATEGORIES.includes(ingredient.category)) {
            hasNonVegetarianIngredient = true;
        }

        if (!isPositiveNumber(req.amount)) {
            errors.push(
                `${label}: ${ingredient.name} có "amount" không hợp lệ (${req.amount})`
            );
            return;
        }

        const unit = ingredient.default_unit;
        const amount = req.amount;

        if (WEIGHT_UNITS.includes(unit) && amount < MIN_AMOUNT_WEIGHT) {
            warnings.push(
                `${label}: ${ingredient.name} (${ingredient.id}) = ${amount} ${unit} (quá nhỏ, có thể là "${amount} quả/củ/con"?)`
            );
        } else if (
            !WEIGHT_UNITS.includes(unit)
            && amount >= MAX_AMOUNT_COUNT
        ) {
            warnings.push(
                `${label}: ${ingredient.name} (${ingredient.id}) = ${amount} ${unit} (quá lớn, có thể là gram?)`
            );
        }
    });

    if (recipe.is_vegetarian === true && hasNonVegetarianIngredient) {
        warnings.push(`${label}: món chay nhưng có nguyên liệu thuộc nhóm Thịt/Hải sản`);
    }
});

recipeIdCount.forEach((count, id) => {
    if (count > 1) {
        errors.push(`Trùng id công thức: ${id} xuất hiện ${count} lần`);
    }
});

recipeNameGroups.forEach((list, name) => {
    if (list.length > 1) {
        const description = list.map(r => r.id).join(', ');
        errors.push(`Công thức trùng tên "${name}": ${description}`);
    }
});

// ===========================================================================
// In kết quả
// ===========================================================================
console.log(`Đã kiểm tra: ${ingredients.length} nguyên liệu, ${recipes.length} công thức\n`);

errors.forEach(msg => console.log(`[LỖI]      ${msg}`));
warnings.forEach(msg => console.log(`[CẢNH BÁO] ${msg}`));

if (reminders.length > 0) {
    console.log(`\n[NHẮC] ${reminders.length} mục còn thiếu trường tùy chọn:`);
    reminders.forEach(msg => console.log(`  - ${msg}`));
}

console.log(`\nTổng: ${errors.length} lỗi, ${warnings.length} cảnh báo, ${reminders.length} nhắc nhở`);

// Thoát với mã 1 nếu có lỗi, để dùng được trong CI hoặc git hook
process.exit(errors.length > 0 ? 1 : 0);
