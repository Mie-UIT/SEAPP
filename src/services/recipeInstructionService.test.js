import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getAllCookingInstructions,
  getCookingInstructionById,
  searchCookingInstructions,
  buildYouTubeSearchUrl,
  filterVegetarianRecipes,
  filterDietFriendlyRecipes,
  filterQuickCookRecipes,
  filterRecipesByCriteria
} from './recipeInstructionService.js';

test('1. Kiểm tra tính đầy đủ của Dataset 53 món ăn (cooking_instructions.json)', () => {
  const instructions = getAllCookingInstructions();
  assert.equal(instructions.length, 53, 'Dataset phải chứa đúng 53 món ăn');

  // Kiểm tra từng món phải có đủ các trường đa phương tiện & hướng dẫn & nhãn lọc
  instructions.forEach((item, index) => {
    assert.ok(item.recipe_id, `Món thứ ${index + 1} phải có recipe_id`);
    assert.ok(item.recipe_name, `Món ${item.recipe_id} phải có recipe_name`);
    assert.ok(item.image_url.startsWith('https://'), `Món ${item.recipe_id} phải có image_url hợp lệ`);
    assert.ok(item.video_url.includes('youtube.com'), `Món ${item.recipe_id} phải có video_url YouTube`);
    assert.ok(Array.isArray(item.steps) && item.steps.length >= 2, `Món ${item.recipe_id} phải có ít nhất 2 bước nấu`);
    assert.ok(Array.isArray(item.seasonings), `Món ${item.recipe_id} phải có mảng gia vị seasonings`);
    assert.ok(item.tips, `Món ${item.recipe_id} phải có mẹo vặt nấu ngon (tips)`);
    assert.ok(typeof item.prep_time_minutes === 'number', `Món ${item.recipe_id} phải có thời gian chuẩn bị`);
    assert.ok(typeof item.cook_time_minutes === 'number', `Món ${item.recipe_id} phải có thời gian nấu`);
    assert.equal(typeof item.is_vegetarian, 'boolean', `Món ${item.recipe_id} phải có cờ is_vegetarian`);
    assert.equal(typeof item.is_diet_friendly, 'boolean', `Món ${item.recipe_id} phải có cờ is_diet_friendly`);
    assert.equal(typeof item.is_quick_cook, 'boolean', `Món ${item.recipe_id} phải có cờ is_quick_cook`);
  });
});

test('2. Kiểm tra truy xuất công thức theo ID (getCookingInstructionById)', () => {
  const canheu = getCookingInstructionById('rec_001');
  assert.ok(canheu, 'Phải tìm thấy rec_001');
  assert.equal(canheu.recipe_name, 'Canh rau ngót nấu thịt nạc');
  assert.equal(canheu.recipe_type, 'Món canh');
  assert.equal(canheu.difficulty, 'Dễ');
  assert.ok(canheu.steps.length >= 3);

  // Món không tồn tại trả về null
  const notFound = getCookingInstructionById('rec_999');
  assert.equal(notFound, null, 'ID không tồn tại phải trả về null');
});

test('3. Kiểm tra tìm kiếm công thức (searchCookingInstructions)', () => {
  // Tìm theo tên món
  const searchGa = searchCookingInstructions('gà');
  assert.ok(searchGa.length >= 3, 'Tìm từ khóa gà phải ra các món gà hấp, gỏi gà, gà chiên');

  // Tìm theo loại món
  const searchCanh = searchCookingInstructions('Món canh');
  assert.ok(searchCanh.length >= 5, 'Tìm Món canh phải ra các món canh');

  // Tìm chuỗi rỗng trả về toàn bộ
  const all = searchCookingInstructions('');
  assert.equal(all.length, 53);
});

test('4. Kiểm tra sinh đường dẫn YouTube chuẩn (buildYouTubeSearchUrl)', () => {
  const url = buildYouTubeSearchUrl('Thịt kho tàu');
  assert.ok(url.startsWith('https://www.youtube.com/results?search_query='));
  assert.ok(url.includes(encodeURIComponent('cách nấu Thịt kho tàu')));
});

