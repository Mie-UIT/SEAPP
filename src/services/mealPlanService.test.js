import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  DEFAULT_STAPLE_AMOUNTS,
  DEFAULT_STAPLE_CALORIES,
  DEFAULT_STAPLE_OPTIONS,
  SLOTS,
  generateWeeklyPlan,
  getRecipeRole,
  getRecipeSlots,
  mealKey
} from './mealPlanService.js';

// ---------------------------------------------------------------------------
// Dữ liệu mẫu
// ---------------------------------------------------------------------------

function makeRecipe(id, type = 'Món mặn', ingredients = null, extra = {}) {
  return {
    id,
    name: `Món ${id}`,
    recipe_type: type,
    base_portion: 2,
    nutrition_per_portion: { calories: 400 },
    is_vegetarian: false,
    ingredients_required: ingredients ?? [{ ingredient_id: `nl_${id}`, amount: 100 }],
    ...extra
  };
}

const range = n => Array.from({ length: n }, (_, i) => i + 1);
const mains = n => range(n).map(i => makeRecipe(`m${i}`, 'Món mặn'));
const soups = n => range(n).map(i => makeRecipe(`s${i}`, 'Món canh'));
const veggies = n => range(n).map(i => makeRecipe(`v${i}`, 'Món rau'));

const allMeals = plan => plan.days.flatMap(day => day.meals.map(meal => ({ ...meal, day: day.day })));
const idsOfDay = day => day.meals.flatMap(meal => meal.recipes.map(recipe => recipe.recipe_id));

// ---------------------------------------------------------------------------
// Hình dạng kết quả
// ---------------------------------------------------------------------------

test('generateWeeklyPlan: mặc định xếp 7 ngày x 3 bữa, mỗi bữa có món và số người', () => {
  const plan = generateWeeklyPlan({ recipes: [...mains(8), ...soups(8), ...veggies(8)], servings: 2 });

  assert.equal(plan.days.length, 7);
  assert.deepEqual(plan.days.map(day => day.day), [0, 1, 2, 3, 4, 5, 6]);
  for (const day of plan.days) {
    assert.deepEqual(day.meals.map(meal => meal.slot), SLOTS);
    for (const meal of day.meals) {
      assert.ok(meal.recipes.length >= 1, `ngày ${day.day} bữa ${meal.slot} không có món`);
      assert.equal(meal.servings, 2);
      assert.equal(meal.locked, false);
    }
  }
  assert.deepEqual(plan.warnings, []);
});

test('generateWeeklyPlan: chỉ xếp các ngày và bữa được yêu cầu', () => {
  const plan = generateWeeklyPlan({ recipes: mains(6), days: 3, slots: ['trua', 'toi'] });

  assert.equal(plan.days.length, 3);
  assert.deepEqual(plan.days[0].meals.map(meal => meal.slot), ['trua', 'toi']);
});

test('generateWeeklyPlan: calo của bữa = tổng calo các món + phần cơm, calo ngày = tổng các bữa', () => {
  const plan = generateWeeklyPlan({ recipes: [...mains(4), ...soups(4), ...veggies(4)] });

  for (const day of plan.days) {
    for (const meal of day.meals) {
      const dishes = meal.recipes.reduce((sum, recipe) => sum + recipe.calories_per_person, 0);
      assert.equal(meal.calories, dishes + meal.staple_calories);
      assert.equal(meal.calories_complete, true);
    }
    assert.equal(day.calories, day.meals.reduce((sum, meal) => sum + meal.calories, 0));
    assert.equal(day.target_calories, null);
  }
});

// ---------------------------------------------------------------------------
// Không lặp món
// ---------------------------------------------------------------------------

test('generateWeeklyPlan: không lặp món trong cùng ngày và không lặp ở 2 ngày liền nhau', () => {
  const plan = generateWeeklyPlan({ recipes: [...mains(10), ...soups(10), ...veggies(10)] });

  plan.days.forEach((day, index) => {
    const ids = idsOfDay(day);
    assert.equal(new Set(ids).size, ids.length, `ngày ${day.day} có món lặp trong ngày`);
    if (index > 0) {
      const previous = new Set(idsOfDay(plan.days[index - 1]));
      for (const id of ids) {
        assert.ok(!previous.has(id), `món ${id} lặp ở ngày ${day.day - 1} và ${day.day}`);
      }
    }
  });
  assert.deepEqual(plan.warnings, []);
});

test('generateWeeklyPlan: hết món để chọn thì nới lỏng quy tắc lặp và ghi cảnh báo', () => {
  const plan = generateWeeklyPlan({ recipes: mains(1), days: 3, slots: ['toi'] });

  assert.equal(plan.days.every(day => day.meals[0].recipes.length === 1), true);
  assert.deepEqual(
    plan.warnings.map(w => [w.type, w.day, w.level]),
    [['repeat_relaxed', 1, 1], ['repeat_relaxed', 2, 1]]
  );
});

