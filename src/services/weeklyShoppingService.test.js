import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { buildWeeklyShoppingList } from './weeklyShoppingService.js';
import { generateWeeklyPlan } from './mealPlanService.js';
import { scaleAmount } from './recipeScaling.js';

// Công thức mẫu cho 2 người ăn
const recipes = () => [
  {
    id: 'bo-xao',
    name: 'Bò xào hành tây',
    base_portion: 2,
    ingredients_required: [
      { ingredient_id: 'beef', amount: 300 },
      { ingredient_id: 'onion', amount: 1 }
    ]
  },
  {
    id: 'rau-muong',
    name: 'Rau muống xào tỏi',
    base_portion: 2,
    ingredients_required: [{ ingredient_id: 'morning_glory', amount: 1 }]
  },
  {
    id: 'bo-nuong',
    name: 'Bò nướng',
    base_portion: 2,
    ingredients_required: [{ ingredient_id: 'beef', amount: 100 }]
  }
];

const meal = (servings, ...ids) => ({ servings, recipes: ids.map(recipe_id => ({ recipe_id })) });

// Kế hoạch: bò xào ngày 0 và ngày 3 (kèm rau muống), ngày 1 trống
const plan = () => ({
  days: [
    { day: 0, meals: [meal(2, 'bo-xao')] },
    { day: 1, meals: [] },
    { day: 3, meals: [meal(2, 'bo-xao', 'rau-muong')] }
  ]
});

const byId = list => Object.fromEntries(list.map(item => [item.ingredient_id, item]));

test('buildWeeklyShoppingList: trừ tủ lạnh, trả lượng thiếu và các ngày cần dùng', () => {
  const fridge = { beef: { amount: 100, remaining_days: 6 } };

  const list = byId(buildWeeklyShoppingList({ plan: plan(), fridge, recipes: recipes() }));

  // Bò cần 300 + 300 = 600 g, tủ có 100 g => mua 500 g
  assert.equal(list.beef.needed_amount, 600);
  assert.equal(list.beef.from_fridge_amount, 100);
  assert.equal(list.beef.missing_amount, 500);
  assert.deepEqual(list.beef.days, [0, 3]);
  assert.equal(list.beef.fridge_expired_before_use, false);
  // Hành và rau muống không có trong tủ
  assert.equal(list.onion.missing_amount, 2);
  assert.deepEqual(list.morning_glory.days, [3]);
});

test('buildWeeklyShoppingList: hàng trong tủ dùng cho ngày sớm trước, ngày sau mới thiếu', () => {
  // Tủ có 300 g bò còn 6 ngày: đủ cho ngày 0, ngày 3 phải mua
  const fridge = { beef: { amount: 300, remaining_days: 6 } };

  const [beef] = buildWeeklyShoppingList({ plan: plan(), fridge, recipes: recipes() })
    .filter(item => item.ingredient_id === 'beef');

  assert.equal(beef.missing_amount, 300);
  assert.deepEqual(beef.days, [3]);
});

test('buildWeeklyShoppingList: hàng hết hạn trước ngày dùng thì không được tính và có cảnh báo', () => {
  // Rau muống còn 1 ngày hạn, nhưng cần dùng vào ngày 3
  const fridge = { morning_glory: { amount: 1, remaining_days: 1 } };

  const list = byId(buildWeeklyShoppingList({ plan: plan(), fridge, recipes: recipes() }));

  assert.equal(list.morning_glory.from_fridge_amount, 0);
  assert.equal(list.morning_glory.missing_amount, 1);
  assert.equal(list.morning_glory.fridge_expired_before_use, true);
});

test('buildWeeklyShoppingList: hạn dùng đúng bằng ngày cần thì vẫn dùng được', () => {
  const fridge = { morning_glory: { amount: 1, remaining_days: 3 } };

  const list = buildWeeklyShoppingList({ plan: plan(), fridge, recipes: recipes() });

  assert.equal(list.find(item => item.ingredient_id === 'morning_glory'), undefined);
});

test('buildWeeklyShoppingList: lô mới mua được tính riêng với lô cũ sắp hết hạn', () => {
  const customPlan = {
    days: [{ day: 3, meals: [meal(2, 'bo-nuong')] }]
  };
  const fridge = {
    beef: {
      amount: 300,
      remaining_days: 1,
      lots: [
        { amount: 100, remaining_days: 1 },
        { amount: 200, remaining_days: 7 }
      ]
    }
  };

  const list = buildWeeklyShoppingList({
    plan: customPlan,
    fridge,
    recipes: recipes(),
    includeCovered: true
  });

  assert.equal(list[0].ingredient_id, 'beef');
  assert.equal(list[0].from_fridge_amount, 100);
  assert.equal(list[0].missing_amount, 0);
});

