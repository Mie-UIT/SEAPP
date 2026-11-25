/**
 * timeUtils.js [dùng chung]
 *
 * Xác định "khung giờ" trong ngày (sáng/trưa/tối) từ một thời điểm cụ thể.
 * Dùng chung cho mealPlanService.js (meal_type của công thức) và habitScoring.js
 * (tần suất nấu theo khung giờ), để cả hai nơi hiểu "buổi tối" theo đúng một nghĩa.
 *
 * Hàm thuần, không phụ thuộc múi giờ ngoài múi giờ của máy đang chạy (Date cục bộ).
 */
/*
 * Ranh giới giờ của từng khung, theo giờ địa phương, bao phủ đủ 24 giờ (không có khung "khác").
 * Chỉnh ở đây để đổi ranh giới cho cả mealPlanService lẫn habitScoring cùng lúc.
 */
export const SLOT_HOUR_RANGES = [
    { slot: 'sang', from: 0, to: 9 },   // 00:00 - 09:59
    { slot: 'trua', from: 10, to: 14 }, // 10:00 - 14:59
    { slot: 'toi', from: 15, to: 23 }   // 15:00 - 23:59
];

export const SLOTS = SLOT_HOUR_RANGES.map(range => range.slot);

function toDate(value, name) {
    if (value instanceof Date) {
        if (Number.isNaN(value.getTime())) throw new TypeError(`${name} là Date không hợp lệ`);
        return value;
    }
    if (typeof value === 'number' || typeof value === 'string') {
        const parsed = new Date(value);
        if (Number.isNaN(parsed.getTime())) throw new TypeError(`${name} không parse được thành ngày giờ hợp lệ: ${String(value)}`);
        return parsed;
    }
    throw new TypeError(`${name} phải là Date, chuỗi ISO hoặc số mili-giây (nhận được: ${String(value)})`);
}

/**
 * Khung giờ ('sang' | 'trua' | 'toi') của một thời điểm, theo giờ địa phương.
 *
 * @param {Date|string|number} date - Thời điểm cần xác định khung giờ
 * @returns {'sang'|'trua'|'toi'}
 * @throws {TypeError} date không hợp lệ
 */
export function getMealSlot(date) {
    const parsed = toDate(date, 'date');
    const hour = parsed.getHours();
    return SLOT_HOUR_RANGES.find(range => hour >= range.from && hour <= range.to).slot;
}