test('generateWeeklyPlan: chỉ có 1 món mà phải xếp nhiều bữa trong ngày thì cho phép lặp cùng ngày, mức 2', () => {
  const plan = generateWeeklyPlan({ recipes: mains(1), days: 1, slots: ['sang', 'toi'] });

  assert.equal(plan.warnings.length, 1);
  assert.equal(plan.warnings[0].level, 2);
});

test('generateWeeklyPlan: không có món hợp lệ cho một bữa thì để trống và ghi cảnh báo no_recipe', () => {
  const onlyBreakfast = mains(3).map(recipe => ({ ...recipe, meal_type: ['sang'] }));

  const plan = generateWeeklyPlan({ recipes: onlyBreakfast, days: 2, slots: ['toi'] });

  assert.deepEqual(plan.warnings.map(w => [w.type, w.day, w.slot]), [['no_recipe', 0, 'toi'], ['no_recipe', 1, 'toi']]);
  assert.deepEqual(plan.days[0].meals[0].recipes, []);
});

// ---------------------------------------------------------------------------
// Nguyên liệu sắp hết hạn
// ---------------------------------------------------------------------------

// 12 món thường + 1 món dùng cá (đặt cuối danh sách để không được ưu tiên nhờ thứ tự)
const expiryRecipes = () => [
  ...mains(12),
  makeRecipe('ca-kho', 'Món mặn', [{ ingredient_id: 'ca', amount: 300 }])
];

test('generateWeeklyPlan: món dùng nguyên liệu sắp hết hạn được xếp vào ngày đầu tiên', () => {
  const fridge = { ca: { amount: 300, remaining_days: 1 } };

  const plan = generateWeeklyPlan({ recipes: expiryRecipes(), fridge, servings: 2, slots: ['toi'] });

  assert.deepEqual(idsOfDay(plan.days[0]), ['ca-kho']);
  assert.deepEqual(plan.days[0].uses_expiring, ['ca']);
  assert.deepEqual(plan.summary.unused_expiring, []);
});

test('generateWeeklyPlan: tắt điểm ưu tiên hạn dùng thì món cá không được xếp kịp và còn dư trong báo cáo', () => {
  const fridge = { ca: { amount: 300, remaining_days: 1 } };

  const plan = generateWeeklyPlan({
    recipes: expiryRecipes(), fridge, servings: 2, slots: ['toi'], weights: { expiry: 0, coverage: 0 }
  });

  assert.deepEqual(plan.summary.unused_expiring, [
    { ingredient_id: 'ca', remaining_days: 1, initial_amount: 300, leftover_amount: 300 }
  ]);
});

test('generateWeeklyPlan: nguyên liệu hết hạn sớm hơn được dùng trước nguyên liệu hết hạn muộn hơn', () => {
  const recipes = [
    ...mains(10),
    makeRecipe('mon-a', 'Món mặn', [{ ingredient_id: 'a', amount: 300 }]),
    makeRecipe('mon-b', 'Món mặn', [{ ingredient_id: 'b', amount: 300 }])
  ];
  const fridge = { a: { amount: 300, remaining_days: 0 }, b: { amount: 300, remaining_days: 3 } };

  const plan = generateWeeklyPlan({ recipes, fridge, servings: 2, slots: ['toi'] });
  const dayOf = id => plan.days.find(day => idsOfDay(day).includes(id))?.day;

  assert.equal(dayOf('mon-a'), 0);
  assert.ok(dayOf('mon-b') > dayOf('mon-a'));
  assert.ok(dayOf('mon-b') <= 3, 'món B phải được xếp trước khi nguyên liệu hết hạn');
});

test('generateWeeklyPlan: nguyên liệu đã hết hạn trước ngày D không được tính là dùng cho ngày D', () => {
  // Cá hết hạn hôm nay (0 ngày): chỉ ngày 0 dùng được
  const fridge = { ca: { amount: 300, remaining_days: 0 } };

  const plan = generateWeeklyPlan({ recipes: expiryRecipes(), fridge, servings: 2, slots: ['toi'] });

  assert.deepEqual(plan.days[0].uses_expiring, ['ca']);
  for (const day of plan.days.slice(1)) {
    assert.deepEqual(day.uses_expiring, [], `ngày ${day.day} không được dùng cá đã hết hạn`);
  }
});

test('generateWeeklyPlan: dùng hết phần tủ thì các bữa sau không còn được tính là dùng nguyên liệu đó', () => {
  // Tủ chỉ đủ cho 1 bữa 2 người; món cá có thể xuất hiện lại sau 2 ngày nhưng tủ đã hết cá.
  // remaining_days = 3 để nguyên liệu nằm trong ngưỡng "sắp hết hạn" (expiringWithinDays mặc định 3)
  const fridge = { ca: { amount: 300, remaining_days: 3 } };

  const plan = generateWeeklyPlan({ recipes: expiryRecipes(), fridge, servings: 2, slots: ['toi'] });

  const usingFish = plan.days.filter(day => day.uses_expiring.includes('ca'));
  assert.equal(usingFish.length, 1);
});

