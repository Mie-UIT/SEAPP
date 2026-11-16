/**
 * checkData.js - Kiểm tra chất lượng data.json của SmartBếp
 *
 * Chạy:
 *   node checkData.js                 
 *   node checkData.js duong/dan/data.json
 *
 * Script BÁO các chỗ nghi ngờ, không tự sửa data.
 * Nhóm sẽ thảo luận chỗ nghi ngờ
 */

const fs = require('fs');
const path = require('path');

// ===== Cấu hình ngưỡng (chỉnh tại đây nếu cần) =====
const MIN_AMOUNT_WEIGHT = 10;   // g/ml mà nhỏ hơn mức này -> nghi ngờ
const MAX_AMOUNT_COUNT = 20;    // đơn vị đếm được (quả, củ...) mà từ mức này trở lên -> nghi ngờ
const WEIGHT_UNITS = ['g', 'ml'];
const NON_VEGETARIAN_CATEGORIES = ['Thịt', 'Hải sản'];

// ===== Đọc file =====
const filePath = path.resolve(process.argv[2] || './data.json');
let data;
try {
    data = JSON.parse(fs.readFileSync(filePath, 'utf8'));
} catch (err) {
    console.error(`Không đọc được file: ${filePath}`);
    console.error(err.message);
    process.exit(1);
}

const ingredients = data.ingredients || [];
const recipes = data.recipes || [];
const ingById = new Map(ingredients.map(i => [i.id, i]));

const warnings = [];
const errors = [];

// ===== 1. Nguyên liệu trùng id / trùng tên =====
const idCount = {};
const nameGroups = {};
ingredients.forEach(i => {
    idCount[i.id] = (idCount[i.id] || 0) + 1;
    (nameGroups[i.name] = nameGroups[i.name] || []).push(i);
});
Object.entries(idCount).forEach(([id, n]) => {
    if (n > 1) errors.push(`Trùng id nguyên liệu: ${id} xuất hiện ${n} lần`);
});
Object.entries(nameGroups).forEach(([name, list]) => {
    if (list.length > 1) {
        const desc = list.map(i => `${i.id} [${i.default_unit}]`).join(', ');
        errors.push(`Nguyên liệu trùng tên "${name}": ${desc} (nên gộp thành một)`);
    }
});

// ===== 2. Kiểm tra từng công thức =====
recipes.forEach(recipe => {
    const label = `${recipe.id} ${recipe.name}`;
    const required = recipe.ingredients_required || [];

    if (required.length === 0) {
        warnings.push(`${label}: không có nguyên liệu nào`);
    }

    required.forEach(req => {
        const ing = ingById.get(req.ingredient_id);

        // 2a. id không tồn tại
        if (!ing) {
            errors.push(`${label}: ingredient_id "${req.ingredient_id}" không có trong danh sách nguyên liệu`);
            return;
        }

        const amount = req.amount;
        const unit = ing.default_unit;

        // 2b. amount không hợp lệ
        if (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0) {
            errors.push(`${label}: ${ing.name} có amount không hợp lệ (${amount})`);
            return;
        }

        // 2c. Lượng bất thường so với đơn vị
        if (WEIGHT_UNITS.includes(unit) && amount < MIN_AMOUNT_WEIGHT) {
            warnings.push(`${label}: ${ing.name} (${ing.id}) = ${amount} ${unit} (quá nhỏ, có thể là "${amount} quả/củ/con"?)`);
        } else if (!WEIGHT_UNITS.includes(unit) && amount >= MAX_AMOUNT_COUNT) {
            warnings.push(`${label}: ${ing.name} (${ing.id}) = ${amount} ${unit} (quá lớn, có thể là gram?)`);
        }

        // 2d. Món chay nhưng có nguyên liệu mặn
        if (recipe.is_vegetarian === true && NON_VEGETARIAN_CATEGORIES.includes(ing.category)) {
            warnings.push(`${label}: món chay nhưng có ${ing.name} (${ing.category})`);
        }
    });

    // 2e. Nguyên liệu lặp lại trong cùng một công thức
    const seen = new Set();
    required.forEach(req => {
        if (seen.has(req.ingredient_id)) {
            warnings.push(`${label}: ingredient_id "${req.ingredient_id}" xuất hiện nhiều lần`);
        }
        seen.add(req.ingredient_id);
    });
});

// ===== 3. Nguyên liệu thiếu "conversions" (chỉ để nhắc, không tính là lỗi) =====
const missingConversions = ingredients.filter(i => !i.conversions);

// ===== In kết quả =====
console.log(`Đã kiểm tra: ${ingredients.length} nguyên liệu, ${recipes.length} công thức\n`);

errors.forEach(msg => console.log(`[LỖI]      ${msg}`));
warnings.forEach(msg => console.log(`[CẢNH BÁO] ${msg}`));

if (missingConversions.length > 0) {
    console.log(`\n[NHẮC] ${missingConversions.length} nguyên liệu chưa có trường "conversions".`);
    console.log('       Chỉ cần thêm cho nguyên liệu mà UI cho nhập đơn vị khác default_unit.');
}

console.log(`\nTổng: ${errors.length} lỗi, ${warnings.length} cảnh báo`);

// Thoát với mã 1 nếu có lỗi, để dùng được trong CI hoặc git hook
process.exit(errors.length > 0 ? 1 : 0);
