import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { matchAndRankRecipes } from './algorithm.js';

test('matchAndRankRecipes trả về danh sách món đã sắp xếp theo điểm ưu tiên', () => {
  const userFridge = {
    egg: { amount: 5, remaining_days: 2 },       // gần hết hạn => ưu tiên cao
    tomato: { amount: 2, remaining_days: 5 },
    onion: { amount: 3, remaining_days: 4 },
    chicken: { amount: 2, remaining_days: 6 },
    carrot: { amount: 4, remaining_days: 8 }
  };

  const recipesList = [
    {
      id: 'r1',
      name: 'Trứng xào cà chua',
      recipe_type: 'main',
      ingredients_required: [
        { ingredient_id: 'egg', amount: 2 },
        { ingredient_id: 'tomato', amount: 1 }
      ]
    },
    {
      id: 'r2',
      name: 'Gà xào hành tây',
      recipe_type: 'main',
      ingredients_required: [
        { ingredient_id: 'chicken', amount: 2 },
        { ingredient_id: 'onion', amount: 2 }
      ]
    },
    {
      id: 'r3',
      name: 'Canh cà rốt',
      recipe_type: 'soup',
      ingredients_required: [
        { ingredient_id: 'carrot', amount: 3 },
        { ingredient_id: 'tomato', amount: 2 }
      ]
    }
  ];

  const result = matchAndRankRecipes(userFridge, recipesList);

  assert.equal(Array.isArray(result), true);
  assert.equal(result.length, 3);

  // Kiểm tra có dữ liệu đúng shape
  assert.ok('recipe_id' in result[0]);
  assert.ok('recipe_name' in result[0]);
  assert.ok('match_ratio' in result[0]);
  assert.ok('final_score' in result[0]);
  assert.ok('missing_ingredients' in result[0]);

  // Món có nguyên liệu phù hợp và có nguyên liệu sắp hết hạn nên đứng đầu
  assert.equal(result[0].recipe_id, 'r1');

  // Món r1 không thiếu nguyên liệu
  assert.equal(result[0].missing_count, 0);

  // Kiểm tra thứ tự giảm dần theo final_score
  for (let i = 0; i < result.length - 1; i++) {
    assert.ok(result[i].final_score >= result[i + 1].final_score);
  }
});

test('matchAndRankRecipes xử lý trường hợp thiếu nguyên liệu', () => {
  const userFridge = {
    egg: { amount: 1, remaining_days: 2 }
  };

  const recipesList = [
    {
      id: 'missing-1',
      name: 'Món thiếu nguyên liệu',
      recipe_type: 'main',
      ingredients_required: [
        { ingredient_id: 'egg', amount: 2 },
        { ingredient_id: 'tomato', amount: 1 }
      ]
    }
  ];

  const result = matchAndRankRecipes(userFridge, recipesList);

  assert.equal(result.length, 1);
  assert.equal(result[0].recipe_id, 'missing-1');
  // egg có 1/2 (thiếu 1) + tomato không có trong tủ (thiếu 1) => 2 nguyên liệu thiếu
  assert.equal(result[0].missing_count, 2);
  assert.deepEqual(result[0].missing_ingredients, [
    { ingredient_id: 'egg', missing_amount: 1 },
    { ingredient_id: 'tomato', missing_amount: 1 }
  ]);
  assert.ok(result[0].match_ratio < 100);
});

test('matchAndRankRecipes trả về 0 khi không có nguyên liệu nào', () => {
  const userFridge = {};
  const recipesList = [
    {
      id: 'empty',
      name: 'Món không có gì',
      recipe_type: 'dessert',
      ingredients_required: [
        { ingredient_id: 'milk', amount: 1 }
      ]
    }
  ];

  const result = matchAndRankRecipes(userFridge, recipesList);

  assert.equal(result.length, 1);
  assert.equal(result[0].missing_count, 1);
  assert.equal(result[0].match_ratio, 0);
  assert.deepEqual(result[0].missing_ingredients[0], { ingredient_id: 'milk', missing_amount: 1 });
});

// =====================================================================
// [F4] Khẩu phần theo đầu người: options.servings
// =====================================================================

// Công thức mẫu cho 2 người ăn
function makeRecipe(overrides = {}) {
  return {
    id: 'bo-xao',
    name: 'Bò xào hành tây',
    recipe_type: 'main',
    base_portion: 2,
    ingredients_required: [
      { ingredient_id: 'beef', amount: 200 },
      { ingredient_id: 'onion', amount: 1 },
      { ingredient_id: 'garlic', amount: 2 }
    ],
    ...overrides
  };
}