test('buildWeeklyShoppingList: chỉ tính các ngày được chọn', () => {
  const only3 = byId(buildWeeklyShoppingList({ plan: plan(), selectedDays: [3], recipes: recipes() }));

  assert.equal(only3.beef.missing_amount, 300);
  assert.deepEqual(only3.beef.days, [3]);

  const only0 = byId(buildWeeklyShoppingList({ plan: plan(), selectedDays: [0], recipes: recipes() }));
  assert.equal(only0.morning_glory, undefined);
});

test('buildWeeklyShoppingList: ngày chọn không cần sắp xếp và có thể trùng', () => {
  const sorted = buildWeeklyShoppingList({ plan: plan(), selectedDays: [0, 3], recipes: recipes() });
  const messy = buildWeeklyShoppingList({ plan: plan(), selectedDays: [3, 0, 3], recipes: recipes() });

  assert.deepEqual(messy, sorted);
});

test('buildWeeklyShoppingList: tủ lạnh chỉ dành cho các ngày được chọn, không trừ cho ngày không chọn', () => {
  // Ngày 0 không chọn nên 300 g bò trong tủ vẫn còn cho ngày 3
  const fridge = { beef: { amount: 300, remaining_days: 6 } };

  const list = buildWeeklyShoppingList({ plan: plan(), selectedDays: [3], fridge, recipes: recipes() });

  assert.equal(list.find(item => item.ingredient_id === 'beef'), undefined);
});

test('buildWeeklyShoppingList: nhân lượng theo số người của từng bữa', () => {
  const customPlan = {
    days: [
      { day: 0, meals: [meal(4, 'bo-xao')] },   // 4 người: bò 600, hành 2
      { day: 1, meals: [meal(1, 'bo-xao')] }    // 1 người: bò 150, hành 0.5
    ]
  };

  const list = byId(buildWeeklyShoppingList({ plan: customPlan, recipes: recipes() }));

  assert.equal(list.beef.missing_amount, 750);
  assert.equal(list.onion.missing_amount, 2.5);
});

test('buildWeeklyShoppingList: gộp cùng một nguyên liệu của nhiều món trong cùng ngày', () => {
  const customPlan = { days: [{ day: 0, meals: [meal(2, 'bo-xao'), meal(2, 'bo-nuong')] }] };

  const list = byId(buildWeeklyShoppingList({ plan: customPlan, recipes: recipes() }));

  assert.equal(list.beef.needed_amount, 400);
  assert.equal(list.beef.missing_amount, 400);
});

test('buildWeeklyShoppingList: làm tròn 2 chữ số thập phân', () => {
  const customRecipes = [{
    id: 'x', base_portion: 3, ingredients_required: [{ ingredient_id: 'salt', amount: 1 }]
  }];
  const customPlan = { days: [{ day: 0, meals: [meal(1, 'x')] }] };

  const [item] = buildWeeklyShoppingList({ plan: customPlan, recipes: customRecipes });

  assert.equal(item.missing_amount, 0.33);
  assert.equal(item.needed_amount, 0.33);
});

test('buildWeeklyShoppingList: includeCovered trả cả nguyên liệu tủ đã đủ', () => {
  const fridge = { beef: { amount: 1000, remaining_days: 6 } };

  const defaultList = buildWeeklyShoppingList({ plan: plan(), fridge, recipes: recipes() });
  const full = byId(buildWeeklyShoppingList({ plan: plan(), fridge, recipes: recipes(), includeCovered: true }));

  assert.equal(defaultList.find(item => item.ingredient_id === 'beef'), undefined);
  assert.equal(full.beef.missing_amount, 0);
  assert.equal(full.beef.from_fridge_amount, 600);
  assert.deepEqual(full.beef.days, []);
});

test('buildWeeklyShoppingList: tủ đủ hết thì trả mảng rỗng, kế hoạch rỗng cũng vậy', () => {
  const fridge = {
    beef: { amount: 1000, remaining_days: 6 },
    onion: { amount: 10, remaining_days: 6 },
    morning_glory: { amount: 5, remaining_days: 6 }
  };

  assert.deepEqual(buildWeeklyShoppingList({ plan: plan(), fridge, recipes: recipes() }), []);
  assert.deepEqual(buildWeeklyShoppingList({ plan: { days: [] }, recipes: recipes() }), []);
});

test('buildWeeklyShoppingList: sắp theo ngày thiếu đầu tiên', () => {
  const customPlan = {
    days: [
      { day: 0, meals: [meal(2, 'rau-muong')] },
      { day: 2, meals: [meal(2, 'bo-xao')] }
    ]
  };

  const ids = buildWeeklyShoppingList({ plan: customPlan, recipes: recipes() }).map(item => item.ingredient_id);

  assert.deepEqual(ids, ['morning_glory', 'beef', 'onion']);
});

