/**
 * customRecipeService.js - Quản lý công thức nấu ăn do người dùng tự thêm ("Món của tôi").
 * Lưu trữ cục bộ trong LocalStorage và gộp vào danh sách công thức của app.
 */

import { getStorageAdapter } from './storageService.js';

export const CUSTOM_RECIPES_STORAGE_KEY = 'miaucook_custom_recipes';

function safeReadList(storage = getStorageAdapter()) {
  try {
    const raw = storage.getItem(CUSTOM_RECIPES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveList(list, storage = getStorageAdapter()) {
  storage.setItem(CUSTOM_RECIPES_STORAGE_KEY, JSON.stringify(list));
}

export function getCustomRecipeEntries(storage = getStorageAdapter()) {
  return safeReadList(storage).filter(e => e?.recipe?.id && e?.recipe?.name);
}

export function addCustomRecipe(input = {}, storage = getStorageAdapter()) {
  const name = String(input.name || '').trim();
  if (!name) throw new Error('Vui lòng nhập tên món ăn.');

  const recipeType = String(input.recipe_type || 'Món mặn').trim() || 'Món mặn';
  const cookMinutes = Math.max(1, Math.min(240, Math.round(Number(input.cook_time_minutes) || 15)));
  const basePortion = Math.max(1, Math.min(20, Math.round(Number(input.base_portion) || 2)));
  const rawIngs = Array.isArray(input.ingredients_required) ? input.ingredients_required : [];
  const ingredientsRequired = rawIngs
    .filter(it => it && it.ingredient_id && Number(it.amount) > 0)
    .map(it => ({
      ingredient_id: String(it.ingredient_id),
      amount: Number(it.amount)
    }));

  if (ingredientsRequired.length === 0) {
    throw new Error('Vui lòng chọn ít nhất 1 nguyên liệu cho món ăn.');
  }

  const id = `custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const recipe = {
    id,
    name,
    recipe_type: recipeType,
    base_portion: basePortion,
    nutrition_per_portion: {
      calories: Math.max(0, Math.round(Number(input.calories) || 320)),
      protein: 15,
      fat: 12,
      carbs: 35
    },
    ingredients_required: ingredientsRequired,
    is_vegetarian: Boolean(input.is_vegetarian),
    is_diet_friendly: false,
    cook_time_minutes: cookMinutes,
    is_quick_cook: cookMinutes <= 15,
    meal_type: Array.isArray(input.meal_type) && input.meal_type.length > 0 ? input.meal_type : ['sang', 'trua', 'toi'],
    is_custom: true
  };

  const stepLines = String(input.steps_text || '')
    .split(/\r?\n/)
    .map(s => s.trim())
    .filter(Boolean);

  const steps = (stepLines.length > 0 ? stepLines : ['Sơ chế nguyên liệu sạch sẽ.', `Chế biến ${name} vừa chín tới và thưởng thức.`]).map(
    (content, idx) => ({
      step: idx + 1,
      title: `Bước ${idx + 1}`,
      content
    })
  );

  const guide = {
    recipe_id: id,
    recipe_name: name,
    recipe_type: recipeType,
    image_url: '',
    video_url: `https://www.youtube.com/results?search_query=${encodeURIComponent(`cách làm ${name}`)}`,
    prep_time_minutes: 10,
    cook_time_minutes: cookMinutes,
    difficulty: 'Dễ',
    seasonings: ['Gia vị vừa ăn'],
    steps,
    tips: String(input.tips || '').trim()
  };

  const list = getCustomRecipeEntries(storage);
  list.unshift({ recipe, guide });
  saveList(list, storage);
  return { recipe, guide };
}

export function deleteCustomRecipe(recipeId, storage = getStorageAdapter()) {
  const list = getCustomRecipeEntries(storage);
  const next = list.filter(e => e.recipe.id !== recipeId);
  saveList(next, storage);
  return next.length !== list.length;
}

export function mergeWithCustomRecipes(baseRecipes = [], baseInstructions = [], storage = getStorageAdapter()) {
  const custom = getCustomRecipeEntries(storage);
  const customRecipes = custom.map(e => e.recipe);
  const customGuides = custom.map(e => e.guide);
  const customIds = new Set(customRecipes.map(r => r.id));

  return {
    recipes: [...customRecipes, ...baseRecipes.filter(r => !customIds.has(r.id))],
    instructions: [...customGuides, ...baseInstructions.filter(g => !customIds.has(g.recipe_id))]
  };
}

