/**
 * Tầng giao tiếp LocalStorage và nạp dữ liệu nguyên liệu từ src/data/data.json
 * Hỗ trợ chạy trên cả Trình duyệt (window.localStorage) và môi trường Node.js (Memory Fallback để chạy Unit Test)
 */

export const STORAGE_KEYS = {
    FRIDGE_ITEMS: 'smartbep_fridge_items'
};

// Bộ nhớ đệm dự phòng khi chạy trong môi trường Node.js (không có window.localStorage)
const memoryStorage = new Map();

function getStorageAdapter() {
    try {
        if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
            return globalThis.localStorage;
        }
    } catch (err) {
        console.warn('Không thể truy cập localStorage (có thể do chế độ ẩn danh), chuyển sang memoryStorage:', err);
    }
    return {
        getItem(key) {
            return memoryStorage.has(key) ? memoryStorage.get(key) : null;
        },
        setItem(key, value) {
            memoryStorage.set(key, String(value));
        },
        removeItem(key) {
            memoryStorage.delete(key);
        },
        clear() {
            memoryStorage.clear();
        }
    };
}

let cachedStaticData = null;

/**
 * Đọc dữ liệu tĩnh từ src/data/data.json
 * Tự động tương thích với cả Browser, Service Worker (fetch) và Node.js (fs/promises)
 * @param {boolean} [forceReload=false]
 * @returns {Promise<{ ingredients: Array, recipes: Array }>}
 */
export async function loadStaticData(forceReload = false) {
    if (cachedStaticData && !forceReload) {
        return cachedStaticData;
    }

    // Môi trường trình duyệt hoặc Service Worker (dùng window hoặc self)
    if ((typeof window !== 'undefined' || typeof self !== 'undefined') && typeof globalThis.fetch === 'function') {
        const response = await fetch('./src/data/data.json');
        if (!response.ok) {
            throw new Error(`Không thể tải data.json: ${response.status}`);
        }
        cachedStaticData = await response.json();
        return cachedStaticData;
    }

    // Môi trường Node.js (dùng cho Unit Test và EDA)
    const { readFile } = await import('node:fs/promises');
    const { fileURLToPath } = await import('node:url');
    const { dirname, resolve } = await import('node:path');

    const currentDir = dirname(fileURLToPath(import.meta.url));
    const dataPath = resolve(currentDir, '../data/data.json');
    const raw = await readFile(dataPath, 'utf-8');
    cachedStaticData = JSON.parse(raw);
    return cachedStaticData;
}

/**
 * Lấy danh sách thực phẩm đang lưu trong kho (LocalStorage)
 * @returns {Array}
 */
export function getFridgeItems() {
    const storage = getStorageAdapter();
    const raw = storage.getItem(STORAGE_KEYS.FRIDGE_ITEMS);
    if (!raw) return [];
    try {
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
}

/**
 * Lưu danh sách thực phẩm vào kho (LocalStorage)
 * @param {Array} items
 * @returns {Array}
 */
export function saveFridgeItems(items) {
    if (!Array.isArray(items)) {
        throw new Error('Danh sách thực phẩm lưu vào kho phải là một mảng (Array).');
    }
    const storage = getStorageAdapter();
    try {
        storage.setItem(STORAGE_KEYS.FRIDGE_ITEMS, JSON.stringify(items));
    } catch (err) {
        console.warn('Bộ nhớ đầy hoặc không thể ghi dữ liệu tủ lạnh vào localStorage:', err);
    }
    return items;
}
