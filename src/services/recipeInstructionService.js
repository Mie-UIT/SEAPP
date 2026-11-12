/**
 * Service Quản lý Hướng dẫn Nấu ăn & Đa phương tiện (Hình ảnh & Video)
 * Cung cấp dữ liệu các bước nấu ăn, gia vị, thời gian, mẹo vặt, link ảnh, video YouTube và bộ lọc (Chay, Ăn kiêng, Nấu nhanh) cho 53 món ăn.
 * Hoạt động 100% Client-side, không cần backend hay Firebase.
 */

import cookingData from '../data/cooking_instructions.json' with { type: 'json' };

/**
 * Lấy toàn bộ danh sách 53 hướng dẫn nấu ăn
 * @returns {Array<Object>}
 */
export function getAllCookingInstructions() {
  return Array.isArray(cookingData) ? cookingData : [];
}

/**
 * Lấy hướng dẫn nấu ăn chi tiết theo recipe_id
 * @param {string} recipeId - Ví dụ: 'rec_001'
 * @returns {Object|null}
 */
export function getCookingInstructionById(recipeId) {
  if (!recipeId) return null;
  const list = getAllCookingInstructions();
  return list.find(item => item.recipe_id === recipeId) || null;
}

/**
 * Tìm kiếm công thức theo từ khóa (tên món, độ khó, loại món)
 * @param {string} keyword
 * @param {Array<Object>|null} recipesList
 * @returns {Array<Object>}
 */
export function searchCookingInstructions(keyword = '', recipesList = null) {
  const source = Array.isArray(recipesList) ? recipesList : getAllCookingInstructions();
  const safeKeyword = (keyword || '').trim().toLowerCase();
  if (!safeKeyword) return source;

  return source.filter(item => {
    const nameMatch = item.recipe_name?.toLowerCase().includes(safeKeyword) || item.name?.toLowerCase().includes(safeKeyword);
    const typeMatch = item.recipe_type?.toLowerCase().includes(safeKeyword);
    const diffMatch = item.difficulty?.toLowerCase().includes(safeKeyword);
    return Boolean(nameMatch || typeMatch || diffMatch);
  });
}

/**
 * Lọc danh sách món ăn Chay (thuần chay hoặc chay có trứng/sữa)
 * @param {Array<Object>|null} recipesList - Danh sách món đầu vào (mặc định lấy toàn bộ)
 * @returns {Array<Object>}
 */
export function filterVegetarianRecipes(recipesList = null) {
  const source = Array.isArray(recipesList) ? recipesList : getAllCookingInstructions();
  return source.filter(item => Boolean(item.is_vegetarian));
}

/**
 * Lọc danh sách món ăn Thanh đạm / Ăn kiêng / Hỗ trợ giảm cân
 * @param {Array<Object>|null} recipesList
 * @returns {Array<Object>}
 */
export function filterDietFriendlyRecipes(recipesList = null) {
  const source = Array.isArray(recipesList) ? recipesList : getAllCookingInstructions();
  return source.filter(item => Boolean(item.is_diet_friendly));
}

/**
 * Lọc danh sách món Nấu nhanh trong thời gian quy định
 * @param {Array<Object>|null} recipesList
 * @param {number} maxMinutes - Thời gian tối đa (mặc định <= 15 phút)
 * @returns {Array<Object>}
 */
export function filterQuickCookRecipes(recipesList = null, maxMinutes = 15) {
  const source = Array.isArray(recipesList) ? recipesList : getAllCookingInstructions();
  return source.filter(item => {
    if (typeof item.cook_time_minutes === 'number') {
      return item.cook_time_minutes <= maxMinutes;
    }
    return Boolean(item.is_quick_cook);
  });
}

/**
 * Bộ lọc đa tiêu chí linh hoạt kết hợp Chay, Ăn kiêng và Nấu nhanh
 * @param {Array<Object>|null} recipesList
 * @param {Object} criteria - { isVegetarian?: boolean, isDietFriendly?: boolean, isQuickCook?: boolean, maxMinutes?: number, keyword?: string }
 * @returns {Array<Object>}
 */
export function filterRecipesByCriteria(recipesList = null, criteria = {}) {
  let result = Array.isArray(recipesList) ? recipesList : getAllCookingInstructions();

  if (criteria.keyword) {
    result = searchCookingInstructions(criteria.keyword, result);
  }

  if (criteria.isVegetarian) {
    result = result.filter(item => Boolean(item.is_vegetarian));
  }

  if (criteria.isDietFriendly) {
    result = result.filter(item => Boolean(item.is_diet_friendly));
  }

  if (criteria.isQuickCook) {
    const max = typeof criteria.maxMinutes === 'number' ? criteria.maxMinutes : 15;
    result = result.filter(item => {
      if (typeof item.cook_time_minutes === 'number') {
        return item.cook_time_minutes <= max;
      }
      return Boolean(item.is_quick_cook);
    });
  }

  return result;
}

/**
 * Tạo URL tìm kiếm video hướng dẫn YouTube theo tên món
 * @param {string} dishName - Tên món ăn
 * @returns {string} URL tìm kiếm video trên YouTube
 */
export function buildYouTubeSearchUrl(dishName) {
  const query = `cách nấu ${dishName || ''}`.trim();
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;
}

/**
 * Mở video hướng dẫn nấu ăn trên YouTube (trình duyệt hoặc app YouTube)
 * @param {string} videoUrl
 * @returns {string} URL đã kích hoạt
 */
export function openCookingVideo(videoUrl) {
  if (videoUrl && typeof window !== 'undefined' && typeof window.open === 'function') {
    window.open(videoUrl, '_blank', 'noopener,noreferrer');
  }
  return videoUrl;
}
