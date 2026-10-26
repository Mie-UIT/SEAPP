import test from 'node:test';
import assert from 'node:assert/strict';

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
  assert.equal(result[0].missing_count, 1);
  assert.deepEqual(result[0].missing_ingredients, ['tomato']);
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
  assert.equal(result[0].missing_ingredients[0], 'milk');
});