// Tủ vừa đủ cho 2 người
const fridgeForTwo = () => ({
  beef: { amount: 200, remaining_days: 3 },
  onion: { amount: 1, remaining_days: 6 },
  garlic: { amount: 2, remaining_days: 8 }
});

test('servings: không truyền options, truyền {} hay servings = base_portion đều cho kết quả giống nhau', () => {
  const fridge = { beef: { amount: 100, remaining_days: 2 }, onion: { amount: 1, remaining_days: 5 } };
  const recipes = [makeRecipe()];

  const legacy = matchAndRankRecipes(fridge, recipes);

  assert.deepEqual(matchAndRankRecipes(fridge, recipes, {}), legacy);
  assert.deepEqual(matchAndRankRecipes(fridge, recipes, { servings: undefined }), legacy);
  assert.deepEqual(matchAndRankRecipes(fridge, recipes, { servings: null }), legacy);
  assert.deepEqual(matchAndRankRecipes(fridge, recipes, { servings: 2 }), legacy);
});

test('servings: không truyền thì không đòi công thức phải có base_portion (hành vi cũ)', () => {
  const recipe = makeRecipe();
  delete recipe.base_portion;

  const result = matchAndRankRecipes(fridgeForTwo(), [recipe]);

  assert.equal(result[0].missing_count, 0);
});

test('servings: số người gấp đôi thì lượng cần gấp đôi và missing_amount là phần chênh lệch', () => {
  // Tủ đủ cho 2 người; nấu cho 4 người cần beef 400, onion 2, garlic 4
  const result = matchAndRankRecipes(fridgeForTwo(), [makeRecipe()], { servings: 4 });

  assert.equal(result[0].missing_count, 3);
  assert.deepEqual(result[0].missing_ingredients, [
    { ingredient_id: 'beef', missing_amount: 200 },
    { ingredient_id: 'onion', missing_amount: 1 },
    { ingredient_id: 'garlic', missing_amount: 2 }
  ]);
  // Mỗi nguyên liệu chỉ có một nửa lượng cần => match_ratio = 50%
  assert.equal(result[0].match_ratio, 50);
});

test('servings: giảm số người thì tủ lạnh đủ nguyên liệu', () => {
  // Cho 1 người cần beef 100, onion 0.5, garlic 1
  const fridge = {
    beef: { amount: 100, remaining_days: 3 },
    onion: { amount: 1, remaining_days: 6 },
    garlic: { amount: 1, remaining_days: 8 }
  };

  const forOne = matchAndRankRecipes(fridge, [makeRecipe()], { servings: 1 });
  const forTwo = matchAndRankRecipes(fridge, [makeRecipe()]);

  assert.equal(forOne[0].missing_count, 0);
  assert.equal(forOne[0].match_ratio, 100);
  // Cùng tủ đó, nấu cho 2 người (lượng gốc) thì thiếu beef và garlic
  assert.deepEqual(forTwo[0].missing_ingredients, [
    { ingredient_id: 'beef', missing_amount: 100 },
    { ingredient_id: 'garlic', missing_amount: 1 }
  ]);
});

test('servings: tăng số người làm giảm match_ratio của cùng một tủ', () => {
  const ratios = [1, 2, 4, 8].map(servings =>
    matchAndRankRecipes(fridgeForTwo(), [makeRecipe()], { servings })[0].match_ratio
  );

  for (let i = 0; i < ratios.length - 1; i++) {
    assert.ok(ratios[i] >= ratios[i + 1], `match_ratio phải không tăng: ${ratios.join(', ')}`);
  }
  assert.equal(ratios[0], 100);
  assert.ok(ratios[3] < 100);
});

test('servings: nguyên liệu không có trong tủ thì thiếu toàn bộ lượng đã nhân, làm tròn 2 chữ số', () => {
  const recipe = makeRecipe({
    base_portion: 3,
    ingredients_required: [
      { ingredient_id: 'salt', amount: 1 },
      { ingredient_id: 'pepper', amount: 2 }
    ]
  });

  const result = matchAndRankRecipes({}, [recipe], { servings: 1 });

  assert.deepEqual(result[0].missing_ingredients, [
    { ingredient_id: 'salt', missing_amount: 0.33 },   // 1/3
    { ingredient_id: 'pepper', missing_amount: 0.67 }  // 2/3
  ]);
  assert.equal(result[0].match_ratio, 0);
});