test('generateWeeklyPlan: báo cáo nguyên liệu sẽ hết hạn trong kế hoạch mà còn dư', () => {
  // Cá chỉ đủ nấu cho 1/3 món; số người nấu lớn hơn tủ có
  const fridge = {
    ca: { amount: 300, remaining_days: 1 },
    thit: { amount: 500, remaining_days: 30 }   // còn lâu mới hết hạn: không thuộc báo cáo
  };

  const plan = generateWeeklyPlan({ recipes: expiryRecipes(), fridge, servings: 1, slots: ['toi'], days: 3 });

  // 1 người dùng 150 g cá => còn dư 150 g (cá hết hạn sau 1 ngày, trong kế hoạch 3 ngày)
  assert.deepEqual(plan.summary.unused_expiring, [
    { ingredient_id: 'ca', remaining_days: 1, initial_amount: 300, leftover_amount: 150 }
  ]);
});

// ---------------------------------------------------------------------------
// meal_type
// ---------------------------------------------------------------------------

test('generateWeeklyPlan: tôn trọng meal_type của từng công thức', () => {
  const recipes = [
    ...range(3).map(i => makeRecipe(`sang${i}`, 'Món mặn', null, { meal_type: ['sang'] })),
    ...range(3).map(i => makeRecipe(`trua${i}`, 'Món mặn', null, { meal_type: ['trua'] })),
    ...range(3).map(i => makeRecipe(`toi${i}`, 'Món mặn', null, { meal_type: ['toi'] }))
  ];

  const plan = generateWeeklyPlan({ recipes, days: 3 });

  for (const meal of allMeals(plan)) {
    for (const recipe of meal.recipes) {
      assert.ok(recipe.recipe_id.startsWith(meal.slot), `${recipe.recipe_id} xuất hiện ở bữa ${meal.slot}`);
    }
  }
  assert.deepEqual(plan.warnings, []);
});

test('generateWeeklyPlan: công thức thiếu meal_type được coi là dùng được cho mọi bữa', () => {
  assert.deepEqual(getRecipeSlots({ id: 'x' }), SLOTS);
  assert.deepEqual(getRecipeSlots({ id: 'x', meal_type: [] }), SLOTS);
  assert.deepEqual(getRecipeSlots({ id: 'x', meal_type: ['khong-biet'] }), SLOTS);

  const plan = generateWeeklyPlan({ recipes: [...mains(6), ...soups(6), ...veggies(6)], days: 3 });

  for (const meal of allMeals(plan)) assert.ok(meal.recipes.length >= 1);
});

test('getRecipeSlots: nhận chuỗi đơn, nhiều cách viết và không phân biệt dấu', () => {
  assert.deepEqual(getRecipeSlots({ meal_type: 'sang' }), ['sang']);
  assert.deepEqual(getRecipeSlots({ meal_type: ['Sáng', 'Tối'] }), ['sang', 'toi']);
  assert.deepEqual(getRecipeSlots({ meal_type: ['lunch', 'dinner', 'lunch'] }), ['trua', 'toi']);
});

// ---------------------------------------------------------------------------
// recipe_type và ghép bữa
// ---------------------------------------------------------------------------

test('getRecipeRole: vai trò theo recipe_type và is_complete_meal', () => {
  assert.equal(getRecipeRole({ recipe_type: 'Món mặn' }), 'main');
  assert.equal(getRecipeRole({ recipe_type: 'Món xào' }), 'main');
  assert.equal(getRecipeRole({ recipe_type: 'Món canh' }), 'soup');
  assert.equal(getRecipeRole({ recipe_type: 'Món rau' }), 'veg');
  assert.equal(getRecipeRole({ recipe_type: 'Món ăn kèm' }), 'side');
  assert.equal(getRecipeRole({ recipe_type: 'Loại lạ' }), 'main');
  assert.equal(getRecipeRole({}), 'main');
  // Chưa có is_complete_meal thì "Món chính" tạm coi là ăn một mình
  assert.equal(getRecipeRole({ recipe_type: 'Món chính' }), 'complete');
  // Có nhãn thì nhãn thắng
  assert.equal(getRecipeRole({ recipe_type: 'Món chính', is_complete_meal: false }), 'main');
  assert.equal(getRecipeRole({ recipe_type: 'Món mặn', is_complete_meal: true }), 'complete');
});

test('generateWeeklyPlan: bữa trưa và tối ghép món mặn + canh + rau, mỗi vai trò một món', () => {
  const plan = generateWeeklyPlan({ recipes: [...mains(6), ...soups(6), ...veggies(6)], slots: ['trua', 'toi'], days: 4 });

  for (const meal of allMeals(plan)) {
    assert.deepEqual(meal.recipes.map(recipe => recipe.role), ['main', 'soup', 'veg']);
  }
});

test('generateWeeklyPlan: bữa sáng chỉ có một món', () => {
  const plan = generateWeeklyPlan({ recipes: [...mains(6), ...soups(6), ...veggies(6)], slots: ['sang'], days: 4 });

  for (const meal of allMeals(plan)) assert.equal(meal.recipes.length, 1);
});

