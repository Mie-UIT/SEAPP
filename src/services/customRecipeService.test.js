import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addCustomRecipe,
  getCustomRecipeEntries,
  deleteCustomRecipe,
  mergeWithCustomRecipes
} from './customRecipeService.js';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: k => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: k => map.delete(k)
  };
}

test('1. Thêm, đọc, gộp và xóa công thức tự tạo (Món của tôi)', () => {
  const storage = createMemoryStorage();
  const created = addCustomRecipe(
    {
      name: 'Trứng chiên hành lá',
      recipe_type: 'Món mặn',
      cook_time_minutes: 10,
      base_portion: 2,
      ingredients_required: [
        { ingredient_id: 'ing_001', amount: 3 },
        { ingredient_id: 'ing_007', amount: 2 }
      ],
      steps_text: 'Đánh tan trứng với hành.\nChiên vàng đều 2 mặt.'
    },
    storage
  );

  assert.ok(created.recipe.id.startsWith('custom_'));
  assert.equal(created.recipe.is_custom, true);
  assert.equal(created.guide.steps.length, 2);
  assert.equal(getCustomRecipeEntries(storage).length, 1);

  const merged = mergeWithCustomRecipes([{ id: 'rec_001', name: 'Canh rau' }], [{ recipe_id: 'rec_001' }], storage);
  assert.equal(merged.recipes.length, 2);
  assert.equal(merged.recipes[0].name, 'Trứng chiên hành lá');

  assert.equal(deleteCustomRecipe(created.recipe.id, storage), true);
  assert.equal(getCustomRecipeEntries(storage).length, 0);
});

