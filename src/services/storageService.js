/**
 * Tầng giao tiếp LocalStorage và nạp dữ liệu nguyên liệu từ src/data/data.json
 * Hỗ trợ chạy trên cả Trình duyệt (window.localStorage) và môi trường Node.js (Memory Fallback để chạy Unit Test)
 */

export const SCHEMA_VERSION = 2;

export const STORAGE_KEYS = {
    SCHEMA_VERSION: 'smartbep_schema_version',
    FRIDGE_ITEMS: 'smartbep_fridge_items',
    ACTIVITY_LOG: 'smartbep_activity_log',
    USER_SETTINGS: 'smartbep_user_settings',
    WEEKLY_REPORTS: 'smartbep_weekly_reports',
    SHOPPING_LIST: 'smartbep_shopping_list',
    WEATHER_CACHE: 'smartbep_weather_cache'
};

// Bộ nhớ đệm dự phòng khi chạy trong môi trường Node.js (không có window.localStorage)
const memoryStorage = new Map();

export function getStorageAdapter() {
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

/**
 * Kiểm tra phiên bản cấu trúc LocalStorage và di chuyển dữ liệu cũ sang SCHEMA_VERSION hiện tại
 * @param {Object} [storage=getStorageAdapter()]
 * @returns {{ fromVersion: number, toVersion: number, migrated: boolean }}
 */
export function migrateStorageIfNeeded(storage = getStorageAdapter()) {
    const rawVer = storage.getItem(STORAGE_KEYS.SCHEMA_VERSION);
    const currentVer = rawVer ? Number(rawVer) || 0 : 0;
    if (currentVer >= SCHEMA_VERSION) {
        return { fromVersion: currentVer, toVersion: SCHEMA_VERSION, migrated: false };
    }

    // Migration v0/v1 -> v2: chuẩn hóa item_id, cờ is_leftover/warning_only trong danh sách tủ lạnh
    const rawFridge = storage.getItem(STORAGE_KEYS.FRIDGE_ITEMS);
    if (rawFridge) {
        try {
            const parsed = JSON.parse(rawFridge);
            if (Array.isArray(parsed)) {
                const upgraded = parsed.map((item, idx) => {
                    if (!item || typeof item !== 'object') return item;
                    const isLeftover = Boolean(item.is_leftover);
                    return {
                        ...item,
                        item_id: item.item_id || `item_migrated_${Date.now()}_${idx + 1}`,
                        is_leftover: isLeftover,
                        warning_only: isLeftover
                    };
                });
                storage.setItem(STORAGE_KEYS.FRIDGE_ITEMS, JSON.stringify(upgraded));
            }
        } catch {
            // Bỏ qua nếu dữ liệu cũ bị hỏng JSON
        }
    }

    try {
        storage.setItem(STORAGE_KEYS.SCHEMA_VERSION, String(SCHEMA_VERSION));
    } catch (err) {
        console.warn('Không thể lưu phiên bản schema LocalStorage:', err);
    }

    return { fromVersion: currentVer, toVersion: SCHEMA_VERSION, migrated: true };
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
    migrateStorageIfNeeded(storage);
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