test('generateWeeklyPlan: thiếu một vai trò (không có canh) thì ghép phần còn lại', () => {
  const plan = generateWeeklyPlan({ recipes: [...mains(6), ...veggies(6)], slots: ['toi'], days: 3 });

  for (const meal of allMeals(plan)) {
    assert.deepEqual(meal.recipes.map(recipe => recipe.role), ['main', 'veg']);
  }
});

test('generateWeeklyPlan: món ăn một mình (is_complete_meal) đứng riêng và không cộng phần cơm', () => {
  const recipes = range(4).map(i => makeRecipe(`c${i}`, 'Món chính', null, { is_complete_meal: true }));

  const plan = generateWeeklyPlan({ recipes, slots: ['trua'], days: 3 });

  for (const meal of allMeals(plan)) {
    assert.equal(meal.recipes.length, 1);
    assert.equal(meal.recipes[0].role, 'complete');
    assert.equal(meal.staple_calories, 0);
  }
});

test('generateWeeklyPlan: phần cơm chỉ cộng cho bữa trưa/tối ghép, và có thể tắt hoặc đổi', () => {
  const recipes = [...mains(6), ...soups(6), ...veggies(6)];

  const withStaple = generateWeeklyPlan({ recipes, days: 1 });
  const meals = Object.fromEntries(withStaple.days[0].meals.map(meal => [meal.slot, meal]));
  assert.equal(meals.sang.staple_calories, 0);
  assert.equal(meals.trua.staple_calories, DEFAULT_STAPLE_CALORIES);
  assert.equal(meals.toi.staple_calories, DEFAULT_STAPLE_CALORIES);

  const off = generateWeeklyPlan({ recipes, days: 1, staple: null });
  assert.ok(off.days[0].meals.every(meal => meal.staple_calories === 0));

  const custom = generateWeeklyPlan({ recipes, days: 1, staple: { calories: 300 } });
  assert.equal(custom.days[0].meals[1].staple_calories, 300);
});

test('generateWeeklyPlan: món thiếu dữ liệu calo thì đánh dấu calories_complete = false', () => {
  const recipes = mains(3).map(recipe => ({ ...recipe, nutrition_per_portion: undefined }));

  const plan = generateWeeklyPlan({ recipes, slots: ['toi'], days: 2, staple: null });

  for (const meal of allMeals(plan)) {
    assert.equal(meal.calories_complete, false);
    assert.equal(meal.calories, 0);
  }
});

// ---------------------------------------------------------------------------
// Số người theo từng bữa (F4)
// ---------------------------------------------------------------------------

test('generateWeeklyPlan: số người mặc định và ghi đè theo từng bữa', () => {
  const plan = generateWeeklyPlan({
    recipes: [...mains(6), ...soups(6), ...veggies(6)],
    servings: 2,
    mealServings: { [mealKey(0, 'trua')]: 5, [mealKey(2, 'toi')]: 1 },
    days: 3
  });
  const servingsOf = (day, slot) => plan.days[day].meals.find(meal => meal.slot === slot).servings;

  assert.equal(servingsOf(0, 'trua'), 5);
  assert.equal(servingsOf(2, 'toi'), 1);
  assert.equal(servingsOf(0, 'sang'), 2);
  assert.equal(servingsOf(1, 'trua'), 2);
});

test('generateWeeklyPlan: lượng dùng từ tủ được nhân theo số người của bữa', () => {
  // Tủ có 600 g cá. Món cá cần 300 g cho 2 người
  const fridge = { ca: { amount: 600, remaining_days: 1 } };
  const base = { recipes: expiryRecipes(), fridge, slots: ['toi'], days: 3 };

  const forTwo = generateWeeklyPlan({ ...base, servings: 2 });
  const forFour = generateWeeklyPlan({ ...base, servings: 4 });

  // 2 người dùng 300 g => còn dư 300 g; 4 người dùng 600 g => hết sạch
  assert.deepEqual(forTwo.summary.unused_expiring, [
    { ingredient_id: 'ca', remaining_days: 1, initial_amount: 600, leftover_amount: 300 }
  ]);
  assert.deepEqual(forFour.summary.unused_expiring, []);
  assert.equal(forFour.days[0].meals[0].servings, 4);
});

// ---------------------------------------------------------------------------
// Mục tiêu calo
// ---------------------------------------------------------------------------

test('generateWeeklyPlan: mục tiêu calo cao hơn thì thực đơn có nhiều calo hơn', () => {
  const calories = [300, 500, 700, 900, 1100, 1300, 1500];
  const recipes = calories.map((kcal, i) => makeRecipe(`c${i}`, 'Món chính', null, {
    is_complete_meal: true, nutrition_per_portion: { calories: kcal }
  }));
  const average = plan => plan.days.reduce((sum, day) => sum + day.calories, 0) / plan.days.length;

  const low = generateWeeklyPlan({ recipes, dailyTarget: { calories: 1200 }, days: 3 });
  const high = generateWeeklyPlan({ recipes, dailyTarget: { calories: 3600 }, days: 3 });

  assert.ok(average(high) > average(low), `${average(high)} phải lớn hơn ${average(low)}`);
  assert.equal(low.days[0].target_calories, 1200);
});

