/**
 * userSettingsService.js [F1, F2, F3, F4]
 * Quản lý cài đặt chung của người dùng:
 * - profile: hồ sơ thể trạng (khớp schema nutritionService.js)
 * - default_servings: số người ăn mặc định
 * - reminders: cấu hình nhắc hết hạn (enabled, days_before, hour)
 */

import { STORAGE_KEYS, getStorageAdapter } from './storageService.js';

export const DEFAULT_USER_SETTINGS = {
    profile: {
        sex: 'female',
        age: 25,
        height_cm: 160,
        weight_kg: 55,
        activity: 'moderate',
        goal: 'maintain'
    },
    default_servings: 2,
    reminders: {
        enabled: true,
        days_before: 2,
        hour: 8
    }
};

function cloneDefaults() {
    return {
        profile: { ...DEFAULT_USER_SETTINGS.profile },
        default_servings: DEFAULT_USER_SETTINGS.default_servings,
        reminders: { ...DEFAULT_USER_SETTINGS.reminders }
    };
}

function clampNumber(val, min, max, fallback) {
    const num = Number(val);
    if (!Number.isFinite(num)) return fallback;
    return Math.min(max, Math.max(min, num));
}

function normalizeSettings(raw = {}) {
    const defaults = cloneDefaults();
    const rawProfile = raw.profile && typeof raw.profile === 'object' ? raw.profile : {};
    const rawReminders = raw.reminders && typeof raw.reminders === 'object' ? raw.reminders : {};

    return {
        profile: {
            sex: rawProfile.sex === 'male' ? 'male' : (rawProfile.sex === 'female' ? 'female' : defaults.profile.sex),
            age: Math.round(clampNumber(rawProfile.age, 10, 100, defaults.profile.age)),
            height_cm: Math.round(clampNumber(rawProfile.height_cm, 100, 250, defaults.profile.height_cm)),
            weight_kg: Math.round(clampNumber(rawProfile.weight_kg, 25, 300, defaults.profile.weight_kg) * 10) / 10,
            activity: ['sedentary', 'light', 'moderate', 'active', 'very_active'].includes(rawProfile.activity)
                ? rawProfile.activity
                : defaults.profile.activity,
            goal: ['lose', 'maintain', 'gain'].includes(rawProfile.goal)
                ? rawProfile.goal
                : defaults.profile.goal
        },
        default_servings: Math.round(clampNumber(raw.default_servings, 1, 20, defaults.default_servings)),
        reminders: {
            enabled: rawReminders.enabled !== undefined ? Boolean(rawReminders.enabled) : defaults.reminders.enabled,
            days_before: Math.round(clampNumber(rawReminders.days_before, 0, 14, defaults.reminders.days_before)),
            hour: Math.round(clampNumber(rawReminders.hour, 0, 23, defaults.reminders.hour))
        }
    };
}

/**
 * Đọc toàn bộ cài đặt người dùng hiện tại
 * @returns {Object}
 */
export function getUserSettings() {
    const storage = getStorageAdapter();
    const raw = storage.getItem(STORAGE_KEYS.USER_SETTINGS);
    if (!raw) return cloneDefaults();

    try {
        return normalizeSettings(JSON.parse(raw));
    } catch {
        return cloneDefaults();
    }
}

/**
 * Cập nhật một phần hoặc toàn bộ cài đặt người dùng
 * @param {Object} updates
 * @returns {Object} Cài đặt sau khi hợp nhất & chuẩn hóa
 */
export function updateUserSettings(updates = {}) {
    const current = getUserSettings();
    const merged = normalizeSettings({
        ...current,
        ...updates,
        profile: {
            ...current.profile,
            ...(updates.profile && typeof updates.profile === 'object' ? updates.profile : {})
        },
        reminders: {
            ...current.reminders,
            ...(updates.reminders && typeof updates.reminders === 'object' ? updates.reminders : {})
        }
    });

    const storage = getStorageAdapter();
    try {
        storage.setItem(STORAGE_KEYS.USER_SETTINGS, JSON.stringify(merged));
    } catch (err) {
        console.warn('Không thể lưu cài đặt người dùng:', err);
    }
    return merged;
}

export function resetUserSettings() {
    const defaults = cloneDefaults();
    const storage = getStorageAdapter();
    try {
        storage.setItem(STORAGE_KEYS.USER_SETTINGS, JSON.stringify(defaults));
    } catch {
        // ignore
    }
    return defaults;
}