test('servings: nguyên liệu có nhưng thiếu thì missing_amount = lượng đã nhân - lượng có, làm tròn 2 chữ số', () => {
  const recipe = makeRecipe({
    base_portion: 3,
    ingredients_required: [{ ingredient_id: 'beef', amount: 200 }]
  });
  const fridge = { beef: { amount: 100, remaining_days: 4 } };

  // Cho 2 người: 200 * 2 / 3 = 133.333... => thiếu 33.33
  const result = matchAndRankRecipes(fridge, [recipe], { servings: 2 });

  assert.deepEqual(result[0].missing_ingredients, [{ ingredient_id: 'beef', missing_amount: 33.33 }]);
  assert.equal(result[0].match_ratio, 75); // 100 / 133.33
});

test('servings: không làm thay đổi điểm khẩn cấp (urgency_score)', () => {
  const urgency = [1, 2, 6].map(servings =>
    matchAndRankRecipes(fridgeForTwo(), [makeRecipe()], { servings })[0].urgency_score
  );

  assert.deepEqual(urgency, [urgency[0], urgency[0], urgency[0]]);
});

test('servings: sai số dấu phẩy động không làm báo thiếu nguyên liệu', () => {
  // 0.1 * 3 = 0.30000000000000004 nhưng tủ có đúng 0.3 thì vẫn coi là đủ
  const recipe = makeRecipe({
    base_portion: 1,
    ingredients_required: [{ ingredient_id: 'spice', amount: 0.1 }]
  });
  const fridge = { spice: { amount: 0.3, remaining_days: 5 } };

  const result = matchAndRankRecipes(fridge, [recipe], { servings: 3 });

  assert.equal(result[0].missing_count, 0);
  assert.equal(result[0].match_ratio, 100);
});

test('servings: nhiều món cùng lúc, mỗi món nhân theo base_portion riêng của nó', () => {
  const small = makeRecipe({ id: 'small', base_portion: 1, ingredients_required: [{ ingredient_id: 'beef', amount: 100 }] });
  const large = makeRecipe({ id: 'large', base_portion: 4, ingredients_required: [{ ingredient_id: 'beef', amount: 400 }] });
  const fridge = { beef: { amount: 150, remaining_days: 4 } };

  const result = matchAndRankRecipes(fridge, [small, large], { servings: 2 });
  const byId = Object.fromEntries(result.map(r => [r.recipe_id, r]));

  // Cả hai đều quy về 100 g mỗi người => cho 2 người cần 200 g, tủ có 150 g
  assert.deepEqual(byId.small.missing_ingredients, [{ ingredient_id: 'beef', missing_amount: 50 }]);
  assert.deepEqual(byId.large.missing_ingredients, [{ ingredient_id: 'beef', missing_amount: 50 }]);
});

test('servings: không hợp lệ thì báo lỗi rõ ràng, kể cả khi danh sách công thức rỗng', () => {
  for (const bad of [0, -1, NaN, Infinity, '2']) {
    assert.throws(
      () => matchAndRankRecipes(fridgeForTwo(), [makeRecipe()], { servings: bad }),
      { name: 'TypeError', message: /servings/ },
      `servings = ${String(bad)} phải bị từ chối`
    );
  }
  assert.throws(() => matchAndRankRecipes({}, [], { servings: 0 }), TypeError);
});

test('servings: có servings mà công thức thiếu base_portion thì báo lỗi nêu rõ công thức nào', () => {
  const recipe = makeRecipe({ id: 'thieu-base' });
  delete recipe.base_portion;

  assert.throws(
    () => matchAndRankRecipes(fridgeForTwo(), [recipe], { servings: 2 }),
    { name: 'RangeError', message: /thieu-base/ }
  );
});

test('servings: dữ liệu thật, tủ rỗng và servings = 1 thì missing_amount = amount / base_portion (làm tròn 2 chữ số)', () => {
  const data = JSON.parse(readFileSync(new URL('../src/data/data.json', import.meta.url), 'utf8'));

  const result = matchAndRankRecipes({}, data.recipes, { servings: 1 });
  const byId = Object.fromEntries(result.map(r => [r.recipe_id, r]));

  assert.equal(result.length, data.recipes.length);
  for (const recipe of data.recipes) {
    const expected = recipe.ingredients_required.map(req => ({
      ingredient_id: req.ingredient_id,
      missing_amount: Math.round((req.amount / recipe.base_portion) * 100) / 100
    }));
    assert.deepEqual(byId[recipe.id].missing_ingredients, expected, `${recipe.id} sai missing_amount`);
  }
});