// ---------------------------------------------------------------------------
// Bữa đã khóa, ăn chay, seed
// ---------------------------------------------------------------------------

test('generateWeeklyPlan: bữa đã khóa được giữ nguyên và các bữa khác tránh lặp với nó', () => {
  const recipes = [...mains(6), ...soups(6), ...veggies(6)];

  const plan = generateWeeklyPlan({ recipes, locked: { '0:trua': ['m1', 's1'] }, days: 3 });

  const lockedMeal = plan.days[0].meals.find(meal => meal.slot === 'trua');
  assert.deepEqual(lockedMeal.recipes.map(recipe => recipe.recipe_id), ['m1', 's1']);
  assert.equal(lockedMeal.locked, true);
  assert.ok(!idsOfDay(plan.days[1]).includes('m1'), 'm1 không được lặp ở ngày liền kề');
  assert.ok(!idsOfDay(plan.days[1]).includes('s1'));
  const others = plan.days[0].meals.filter(meal => meal.slot !== 'trua');
  assert.ok(others.every(meal => !meal.recipes.some(recipe => ['m1', 's1'].includes(recipe.recipe_id))));
});

test('generateWeeklyPlan: bữa khóa dùng nguyên liệu trong tủ thì các bữa khác không dùng lại phần đó', () => {
  const recipes = [...expiryRecipes()];
  const fridge = { ca: { amount: 300, remaining_days: 1 } };

  const plan = generateWeeklyPlan({ recipes, fridge, servings: 2, slots: ['toi'], locked: { '0:toi': ['ca-kho'] } });

  assert.equal(plan.days.filter(day => day.uses_expiring.includes('ca')).length, 1);
});

test('generateWeeklyPlan: vegetarianOnly chỉ dùng món chay', () => {
  const recipes = [
    ...range(6).map(i => makeRecipe(`chay${i}`, 'Món mặn', null, { is_vegetarian: true })),
    ...mains(6)
  ];

  const plan = generateWeeklyPlan({ recipes, vegetarianOnly: true, slots: ['toi'], days: 4 });

  for (const meal of allMeals(plan)) {
    for (const recipe of meal.recipes) assert.ok(recipe.recipe_id.startsWith('chay'));
  }
});

test('generateWeeklyPlan: cùng seed cho cùng kết quả, khác seed cho thực đơn khác', () => {
  const recipes = mains(14);
  const run = seed => JSON.stringify(generateWeeklyPlan({ recipes, slots: ['toi'], days: 5, seed }).days);

  assert.equal(run(1), run(1));
  assert.notEqual(run(1), run(2));
  assert.equal(run(undefined), run(undefined));
});

// ---------------------------------------------------------------------------
// Đầu vào
// ---------------------------------------------------------------------------

test('generateWeeklyPlan: không sửa recipes và fridge đầu vào', () => {
  const recipes = expiryRecipes();
  const fridge = { ca: { amount: 300, remaining_days: 1 } };
  const snapshot = structuredClone({ recipes, fridge });

  generateWeeklyPlan({ recipes, fridge, servings: 2, dailyTarget: { calories: 1800 }, seed: 7 });

  assert.deepEqual({ recipes, fridge }, snapshot);
});

test('generateWeeklyPlan: bỏ qua mục tủ không hợp lệ thay vì báo lỗi', () => {
  const fridge = { a: { amount: 0, remaining_days: 2 }, b: { amount: -3, remaining_days: 2 }, c: null, d: { amount: 'x' } };

  const plan = generateWeeklyPlan({ recipes: mains(6), fridge, days: 2 });

  assert.deepEqual(plan.summary.unused_expiring, []);
});

test('generateWeeklyPlan: báo lỗi rõ khi tham số không hợp lệ', () => {
  const ok = { recipes: mains(3) };

  assert.throws(() => generateWeeklyPlan({}), { name: 'TypeError', message: /recipes/ });
  assert.throws(() => generateWeeklyPlan({ recipes: [{ id: 'x' }] }), { name: 'TypeError', message: /ingredients_required/ });
  for (const days of [0, 32, 1.5, '7']) {
    assert.throws(() => generateWeeklyPlan({ ...ok, days }), RangeError, `days = ${days}`);
  }
  for (const slots of [[], ['sang', 'sang'], ['brunch'], 'toi']) {
    assert.throws(() => generateWeeklyPlan({ ...ok, slots }), TypeError, `slots = ${JSON.stringify(slots)}`);
  }
  assert.throws(() => generateWeeklyPlan({ ...ok, servings: 0 }), { name: 'TypeError', message: /servings/ });
  assert.throws(() => generateWeeklyPlan({ ...ok, mealServings: { '0:trua': -1 } }), { name: 'TypeError', message: /servings/ });
  assert.throws(() => generateWeeklyPlan({ ...ok, mealServings: { sai: 2 } }), { name: 'TypeError', message: /Khóa bữa ăn/ });
  assert.throws(() => generateWeeklyPlan({ ...ok, dailyTarget: { calories: 0 } }), { name: 'TypeError', message: /dailyTarget/ });
  assert.throws(() => generateWeeklyPlan({ ...ok, calorieShare: { toi: -1 } }), TypeError);
});

