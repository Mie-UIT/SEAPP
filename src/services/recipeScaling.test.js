// Test for recopeScaling.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  assertValidServings,
  scaleAmount,
  scaleRecipeIngredients
} from './recipeScaling.js';

// Công thức mẫu: 2 người ăn
function makeRecipe() {
  return {
    id: 'bo-xao',
    name: 'Bò xào hành tây',
    base_portion: 2,
    ingredients_required: [
      { ingredient_id: 'beef', amount: 200 },
      { ingredient_id: 'onion', amount: 1 },
      { ingredient_id: 'garlic', amount: 2, note: 'băm nhỏ' }
    ]
  };
}

const amounts = list => list.map(i => i.amount);

test('scaleRecipeIngredients không truyền servings thì giữ nguyên lượng gốc', () => {
  const recipe = makeRecipe();

  const result = scaleRecipeIngredients(recipe);

  assert.deepEqual(amounts(result), [200, 1, 2]);
  assert.deepEqual(result, recipe.ingredients_required);
});

test('scaleRecipeIngredients coi null giống như không truyền servings', () => {
  const result = scaleRecipeIngredients(makeRecipe(), null);

  assert.deepEqual(amounts(result), [200, 1, 2]);
});

test('scaleRecipeIngredients giữ nguyên lượng khi servings bằng base_portion', () => {
  const result = scaleRecipeIngredients(makeRecipe(), 2);

  assert.deepEqual(amounts(result), [200, 1, 2]);
});

test('scaleRecipeIngredients nhân đôi lượng khi số người gấp đôi', () => {
  const result = scaleRecipeIngredients(makeRecipe(), 4);

  assert.deepEqual(amounts(result), [400, 2, 4]);
});

test('scaleRecipeIngredients giảm lượng khi chỉ có 1 người ăn', () => {
  const result = scaleRecipeIngredients(makeRecipe(), 1);

  assert.deepEqual(amounts(result), [100, 0.5, 1]);
});

test('scaleRecipeIngredients cho phép số người lẻ như 0.5', () => {
  const result = scaleRecipeIngredients(makeRecipe(), 0.5);

  assert.deepEqual(amounts(result), [50, 0.25, 0.5]);
});

test('scaleRecipeIngredients giữ độ chính xác khi chia không tròn (không làm tròn)', () => {
  const recipe = { id: 'x', base_portion: 3, ingredients_required: [{ ingredient_id: 'a', amount: 1 }] };

  const [item] = scaleRecipeIngredients(recipe, 1);

  assert.ok(Math.abs(item.amount - 1 / 3) < 1e-12);
});

test('scaleRecipeIngredients giữ nguyên ingredient_id và các trường khác', () => {
  const result = scaleRecipeIngredients(makeRecipe(), 4);

  assert.equal(result[0].ingredient_id, 'beef');
  assert.equal(result[2].note, 'băm nhỏ');
});

test('scaleRecipeIngredients không sửa công thức gốc và trả về bản sao mới', () => {
  const recipe = makeRecipe();
  const snapshot = structuredClone(recipe);

  const result = scaleRecipeIngredients(recipe, 4);

  assert.deepEqual(recipe, snapshot);
  assert.notEqual(result[0], recipe.ingredients_required[0]);
  assert.notEqual(result, recipe.ingredients_required);
});

test('scaleRecipeIngredients trả mảng rỗng khi công thức không có nguyên liệu', () => {
  const recipe = { id: 'empty', base_portion: 2, ingredients_required: [] };

  assert.deepEqual(scaleRecipeIngredients(recipe, 4), []);
});

test('scaleRecipeIngredients báo lỗi khi servings không hợp lệ', () => {
  for (const bad of [0, -1, NaN, Infinity, '2', {}, true]) {
    assert.throws(
      () => scaleRecipeIngredients(makeRecipe(), bad),
      { name: 'TypeError', message: /servings/ },
      `servings = ${String(bad)} phải bị từ chối`
    );
  }
});

test('scaleRecipeIngredients báo lỗi khi cần nhân mà công thức thiếu base_portion', () => {
  for (const base of [undefined, 0, -2, NaN, '2']) {
    const recipe = { id: 'loi', base_portion: base, ingredients_required: [{ ingredient_id: 'a', amount: 1 }] };
    assert.throws(
      () => scaleRecipeIngredients(recipe, 2),
      { name: 'RangeError', message: /base_portion/ },
      `base_portion = ${String(base)} phải bị từ chối`
    );
  }
});

test('scaleRecipeIngredients không đòi base_portion khi không nhân (không truyền servings)', () => {
  const recipe = { id: 'cu', ingredients_required: [{ ingredient_id: 'a', amount: 3 }] };

  assert.deepEqual(amounts(scaleRecipeIngredients(recipe)), [3]);
});

test('scaleRecipeIngredients báo lỗi khi ingredients_required không phải mảng', () => {
  assert.throws(() => scaleRecipeIngredients({ id: 'x', base_portion: 2 }, 2), TypeError);
  assert.throws(() => scaleRecipeIngredients(null, 2), TypeError);
});

test('scaleRecipeIngredients báo lỗi khi amount của nguyên liệu không hợp lệ', () => {
  const recipe = { id: 'x', base_portion: 2, ingredients_required: [{ ingredient_id: 'a', amount: 'abc' }] };

  assert.throws(() => scaleRecipeIngredients(recipe, 4), { name: 'TypeError', message: /amount/ });
});

test('scaleAmount trả nguyên số khi servings bằng base_portion, kể cả số lẻ dễ sai số', () => {
  // 0.1 * 3 / 3 = 0.10000000000000002 nếu tính thẳng
  assert.equal(scaleAmount(0.1, { id: 'x', base_portion: 3 }, 3), 0.1);
});

test('scaleAmount không cần công thức khi không truyền servings', () => {
  assert.equal(scaleAmount(5, undefined, undefined), 5);
  assert.equal(scaleAmount(5, null, null), 5);
});

test('assertValidServings chấp nhận số dương và từ chối phần còn lại', () => {
  assert.doesNotThrow(() => assertValidServings(1));
  assert.doesNotThrow(() => assertValidServings(0.5));
  assert.throws(() => assertValidServings(0), TypeError);
  assert.throws(() => assertValidServings(undefined), TypeError);
});

test('dữ liệu thật: servings = base_portion giữ nguyên, servings gấp đôi thì lượng gấp đôi', () => {
  const data = JSON.parse(readFileSync(new URL('../data/data.json', import.meta.url), 'utf8'));
  assert.ok(data.recipes.length > 0);

  for (const recipe of data.recipes) {
    const same = scaleRecipeIngredients(recipe, recipe.base_portion);
    const double = scaleRecipeIngredients(recipe, recipe.base_portion * 2);
    const one = scaleRecipeIngredients(recipe, 1);

    recipe.ingredients_required.forEach((req, i) => {
      assert.equal(same[i].amount, req.amount, `${recipe.id}/${req.ingredient_id} đổi lượng khi servings = base_portion`);
      assert.ok(Math.abs(double[i].amount - req.amount * 2) < 1e-9, `${recipe.id}/${req.ingredient_id} không gấp đôi`);
      assert.ok(Math.abs(one[i].amount - req.amount / recipe.base_portion) < 1e-9, `${recipe.id}/${req.ingredient_id} sai lượng cho 1 người`);
    });
  }
});