test('buildWeeklyShoppingList: remaining_days thiếu thì coi như không hết hạn', () => {
  const fridge = { morning_glory: { amount: 1 } };

  const list = buildWeeklyShoppingList({ plan: plan(), fridge, recipes: recipes() });

  assert.equal(list.find(item => item.ingredient_id === 'morning_glory'), undefined);
});

test('buildWeeklyShoppingList: không sửa plan, fridge hay công thức đầu vào', () => {
  const inputPlan = plan();
  const inputFridge = { beef: { amount: 100, remaining_days: 6 } };
  const inputRecipes = recipes();
  const snapshot = structuredClone({ inputPlan, inputFridge, inputRecipes });

  buildWeeklyShoppingList({ plan: inputPlan, fridge: inputFridge, recipes: inputRecipes });

  assert.deepEqual({ inputPlan, inputFridge, inputRecipes }, snapshot);
});

test('buildWeeklyShoppingList: nhận recipesById dạng object hoặc Map, cho kết quả như truyền mảng', () => {
  const list = recipes();
  const expected = buildWeeklyShoppingList({ plan: plan(), recipes: list });

  const asObject = Object.fromEntries(list.map(recipe => [recipe.id, recipe]));
  const asMap = new Map(list.map(recipe => [recipe.id, recipe]));

  assert.deepEqual(buildWeeklyShoppingList({ plan: plan(), recipesById: asObject }), expected);
  assert.deepEqual(buildWeeklyShoppingList({ plan: plan(), recipesById: asMap }), expected);
});

test('buildWeeklyShoppingList: báo lỗi rõ khi đầu vào không hợp lệ', () => {
  assert.throws(() => buildWeeklyShoppingList({ recipes: recipes() }), TypeError);
  assert.throws(() => buildWeeklyShoppingList({ plan: { days: 'x' }, recipes: recipes() }), TypeError);
  assert.throws(() => buildWeeklyShoppingList({ plan: plan() }), { name: 'TypeError', message: /recipes/ });
  assert.throws(
    () => buildWeeklyShoppingList({ plan: plan(), recipes: recipes(), selectedDays: [9] }),
    { name: 'RangeError', message: /Ngày 9/ }
  );
  assert.throws(() => buildWeeklyShoppingList({ plan: plan(), recipes: recipes(), selectedDays: ['0'] }), TypeError);
  assert.throws(() => buildWeeklyShoppingList({ plan: plan(), recipes: recipes(), selectedDays: 3 }), TypeError);
  assert.throws(
    () => buildWeeklyShoppingList({ plan: { days: [{ day: 0, meals: [meal(2, 'khong-co')] }] }, recipes: recipes() }),
    { name: 'RangeError', message: /khong-co/ }
  );
  assert.throws(
    () => buildWeeklyShoppingList({ plan: { days: [{ day: 0, meals: [meal(0, 'bo-xao')] }] }, recipes: recipes() }),
    { name: 'TypeError', message: /servings/ }
  );
});

test('dữ liệu thật: tổng lượng cần khớp với tính tay từ kế hoạch, và cần = lấy từ tủ + thiếu', () => {
  const data = JSON.parse(readFileSync(new URL('../data/data.json', import.meta.url), 'utf8'));
  const fridge = {
    ing_012: { amount: 2, remaining_days: 1 },
    ing_001: { amount: 300, remaining_days: 2 },
    ing_078: { amount: 500, remaining_days: 100 }
  };
  const planned = generateWeeklyPlan({
    recipes: data.recipes, fridge, servings: 2, mealServings: { '0:trua': 5 }, dailyTarget: { calories: 1800 }
  });
  const byRecipe = new Map(data.recipes.map(recipe => [recipe.id, recipe]));

  // Tính tay lượng cần cho cả tuần
  const expectedNeeds = {};
  for (const day of planned.days) {
    for (const m of day.meals) {
      for (const planned_ of m.recipes) {
        const recipe = byRecipe.get(planned_.recipe_id);
        for (const req of recipe.ingredients_required) {
          expectedNeeds[req.ingredient_id] = (expectedNeeds[req.ingredient_id] ?? 0) + scaleAmount(req.amount, recipe, m.servings);
        }
      }
    }
  }

  const list = buildWeeklyShoppingList({ plan: planned, fridge, recipes: data.recipes, includeCovered: true });

  assert.equal(list.length, Object.keys(expectedNeeds).length);
  for (const item of list) {
    assert.ok(Math.abs(item.needed_amount - expectedNeeds[item.ingredient_id]) < 0.01, `${item.ingredient_id} sai tổng lượng cần`);
    assert.ok(Math.abs(item.needed_amount - item.from_fridge_amount - item.missing_amount) < 0.02, `${item.ingredient_id}: cần != lấy từ tủ + thiếu`);
    assert.ok(item.from_fridge_amount <= (fridge[item.ingredient_id]?.amount ?? 0) + 1e-9, `${item.ingredient_id} lấy từ tủ nhiều hơn tủ có`);
  }
});