test('generateWeeklyPlan: báo lỗi rõ khi bữa khóa không hợp lệ', () => {
  const ok = { recipes: mains(3), days: 2, slots: ['trua', 'toi'] };

  assert.throws(() => generateWeeklyPlan({ ...ok, locked: { '0:trua': ['khong-co'] } }), { name: 'RangeError', message: /khong-co/ });
  assert.throws(() => generateWeeklyPlan({ ...ok, locked: { '5:trua': ['m1'] } }), { name: 'RangeError', message: /ngoài/ });
  assert.throws(() => generateWeeklyPlan({ ...ok, locked: { '0:sang': ['m1'] } }), { name: 'RangeError', message: /slots/ });
  assert.throws(() => generateWeeklyPlan({ ...ok, locked: { '0:trua': [] } }), TypeError);
});

// ---------------------------------------------------------------------------
// Dữ liệu thật
// ---------------------------------------------------------------------------

test('dữ liệu thật: thực đơn 7 ngày hợp lệ với 53 công thức', () => {
  const data = JSON.parse(readFileSync(new URL('../data/data.json', import.meta.url), 'utf8'));
  const known = new Set(data.recipes.map(recipe => recipe.id));
  const fridge = {
    ing_012: { amount: 2, remaining_days: 1 },
    ing_001: { amount: 300, remaining_days: 2 }
  };

  const plan = generateWeeklyPlan({ recipes: data.recipes, fridge, servings: 2, dailyTarget: { calories: 1800 } });

  assert.equal(plan.days.length, 7);
  assert.deepEqual(plan.warnings, []);
  plan.days.forEach((day, index) => {
    const ids = idsOfDay(day);
    assert.equal(new Set(ids).size, ids.length);
    for (const id of ids) assert.ok(known.has(id), `công thức không tồn tại: ${id}`);
    if (index > 0) {
      const previous = new Set(idsOfDay(plan.days[index - 1]));
      assert.ok(ids.every(id => !previous.has(id)), `lặp món giữa ngày ${index - 1} và ${index}`);
    }
    for (const meal of day.meals) assert.ok(meal.recipes.length >= 1);
  });
  // Rau muống sắp hết hạn được dùng ngay trong 2 ngày đầu
  assert.ok(plan.days[0].uses_expiring.includes('ing_012') || plan.days[1].uses_expiring.includes('ing_012'));
});

// ---------------------------------------------------------------------------
// Tinh bột mức đầy đủ (ingredientCatalog): cơm/bún/mì là nguyên liệu thật
// ---------------------------------------------------------------------------

const riceCatalog = [
  { id: 'ing_078', name: 'Gạo tẻ', default_unit: 'g', base_nutrition: { calories: 1.3 } },
  { id: 'ing_022', name: 'Bún tươi', default_unit: 'g', base_nutrition: { calories: 1.1 } },
  { id: 'ing_065', name: 'Mì tôm', default_unit: 'gói', base_nutrition: { calories: 350 } }
];

// Buộc mâm ghép (không phải món ăn một mình) để chắc chắn có staple
const mixedRecipes = () => [...mains(6), ...soups(6), ...veggies(6)];

test('mức đầy đủ: không truyền ingredientCatalog thì staple_ingredient luôn null (mặc định cũ)', () => {
  const plan = generateWeeklyPlan({ recipes: mixedRecipes(), slots: ['trua'], days: 1 });

  const meal = plan.days[0].meals[0];
  assert.equal(meal.staple_ingredient, null);
  assert.equal(meal.staple_calories, DEFAULT_STAPLE_CALORIES);
});

test('mức đầy đủ: mặc định dùng ingredient đầu tiên trong stapleOptions (Gạo tẻ), tính đúng calo từ base_nutrition', () => {
  const plan = generateWeeklyPlan({ recipes: mixedRecipes(), ingredientCatalog: riceCatalog, slots: ['trua'], days: 1 });

  const meal = plan.days[0].meals[0];
  assert.deepEqual(meal.staple_ingredient, { ingredient_id: 'ing_078', amount_per_person: DEFAULT_STAPLE_AMOUNTS.ing_078 });
  assert.equal(meal.staple_calories, 1.3 * DEFAULT_STAPLE_AMOUNTS.ing_078); // 195
});

