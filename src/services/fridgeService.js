/**
 * Nghiệp vụ Quản lý Kho Thực Phẩm / Tủ Lạnh:
 * Thêm / Sửa / Xóa thực phẩm vào kho (LocalStorage) dựa trên danh mục 64 nguyên liệu trong src/data/data.json.
 */

import {
    formatDate,
    toDayTimestamp,
    calculateExpiryDate,
    evaluateExpiryByDate
} from '../utils/dateUtils.js';
import {
    getFridgeItems as getStoredFridgeItems,
    saveFridgeItems
} from './storageService.js';

let itemSequence = 0;

function generateItemId() {
    itemSequence += 1;
    return `item_${Date.now()}_${itemSequence}`;
}

export function findIngredientById(ingredientId, ingredientsCatalog = []) {
    if (!ingredientId || !Array.isArray(ingredientsCatalog)) return null;
    return ingredientsCatalog.find(ing => ing.id === ingredientId) || null;
}

export function refreshItemStatus(item, referenceDate = new Date()) {
    const normalizedAdded = item.added_date ? formatDate(item.added_date) : formatDate(referenceDate);
    const normalizedExpiry = formatDate(item.expiry_date);
    const { remaining_days, status, color_label } = evaluateExpiryByDate(
        normalizedExpiry,
        referenceDate,
        false
    );

    return {
        ...item,
        added_date: normalizedAdded,
        expiry_date: normalizedExpiry,
        remaining_days,
        status,
        color_label
    };
}

export function listFridgeItems(referenceDate = new Date()) {
    const items = getStoredFridgeItems().map(item => refreshItemStatus(item, referenceDate));
    items.sort((a, b) => a.remaining_days - b.remaining_days);
    return items;
}

export function addFridgeItem(payload, ingredientsCatalog = [], referenceDate = new Date()) {
    if (!payload || typeof payload !== 'object') {
        throw new Error('Dữ liệu thực phẩm thêm vào không hợp lệ.');
    }

    const {
        ingredient_id,
        name,
        amount,
        unit,
        added_date,
        expiry_date,
        merge_if_exists = false
    } = payload;

    if (!ingredient_id || typeof ingredient_id !== 'string') {
        throw new Error('Nguyên liệu nấu ăn bắt buộc phải có mã nguyên liệu (ingredient_id).');
    }

    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
        throw new Error('Số lượng thực phẩm (amount) phải là một số lớn hơn 0.');
    }

    const catalogItem = findIngredientById(ingredient_id, ingredientsCatalog);
    if (ingredientsCatalog.length > 0 && !catalogItem) {
        throw new Error(`Nguyên liệu "${ingredient_id}" không tồn tại trong danh mục data.json.`);
    }

    const normalizedAddedDate = formatDate(added_date || referenceDate);
    const defaultSafeDays = catalogItem ? catalogItem.safe_days : 3;

    const normalizedExpiryDate = expiry_date
        ? formatDate(expiry_date)
        : calculateExpiryDate(normalizedAddedDate, defaultSafeDays);

    const { remaining_days, status, color_label } = evaluateExpiryByDate(
        normalizedExpiryDate,
        referenceDate,
        false
    );

    const currentItems = getStoredFridgeItems();

    if (merge_if_exists) {
        const existingIndex = currentItems.findIndex(item => item.ingredient_id === ingredient_id);
        if (existingIndex !== -1) {
            const existing = currentItems[existingIndex];
            const mergedAmount = Math.round((Number(existing.amount) + numericAmount) * 100) / 100;
            const earlierExpiry = toDayTimestamp(existing.expiry_date) <= toDayTimestamp(normalizedExpiryDate)
                ? formatDate(existing.expiry_date)
                : normalizedExpiryDate;

            const updatedItem = refreshItemStatus(
                {
                    ...existing,
                    amount: mergedAmount,
                    expiry_date: earlierExpiry
                },
                referenceDate
            );

            currentItems[existingIndex] = updatedItem;
            saveFridgeItems(currentItems);
            return updatedItem;
        }
    }

    const newItem = {
        item_id: generateItemId(),
        ingredient_id,
        name: name ? String(name).trim() : (catalogItem ? catalogItem.name : ingredient_id),
        category: catalogItem ? catalogItem.category : (payload.category || 'Khác'),
        amount: Math.round(numericAmount * 100) / 100,
        unit: unit ? String(unit).trim() : (catalogItem ? catalogItem.default_unit : 'g'),
        added_date: normalizedAddedDate,
        expiry_date: normalizedExpiryDate,
        remaining_days,
        status,
        color_label
    };

    currentItems.push(newItem);
    saveFridgeItems(currentItems);
    return newItem;
}

export function updateFridgeItem(itemId, updates = {}, ingredientsCatalog = [], referenceDate = new Date()) {
    if (!itemId) {
        throw new Error('Cần cung cấp item_id để cập nhật thực phẩm.');
    }

    const currentItems = getStoredFridgeItems();
    const index = currentItems.findIndex(item => item.item_id === itemId);

    if (index === -1) {
        throw new Error(`Không tìm thấy thực phẩm với mã "${itemId}" trong kho.`);
    }

    const existingItem = currentItems[index];
    const nextItem = { ...existingItem };

    if (updates.ingredient_id !== undefined && updates.ingredient_id !== existingItem.ingredient_id) {
        const catalogItem = findIngredientById(updates.ingredient_id, ingredientsCatalog);
        if (ingredientsCatalog.length > 0 && !catalogItem) {
            throw new Error(`Nguyên liệu "${updates.ingredient_id}" không tồn tại trong danh mục data.json.`);
        }
        nextItem.ingredient_id = updates.ingredient_id;
        if (catalogItem) {
            nextItem.name = catalogItem.name;
            nextItem.category = catalogItem.category;
            nextItem.unit = catalogItem.default_unit;
        }
    }

    if (updates.name !== undefined) {
        nextItem.name = String(updates.name).trim();
    }

    if (updates.unit !== undefined) {
        nextItem.unit = String(updates.unit).trim();
    }

    if (updates.amount !== undefined) {
        const numericAmount = Number(updates.amount);
        if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
            throw new Error('Số lượng cập nhật (amount) phải lớn hơn 0. Nếu hết thực phẩm, hãy dùng hàm xóa.');
        }
        nextItem.amount = Math.round(numericAmount * 100) / 100;
    }

    if (updates.added_date !== undefined) {
        nextItem.added_date = formatDate(updates.added_date);
    }

    if (updates.expiry_date !== undefined) {
        nextItem.expiry_date = formatDate(updates.expiry_date);
    }

    const refreshedItem = refreshItemStatus(nextItem, referenceDate);
    currentItems[index] = refreshedItem;
    saveFridgeItems(currentItems);

    return refreshedItem;
}

export function deleteFridgeItem(itemId) {
    if (!itemId) return false;
    const currentItems = getStoredFridgeItems();
    const filteredItems = currentItems.filter(item => item.item_id !== itemId);

    if (filteredItems.length === currentItems.length) {
        return false;
    }

    saveFridgeItems(filteredItems);
    return true;
}

export function clearFridge() {
    return saveFridgeItems([]);
}