// ---------------------------------------------------------------------------
// [F2 mức đầy đủ] meal.staple_ingredient (Gạo tẻ/Bún tươi/Mì tôm) được tính vào danh sách đi chợ
// ---------------------------------------------------------------------------

const mealWithStaple = (servings, stapleId, amountPerPerson, ...ids) => ({
  servings,
  recipes: ids.map(recipe_id => ({ recipe_id })),
  staple_ingredient: stapleId ? { ingredient_id: stapleId, amount_per_person: amountPerPerson } : null
});

test('staple_ingredient: được cộng vào nhu cầu của đúng ngày, nhân theo số người của bữa', () => {
  const planWithStaple = { days: [{ day: 0, meals: [mealWithStaple(2, 'ing_078', 150, 'rau-muong')] }] };

  const list = byId(buildWeeklyShoppingList({ plan: planWithStaple, recipes: recipes() }));

  assert.equal(list.ing_078.needed_amount, 300); // 150 * 2 người
  assert.equal(list.ing_078.missing_amount, 300);
  assert.deepEqual(list.ing_078.days, [0]);
});

test('staple_ingredient: trừ được từ tủ lạnh và tôn trọng hạn dùng, giống mọi nguyên liệu khác', () => {
  const planWithStaple = { days: [{ day: 0, meals: [mealWithStaple(2, 'ing_078', 150, 'rau-muong')] }] };
  const fridge = { ing_078: { amount: 300, remaining_days: 6 } };

  const list = buildWeeklyShoppingList({ plan: planWithStaple, fridge, recipes: recipes() });

  assert.equal(list.find(item => item.ingredient_id === 'ing_078'), undefined); // tủ đã đủ
});

test('staple_ingredient: gộp với nhu cầu từ chính công thức nếu trùng ingredient_id', () => {
  // Món "rau-muong" cần 1 đơn vị morning_glory; staple cũng chọn morning_glory 1 đơn vị/người
  const planWithStaple = { days: [{ day: 0, meals: [mealWithStaple(2, 'morning_glory', 1, 'rau-muong')] }] };

  const list = byId(buildWeeklyShoppingList({ plan: planWithStaple, recipes: recipes() }));

  // Công thức: 1 (base_portion 2, servings 2 => 1) + staple: 1 * 2 người = 2 => tổng 3
  assert.equal(list.morning_glory.needed_amount, 3);
});

test('staple_ingredient: null (bữa không có tinh bột) không thêm gì vào danh sách', () => {
  const planWithStaple = { days: [{ day: 0, meals: [mealWithStaple(2, null, 0, 'rau-muong')] }] };

  const list = buildWeeklyShoppingList({ plan: planWithStaple, recipes: recipes() });

  assert.equal(list.length, 1); // chỉ có morning_glory từ công thức, không có mục nào thừa
});

test('staple_ingredient: bữa không có trường này (plan cũ, mức đơn giản) vẫn chạy bình thường', () => {
  const oldStylePlan = { days: [{ day: 0, meals: [{ servings: 2, recipes: [{ recipe_id: 'rau-muong' }] }] }] };

  assert.deepEqual(
    buildWeeklyShoppingList({ plan: oldStylePlan, recipes: recipes() }),
    buildWeeklyShoppingList({ plan: { days: [{ day: 0, meals: [mealWithStaple(2, null, 0, 'rau-muong')] }] }, recipes: recipes() })
  );
});

test('dữ liệu thật: tích hợp mealPlanService (mức đầy đủ) -> weeklyShoppingService, Gạo tẻ/Bún tươi xuất hiện trong danh sách đi chợ', async () => {
  const { generateWeeklyPlan, getRecipeRole } = await import('./mealPlanService.js');
  const data = JSON.parse(readFileSync(new URL('../data/data.json', import.meta.url), 'utf8'));
  const nonComplete = data.recipes.filter(recipe => getRecipeRole(recipe) !== 'complete');

  const planned = generateWeeklyPlan({ recipes: nonComplete, ingredientCatalog: data.ingredients, servings: 2, days: 3 });
  const list = buildWeeklyShoppingList({ plan: planned, recipes: nonComplete });

  const stapleIdsUsed = new Set(
    planned.days.flatMap(day => day.meals).map(meal => meal.staple_ingredient?.ingredient_id).filter(Boolean)
  );
  for (const id of stapleIdsUsed) {
    const item = list.find(x => x.ingredient_id === id);
    assert.ok(item, `nguyên liệu tinh bột "${id}" phải xuất hiện trong danh sách đi chợ`);
    assert.ok(item.needed_amount > 0);
  }
});