test('mức đầy đủ: mealStaples đổi tinh bột cho đúng bữa, các bữa khác vẫn dùng mặc định', () => {
  const plan = generateWeeklyPlan({
    recipes: mixedRecipes(), ingredientCatalog: riceCatalog, slots: ['trua'], days: 2,
    mealStaples: { '0:trua': 'ing_022' }
  });

  assert.equal(plan.days[0].meals[0].staple_ingredient.ingredient_id, 'ing_022');
  assert.equal(plan.days[0].meals[0].staple_calories, round2(1.1 * DEFAULT_STAPLE_AMOUNTS.ing_022)); // 220
  assert.equal(plan.days[1].meals[0].staple_ingredient.ingredient_id, 'ing_078'); // mặc định
});

test("mức đầy đủ: mealStaples = null hoặc 'none' nghĩa là bữa đó không có tinh bột", () => {
  const plan = generateWeeklyPlan({
    recipes: mixedRecipes(), ingredientCatalog: riceCatalog, slots: ['trua'], days: 2,
    mealStaples: { '0:trua': null, '1:trua': 'none' }
  });

  for (const day of plan.days) {
    assert.equal(day.meals[0].staple_ingredient, null);
    assert.equal(day.meals[0].staple_calories, 0);
  }
});

test('mức đầy đủ: defaultStapleIngredientId = null thì mặc định không có tinh bột, trừ bữa được khai riêng', () => {
  const plan = generateWeeklyPlan({
    recipes: mixedRecipes(), ingredientCatalog: riceCatalog, slots: ['trua'], days: 2,
    defaultStapleIngredientId: null, mealStaples: { '1:trua': 'ing_065' }
  });

  assert.equal(plan.days[0].meals[0].staple_ingredient, null);
  assert.equal(plan.days[1].meals[0].staple_ingredient.ingredient_id, 'ing_065');
  assert.equal(plan.days[1].meals[0].staple_calories, 350 * DEFAULT_STAPLE_AMOUNTS.ing_065); // 1 gói
});

test('mức đầy đủ: stapleOptions và stapleAmounts tùy chỉnh được, không bắt buộc dùng mặc định', () => {
  const customCatalog = [{ id: 'ing_999', name: 'Khoai lang', default_unit: 'g', base_nutrition: { calories: 0.9 } }];

  const plan = generateWeeklyPlan({
    recipes: mixedRecipes(), ingredientCatalog: customCatalog, slots: ['trua'], days: 1,
    stapleOptions: ['ing_999'], stapleAmounts: { ing_999: 250 }
  });

  assert.deepEqual(plan.days[0].meals[0].staple_ingredient, { ingredient_id: 'ing_999', amount_per_person: 250 });
});

test('mức đầy đủ: món ăn một mình (is_complete_meal) không bao giờ có staple_ingredient', () => {
  const recipes = range(3).map(i => makeRecipe(`c${i}`, 'Món chính', null, { is_complete_meal: true }));

  const plan = generateWeeklyPlan({ recipes, ingredientCatalog: riceCatalog, slots: ['trua'], days: 2 });

  for (const day of plan.days) {
    assert.equal(day.meals[0].staple_ingredient, null);
    assert.equal(day.meals[0].staple_calories, 0);
  }
});

test('mức đầy đủ: bữa sáng không cộng staple dù có ingredientCatalog (giống mức đơn giản)', () => {
  const plan = generateWeeklyPlan({ recipes: mixedRecipes(), ingredientCatalog: riceCatalog, slots: ['sang'], days: 1 });

  assert.equal(plan.days[0].meals[0].staple_ingredient, null);
});

test('mức đầy đủ: bữa đã khóa (locked) cũng được tính staple_ingredient như bữa thường', () => {
  const recipes = mixedRecipes();
  const [main] = recipes.filter(r => r.id.startsWith('m'));
  const [soup] = recipes.filter(r => r.id.startsWith('s'));

  const plan = generateWeeklyPlan({
    recipes, ingredientCatalog: riceCatalog, slots: ['trua'], days: 1,
    locked: { '0:trua': [main.id, soup.id] }, mealStaples: { '0:trua': 'ing_065' }
  });

  assert.equal(plan.days[0].meals[0].locked, true);
  assert.equal(plan.days[0].meals[0].staple_ingredient.ingredient_id, 'ing_065');
});

test('mức đầy đủ: ảnh hưởng đúng tới mealFit khi có dailyTarget (ngân sách tính theo staple thật, không phải DEFAULT_STAPLE_CALORIES)', () => {
  // Mì tôm (350 kcal) chiếm phần lớn ngân sách hơn cơm (195 kcal) nên phần món mặn/canh/rau
  // phải "nhường" ngân sách lại — khác với khi dùng mức đơn giản (luôn trừ đúng 200 kcal).
  const withRice = generateWeeklyPlan({
    recipes: mixedRecipes(), ingredientCatalog: riceCatalog, slots: ['trua'], days: 1,
    dailyTarget: { calories: 1800 }, mealStaples: { '0:trua': 'ing_078' }
  });
  const withNoodle = generateWeeklyPlan({
    recipes: mixedRecipes(), ingredientCatalog: riceCatalog, slots: ['trua'], days: 1,
    dailyTarget: { calories: 1800 }, mealStaples: { '0:trua': 'ing_065' }
  });

  assert.equal(withRice.days[0].meals[0].staple_calories, 195);
  assert.equal(withNoodle.days[0].meals[0].staple_calories, 350);
});

