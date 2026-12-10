/**
 * Service Quản lý Danh sách Đi chợ (Shopping List)
 * Tích hợp tự động trích xuất nguyên liệu thiếu từ công thức món ăn,
 * lưu trữ LocalStorage và liên kết trực tiếp với GPS / Google Maps tìm nơi mua.
 */

import { getStoreSearchUrl } from './locationService.js';
import { inferDefaultUnit, addFridgeItem } from './fridgeService.js';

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
 * Mã hóa các ký tự HTML đặc biệt để chống XSS khi dữ liệu được lưu và hiển thị ra DOM
 * @param {string} str
 * @returns {string}
 */
export function escapeHtml(str) {
  return String(str ?? '').replace(/[&<>"']/g, ch => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]
  ));
}

/**
 * Thêm một mặt hàng vào danh sách đi chợ (Tự động gộp số lượng nếu đã có món chưa mua CÙNG ĐƠN VỊ)
 * @param {Object} item - { ingredient_id, name, amount, unit, category, recipe_source }
 * @returns {Object} Mặt hàng vừa được thêm/cập nhật
 */
export function addShoppingItem(item) {
  if (!item || !item.name || !String(item.name).trim()) return null;

  const safeName = escapeHtml(String(item.name).trim());
  const rawUnit = item.unit ? String(item.unit).trim() : inferDefaultUnit(item.name, item.category || '');
  const safeUnit = escapeHtml(rawUnit);
  const safeCategory = escapeHtml(String(item.category || 'Khác').trim());
  const safeSource = item.recipe_source ? escapeHtml(String(item.recipe_source).trim()) : 'Tự thêm';

  const currentList = getShoppingList();
  const existingIndex = currentList.findIndex(it => {
    if (it.purchased) return false;
    const sameUnit = (it.unit || '').toLowerCase() === safeUnit.toLowerCase();
    if (!sameUnit) return false;
    const sameId = Boolean(it.ingredient_id && item.ingredient_id && it.ingredient_id === item.ingredient_id);
    const sameName = it.name.toLowerCase() === safeName.toLowerCase();
    return sameId || sameName;
  });

  let targetItem;

  if (existingIndex !== -1) {
    // Đã có trong danh sách, chưa mua và cùng đơn vị -> Gộp số lượng
    const rawAmount = Number(item.amount);
    const extraAmount = Number.isFinite(rawAmount) ? rawAmount : 1;
    currentList[existingIndex].amount = Math.round((Number(currentList[existingIndex].amount || 0) + extraAmount) * 100) / 100;
    if (item.recipe_source && !currentList[existingIndex].recipe_source?.includes(safeSource)) {
      currentList[existingIndex].recipe_source = `${currentList[existingIndex].recipe_source}, ${safeSource}`;
    }
    targetItem = currentList[existingIndex];
  } else {
    // Món mới
    targetItem = {
      id: `shop_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      ingredient_id: item.ingredient_id || null,
      name: safeName,
      amount: Number(item.amount) || 1,
      unit: safeUnit,
      category: safeCategory,
      purchased: false,
      recipe_source: safeSource,
      created_at: new Date().toISOString()
    };
    currentList.push(targetItem);
  }

  saveShoppingList(currentList);
  return targetItem;
}

function getAvailableFromFridge(ingredientId, fridgeMap) {
  if (!fridgeMap || !ingredientId) return 0;
  const entry = fridgeMap instanceof Map ? fridgeMap.get(ingredientId) : fridgeMap[ingredientId];
  if (typeof entry === 'number') return entry;
  return Number(entry?.amount) || 0;
}

/**
 * Tự động thêm toàn bộ các nguyên liệu còn thiếu từ một món ăn vào danh sách đi chợ
 * Hỗ trợ cả mảng ID chuỗi ['ing_001'] lẫn mảng object [{ ingredient_id, missing_amount }] từ algorithm.js.
 * Nếu truyền thêm fridgeMap, tự động trừ lượng đang có trong tủ để tránh mua dư gây lãng phí.
 * @param {Object} recipe - Đối tượng món ăn (có missing_ingredients và name)
 * @param {Array<Object>} allIngredientsCatalog - Danh mục nguyên liệu từ data.json
 * @param {Map|Object|null} [fridgeMap=null] - Danh sách nguyên liệu đang có trong tủ lạnh
 * @returns {Array<Object>} Danh sách các món vừa thêm
 */
export function addMissingIngredientsFromRecipe(recipe, allIngredientsCatalog = [], fridgeMap = null) {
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

  recipe.missing_ingredients.forEach(entry => {
    const isObj = entry && typeof entry === 'object';
    const missingId = isObj ? entry.ingredient_id : entry;
    if (!missingId) return;

    let amount;
    if (isObj && Number.isFinite(Number(entry.missing_amount))) {
      amount = Math.round(Number(entry.missing_amount) * 100) / 100;
    } else {
      const requiredAmount = Number(recipeReqMap.get(missingId) ?? 1);
      const availableAmount = getAvailableFromFridge(missingId, fridgeMap);
      amount = Math.round((requiredAmount - availableAmount) * 100) / 100;
    }

    if (!Number.isFinite(amount) || amount <= 0) return;

    const ingData = catalogMap.get(missingId);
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
 * Thay thế toàn bộ các nguyên liệu theo một nguồn kế hoạch (ví dụ: thực đơn tuần)
 * nhằm tránh nhân đôi số lượng khi người dùng tính lại kế hoạch.
 * @param {string} source - Tên nguồn (vd: 'Kế hoạch tuần')
 * @param {Array<Object>} items - Danh sách nguyên liệu mới cần lưu
 * @returns {Array<Object>} Danh sách các món vừa được tạo
 */
export function replaceWeeklyItems(source, items = []) {
  const safeSource = String(source || '').trim();
  const currentList = getShoppingList();

  const preserved = safeSource
    ? currentList.filter(it => it.purchased || it.recipe_source !== safeSource)
    : currentList;

  saveShoppingList(preserved);

  if (!Array.isArray(items) || items.length === 0) {
    return [];
  }

  return items.map(item => addShoppingItem({
    ...item,
    recipe_source: safeSource || item.recipe_source || 'Kế hoạch tuần'
  }));
}

/**
 * Đánh dấu hoặc bỏ đánh dấu đã mua cho một món.
 * Khi đánh dấu đã mua, tự động thêm nguyên liệu vào tủ lạnh (trừ khi options.addToFridge === false).
 * @param {string} itemId
 * @param {Object} [options]
 * @param {boolean} [options.addToFridge=true]
 * @param {Array<Object>} [options.catalog=[]]
 * @returns {boolean}
 */
export function togglePurchased(itemId, options = {}) {
  const currentList = getShoppingList();
  const item = currentList.find(it => it.id === itemId);
  if (item) {
    item.purchased = !item.purchased;
    saveShoppingList(currentList);

    if (item.purchased && options.addToFridge !== false) {
      addFridgeItem({
        ingredient_id: item.ingredient_id || null,
        name: item.name,
        amount: item.amount,
        unit: item.unit,
        category: item.category,
        is_leftover: false
      }, options.catalog || []);
    }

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

