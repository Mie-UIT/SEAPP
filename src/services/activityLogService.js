/**
 * activityLogService.js [F3, F5]
 * Ghi và đọc nhật ký sự kiện người dùng (add, use, discard, cook).
 * Tự động lưu trữ dữ liệu trong cửa sổ 12 tuần (84 ngày) gần nhất.
 */

import { STORAGE_KEYS, getStorageAdapter } from './storageService.js';

export const RETENTION_WEEKS = 12;
const RETENTION_MS = RETENTION_WEEKS * 7 * 24 * 60 * 60 * 1000;
export const VALID_EVENT_TYPES = ['add', 'use', 'discard', 'cook'];

function toIsoTimestamp(ts = new Date()) {
    const d = ts instanceof Date ? ts : new Date(ts);
    if (Number.isNaN(d.getTime())) return new Date().toISOString();
    return d.toISOString();
}

function pruneOldLogs(logs, now = new Date()) {
    const nowMs = (now instanceof Date ? now : new Date(now)).getTime();
    const cutoff = nowMs - RETENTION_MS;
    return logs.filter(ev => {
        const evMs = new Date(ev.timestamp).getTime();
        return Number.isFinite(evMs) && evMs >= cutoff;
    });
}

function saveLogs(logs) {
    const storage = getStorageAdapter();
    try {
        storage.setItem(STORAGE_KEYS.ACTIVITY_LOG, JSON.stringify(logs));
    } catch (err) {
        console.warn('Không thể lưu nhật ký hoạt động vào localStorage:', err);
    }
    return logs;
}

/**
 * Đọc toàn bộ nhật ký sự kiện (tối đa 12 tuần gần nhất)
 * @param {Object} [filter={}] - { type?: string, since?: Date|string|number, until?: Date|string|number, now?: Date|string|number }
 * @returns {Array<Object>}
 */
export function getActivityLogs(filter = {}) {
    const storage = getStorageAdapter();
    const raw = storage.getItem(STORAGE_KEYS.ACTIVITY_LOG);
    if (!raw) return [];

    let parsed;
    try {
        parsed = JSON.parse(raw);
    } catch {
        return [];
    }
    if (!Array.isArray(parsed)) return [];

    const nowRef = filter.now ? new Date(filter.now) : new Date();
    let result = pruneOldLogs(parsed, nowRef);

    if (filter.type) {
        result = result.filter(ev => ev.type === filter.type);
    }
    if (filter.since !== undefined) {
        const sinceMs = new Date(filter.since).getTime();
        if (Number.isFinite(sinceMs)) {
            result = result.filter(ev => new Date(ev.timestamp).getTime() >= sinceMs);
        }
    }
    if (filter.until !== undefined) {
        const untilMs = new Date(filter.until).getTime();
        if (Number.isFinite(untilMs)) {
            result = result.filter(ev => new Date(ev.timestamp).getTime() <= untilMs);
        }
    }

    return result;
}

/**
 * Ghi thêm một sự kiện vào nhật ký và tự động dọn sự kiện cũ quá 12 tuần
 * @param {Object} event
 * @returns {Object} Sự kiện đã chuẩn hóa và lưu
 */
export function appendActivityEvent(event) {
    if (!event || !VALID_EVENT_TYPES.includes(event.type)) {
        throw new Error(`Loại sự kiện không hợp lệ: ${event?.type}`);
    }

    const timestamp = toIsoTimestamp(event.timestamp);
    const normalized = {
        ...event,
        id: event.id || `ev_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        timestamp
    };

    const existing = getActivityLogs({ now: timestamp });
    existing.push(normalized);
    saveLogs(existing);
    return normalized;
}

export function logAddEvent({ lot_id, ingredient_id, amount, unit = 'g', expiry_date, timestamp } = {}) {
    return appendActivityEvent({
        type: 'add',
        lot_id,
        ingredient_id,
        amount: Number(amount) || 0,
        unit,
        expiry_date,
        timestamp
    });
}

export function logUseEvent({ lot_id, ingredient_id, amount, unit = 'g', timestamp } = {}) {
    return appendActivityEvent({
        type: 'use',
        lot_id,
        ingredient_id,
        amount: Number(amount) || 0,
        unit,
        timestamp
    });
}

export function logDiscardEvent({ lot_id, ingredient_id, amount, unit = 'g', timestamp } = {}) {
    return appendActivityEvent({
        type: 'discard',
        lot_id,
        ingredient_id,
        amount: Number(amount) || 0,
        unit,
        timestamp
    });
}

export function logCookEvent({
    recipe_id,
    weatherCategory = null,
    weather_category = null,
    from_suggestion = false,
    urgent_ingredient_ids = [],
    timestamp
} = {}) {
    const resolvedWeather = weather_category ?? weatherCategory ?? null;
    return appendActivityEvent({
        type: 'cook',
        recipe_id,
        weatherCategory: resolvedWeather,
        weather_category: resolvedWeather,
        from_suggestion: Boolean(from_suggestion),
        urgent_ingredient_ids: Array.isArray(urgent_ingredient_ids) ? [...urgent_ingredient_ids] : [],
        timestamp
    });
}

export function clearActivityLogs() {
    return saveLogs([]);
}
