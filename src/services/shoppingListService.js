/**
 * Service Quản lý Danh sách Đi chợ (Shopping List)
 * Tích hợp tự động trích xuất nguyên liệu thiếu từ công thức món ăn,
 * lưu trữ LocalStorage và liên kết trực tiếp với GPS / Google Maps tìm nơi mua.
 */

import { getStoreSearchUrl } from './locationService.js';

export const SHOPPING_STORAGE_KEY = 'smartbep_shopping_list';

// Bộ nhớ đệm tạm thời cho môi trường kiểm thử không có LocalStorage (Node.js)
let inMemoryShoppingStorage = [];

function isLocalStorageAvailable() {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
}

/**
 * Lấy toàn bộ danh sách đi chợ hiện tại
 * @returns {Array<Object>}
 */
export function getShoppingList() {
  if (isLocalStorageAvailable()) {
    try {
      const data = window.localStorage.getItem(SHOPPING_STORAGE_KEY);
      return data ? JSON.parse(data) : [];
    } catch {
      return [];
    }
  }
  return [...inMemoryShoppingStorage];
}

/**
 * Lưu danh sách đi chợ vào bộ nhớ
 * @param {Array<Object>} items
 */
export function saveShoppingList(items = []) {
  const safeItems = Array.isArray(items) ? items : [];
  if (isLocalStorageAvailable()) {
    try {
      window.localStorage.setItem(SHOPPING_STORAGE_KEY, JSON.stringify(safeItems));
    } catch (e) {
      console.warn('Lỗi ghi LocalStorage danh sách đi chợ:', e);
    }
  } else {
    inMemoryShoppingStorage = [...safeItems];
  }
}

/**
 * Thêm một mặt hàng vào danh sách đi chợ (Tự động gộp số lượng nếu đã có món chưa mua)
 * @param {Object} item - { ingredient_id, name, amount, unit, category, recipe_source }
 * @returns {Object} Mặt hàng vừa được thêm/cập nhật
 */
export function addShoppingItem(item) {
  if (!item || !item.name) return null;

  const currentList = getShoppingList();
  const existingIndex = currentList.findIndex(
    it => (it.ingredient_id && it.ingredient_id === item.ingredient_id && !it.purchased) ||
          (it.name.toLowerCase() === item.name.toLowerCase() && !it.purchased)
  );

  let targetItem;

  if (existingIndex !== -1) {
    // Đã có trong danh sách và chưa mua -> Gộp số lượng
    currentList[existingIndex].amount = Number(currentList[existingIndex].amount || 0) + Number(item.amount || 1);
    if (item.recipe_source && !currentList[existingIndex].recipe_source?.includes(item.recipe_source)) {
      currentList[existingIndex].recipe_source = `${currentList[existingIndex].recipe_source}, ${item.recipe_source}`;
    }
    targetItem = currentList[existingIndex];
  } else {
    // Món mới
    targetItem = {
      id: `shop_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      ingredient_id: item.ingredient_id || null,
      name: item.name.trim(),
      amount: Number(item.amount) || 1,
      unit: item.unit || 'g',
      category: item.category || 'Khác',
      purchased: false,
      recipe_source: item.recipe_source || 'Tự thêm',
      created_at: new Date().toISOString()
    };
    currentList.push(targetItem);
  }

  saveShoppingList(currentList);
  return targetItem;
}

/**
 * Tự động thêm toàn bộ các nguyên liệu còn thiếu từ một món ăn vào danh sách đi chợ
 * @param {Object} recipe - Đối tượng món ăn (có missing_ingredients và name)
 * @param {Array<Object>} allIngredientsCatalog - Danh mục 63 nguyên liệu từ data.json
 * @returns {Array<Object>} Danh sách các món vừa thêm
 */
export function addMissingIngredientsFromRecipe(recipe, allIngredientsCatalog = []) {
  if (!recipe || !Array.isArray(recipe.missing_ingredients) || recipe.missing_ingredients.length === 0) {
    return [];
  }

  const catalogMap = new Map();
  if (Array.isArray(allIngredientsCatalog)) {
    allIngredientsCatalog.forEach(ing => {
      if (ing && ing.id) catalogMap.set(ing.id, ing);
    });
  }

  const recipeReqMap = new Map();
  if (Array.isArray(recipe.ingredients_required)) {
    recipe.ingredients_required.forEach(req => {
      if (req && req.ingredient_id) recipeReqMap.set(req.ingredient_id, req.amount);
    });
  }

  const addedItems = [];

  recipe.missing_ingredients.forEach(missingId => {
    const ingData = catalogMap.get(missingId);
    const amount = recipeReqMap.get(missingId) || 1;

    const added = addShoppingItem({
      ingredient_id: missingId,
      name: ingData ? ingData.name : missingId,
      amount: amount,
      unit: ingData ? (ingData.default_unit || ingData.unit || 'g') : 'đơn vị',
      category: ingData ? (ingData.category || 'Khác') : 'Khác',
      recipe_source: recipe.name || recipe.recipe_name || 'Gợi ý món ăn'
    });

    if (added) addedItems.push(added);
  });

  return addedItems;
}

/**
 * Đánh dấu hoặc bỏ đánh dấu đã mua cho một món
 * @param {string} itemId
 * @returns {boolean}
 */
export function togglePurchased(itemId) {
  const currentList = getShoppingList();
  const item = currentList.find(it => it.id === itemId);
  if (item) {
    item.purchased = !item.purchased;
    saveShoppingList(currentList);
    return item.purchased;
  }
  return false;
}

/**
 * Xóa một món khỏi danh sách đi chợ
 * @param {string} itemId
 * @returns {boolean}
 */
export function removeShoppingItem(itemId) {
  const currentList = getShoppingList();
  const filtered = currentList.filter(it => it.id !== itemId);
  if (filtered.length !== currentList.length) {
    saveShoppingList(filtered);
    return true;
  }
  return false;
}

/**
 * Xóa tất cả các món đã tick chọn mua xong
 * @returns {number} Số món đã dọn dẹp
 */
export function clearPurchasedItems() {
  const currentList = getShoppingList();
  const remaining = currentList.filter(it => !it.purchased);
  const removedCount = currentList.length - remaining.length;
  saveShoppingList(remaining);
  return removedCount;
}

/**
 * Xóa trắng toàn bộ danh sách đi chợ
 */
export function clearAllShoppingItems() {
  saveShoppingList([]);
}

/**
 * Tạo tóm tắt văn bản danh sách các món chưa mua để tiện chia sẻ / đọc
 * @returns {string} Ví dụ: "Cần mua 2 món: Trứng gà (2 quả), Cà chua (150 g)"
 */
export function getShoppingSummaryText() {
  const pending = getShoppingList().filter(it => !it.purchased);
  if (pending.length === 0) {
    return 'Giỏ đi chợ trống. Bạn đã có đủ nguyên liệu!';
  }

  const itemsText = pending.map(it => `${it.name} (${it.amount} ${it.unit})`).join(', ');
  return `Cần mua ${pending.length} nguyên liệu: ${itemsText}`;
}

/**
 * Lấy URL Google Maps để dẫn đường đi mua hàng (kết hợp với GPS locationService)
 * @param {string} storeType - 'BACH_HOA_XANH' | 'MARKET' | 'SUPERMARKET' | 'WINMART'
 * @param {{latitude: number, longitude: number}|null} coords
 * @returns {string} URL Google Maps Universal Link
 */
export function getStoreUrlForShopping(storeType = 'BACH_HOA_XANH', coords = null) {
  return getStoreSearchUrl(storeType, coords);
}