test('báo lỗi rõ khi tham số "mức đầy đủ" không hợp lệ', () => {
  const ok = { recipes: mixedRecipes(), slots: ['trua'], days: 1, ingredientCatalog: riceCatalog };

  assert.throws(() => generateWeeklyPlan({ ...ok, stapleOptions: [] }), TypeError);
  assert.throws(() => generateWeeklyPlan({ ...ok, stapleOptions: ['ing_khong_ton_tai'] }), { name: 'RangeError', message: /ing_khong_ton_tai/ });
  assert.throws(() => generateWeeklyPlan({ ...ok, stapleAmounts: { ing_078: 0 } }), { name: 'TypeError', message: /stapleAmounts/ });
  assert.throws(() => generateWeeklyPlan({ ...ok, stapleAmounts: {} }), TypeError); // thiếu amount cho ing_078
  assert.throws(() => generateWeeklyPlan({ ...ok, defaultStapleIngredientId: 'ing_khong_co_trong_options' }), { name: 'RangeError', message: /defaultStapleIngredientId/ });
  assert.throws(() => generateWeeklyPlan({ ...ok, mealStaples: { '0:trua': 'ing_khong_hop_le' } }), { name: 'RangeError', message: /mealStaples/ });
  assert.throws(() => generateWeeklyPlan({ ...ok, mealStaples: { sai_dinh_dang: 'ing_078' } }), TypeError);
  assert.throws(() => generateWeeklyPlan({ recipes: mixedRecipes(), slots: ['trua'], days: 1, mealStaples: { '0:trua': 'ing_078' } }), { name: 'TypeError', message: /mealStaples/ });
  assert.throws(() => generateWeeklyPlan({ ...ok, ingredientCatalog: 'khong-phai-mang' }), TypeError);
});

test('mức đầy đủ: không sửa ingredientCatalog đầu vào', () => {
  const catalogCopy = structuredClone(riceCatalog);

  generateWeeklyPlan({ recipes: mixedRecipes(), ingredientCatalog: catalogCopy, slots: ['trua'], days: 2, seed: 3 });

  assert.deepEqual(catalogCopy, riceCatalog);
});

test('dữ liệu thật: mức đầy đủ chạy được trên toàn bộ data.json, mọi staple_ingredient (nếu có) nằm trong stapleOptions', () => {
  const data = JSON.parse(readFileSync(new URL('../data/data.json', import.meta.url), 'utf8'));
  const nonComplete = data.recipes.filter(recipe => getRecipeRole(recipe) !== 'complete');

  const plan = generateWeeklyPlan({ recipes: nonComplete, ingredientCatalog: data.ingredients, days: 3 });

  const seen = plan.days.flatMap(day => day.meals).map(meal => meal.staple_ingredient).filter(Boolean);
  assert.ok(seen.length > 0, 'phải có ít nhất một bữa trưa/tối dùng tinh bột thật');
  for (const item of seen) {
    assert.ok(DEFAULT_STAPLE_OPTIONS.includes(item.ingredient_id));
    assert.ok(item.amount_per_person > 0);
  }
});

function round2(value) { return Math.round(value * 100) / 100; }

test('avoidByMeal & seed: tái tạo thực đơn đổi sang món khác cho bữa sáng ngày đầu và tránh lặp ngày liền kề', () => {
  const data = JSON.parse(readFileSync(new URL('../data/data.json', import.meta.url), 'utf8'));
  const plan1 = generateWeeklyPlan({ recipes: data.recipes, days: 4, seed: 1 });
  const day0Breakfast1 = plan1.days[0].meals.find(m => m.slot === 'sang').recipes.map(r => r.recipe_id);

  const avoidByMeal = {};
  for (const d of plan1.days) {
    for (const m of d.meals) {
      avoidByMeal[`${d.day}:${m.slot}`] = m.recipes.map(r => r.recipe_id);
    }
  }

  const plan2 = generateWeeklyPlan({ recipes: data.recipes, days: 4, seed: 2, avoidByMeal });
  const day0Breakfast2 = plan2.days[0].meals.find(m => m.slot === 'sang').recipes.map(r => r.recipe_id);
  assert.notDeepEqual(day0Breakfast2, day0Breakfast1, 'Bữa sáng ngày 0 phải đổi sang món khác khi Tạo lại');

  // Kiểm tra các ngày liền kề không lặp món ở bữa sáng
  for (let i = 1; i < plan2.days.length; i += 1) {
    const prev = plan2.days[i - 1].meals.find(m => m.slot === 'sang').recipes.map(r => r.recipe_id);
    const curr = plan2.days[i].meals.find(m => m.slot === 'sang').recipes.map(r => r.recipe_id);
    assert.ok(curr.every(id => !prev.includes(id)), 'Không lặp món bữa sáng ở 2 ngày liên tiếp');
  }
});