test('5. Kiểm tra bộ lọc Món Chay (filterVegetarianRecipes)', () => {
  const vegList = filterVegetarianRecipes();
  assert.ok(vegList.length >= 10, 'Phải có ít nhất 10 món chay');
  // Tất cả các món trả về đều phải có is_vegetarian === true
  vegList.forEach(item => {
    assert.equal(item.is_vegetarian, true);
  });
  const names = vegList.map(v => v.recipe_name);
  assert.ok(names.includes('Rau muống xào tỏi'));
  assert.ok(names.includes('Đậu hũ non sốt cà chua'));
  assert.ok(names.includes('Canh rong biển đậu hũ'));
});

test('6. Kiểm tra bộ lọc Món Ăn Kiêng / Thanh Đạm (filterDietFriendlyRecipes)', () => {
  const dietList = filterDietFriendlyRecipes();
  assert.ok(dietList.length >= 20, 'Phải có nhiều món ăn kiêng thanh đạm');
  dietList.forEach(item => {
    assert.equal(item.is_diet_friendly, true);
  });
  const names = dietList.map(d => d.recipe_name);
  assert.ok(names.includes('Gà hấp lá chanh'));
  assert.ok(names.includes('Rau muống luộc'));
  assert.ok(names.includes('Trứng luộc'));
});

test('7. Kiểm tra bộ lọc Món Nấu Nhanh <= 15 phút (filterQuickCookRecipes)', () => {
  const quickList = filterQuickCookRecipes(null, 15);
  assert.ok(quickList.length >= 25, 'Phải có nhiều món nấu nhanh dưới 15 phút');
  quickList.forEach(item => {
    assert.ok(item.cook_time_minutes <= 15, `Món ${item.recipe_name} có thời gian nấu ${item.cook_time_minutes} phải <= 15`);
  });
});

test('8. Kiểm tra bộ lọc đa tiêu chí kết hợp (filterRecipesByCriteria)', () => {
  // Lọc món vừa là Món Chay VỪA Nấu Nhanh
  const quickVeg = filterRecipesByCriteria(null, { isVegetarian: true, isQuickCook: true });
  assert.ok(quickVeg.length >= 8);
  quickVeg.forEach(item => {
    assert.equal(item.is_vegetarian, true);
    assert.ok(item.cook_time_minutes <= 15);
  });
});


test('9. Tìm kiếm an toàn khi thiếu recipe_type / difficulty hoặc chỉ có trường name', () => {
  const customList = [
    { recipe_id: 'rec_t1', recipe_name: 'Trứng chiên hành' }, // Thiếu recipe_type và difficulty
    { recipe_id: 'rec_t2', name: 'Canh cà chua trứng', recipe_type: 'Canh' }, // Chỉ có trường name
    { recipe_id: 'rec_t3', recipe_name: 'Thịt kho tàu', recipe_type: 'Kho', difficulty: 'Trung bình' }
  ];

  const trứngRes = searchCookingInstructions('trứng', customList);
  assert.equal(trứngRes.length, 2);
  assert.deepEqual(trứngRes.map(r => r.recipe_id), ['rec_t1', 'rec_t2']);

  // Đồng nhất kết quả lọc nấu nhanh giữa filterRecipesByCriteria và filterQuickCookRecipes
  const all = getAllCookingInstructions();
  assert.deepEqual(
    filterRecipesByCriteria(all, { isQuickCook: true, maxMinutes: 20 }),
    filterQuickCookRecipes(all, 20)
  );
});

test('10. Kiểm tra cookingInstructions.js đồng bộ 100% với cooking_instructions.json', async () => {
  const { readFile } = await import('node:fs/promises');
  const { fileURLToPath } = await import('node:url');
  const { dirname, resolve } = await import('node:path');

  const currentDir = dirname(fileURLToPath(import.meta.url));
  const jsonPath = resolve(currentDir, '../data/cooking_instructions.json');
  const jsonData = JSON.parse(await readFile(jsonPath, 'utf-8'));

  const jsData = getAllCookingInstructions();
  assert.deepEqual(jsData, jsonData);
});
