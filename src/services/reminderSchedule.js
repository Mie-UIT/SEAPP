/**
 * reminderSchedule.js [F1 - Thông báo hết hạn]
 *
 * Từ danh sách nguyên liệu trong tủ và cài đặt của người dùng, tính ra các thời điểm cần
 * nhắc nguyên liệu sắp hết hạn. Hàm thuần: không đọc/ghi storage, không tự gửi thông báo.
 *
 * Dùng chung cho cả hai hướng thông báo:
 *  - Khi máy mở: PWA gọi hàm này lúc mở app, lọc các mục có `fire_at <= now` để hiện ngay.
 *  - Khi máy đóng: Backend lưu kết quả này và gửi Web Push đúng lúc `fire_at`.
 * Vì cả hai hướng dùng chung một `tag`, PWA nên bỏ qua thông báo cục bộ nào trùng `tag`
 * với thông báo push đã nhận trong ngày, để tránh hiện hai lần.
 */

export const MIN_DAYS_BEFORE = 0;
export const MAX_DAYS_BEFORE = 14; // Cha "báo trước N ngày"

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function pad2(value) {
    return String(value).padStart(2, '0');
}

// Ngày theo giờ địa phương, dạng YYYY-MM-DD (dùng làm một phần của tag để ổn định qua các lần gọi)
function isoDate(date) {
    return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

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

function assertSettings(settings) {
    if (!settings || typeof settings !== 'object') {
        throw new TypeError('settings phải là một object');
    }
    if (typeof settings.enabled !== 'boolean') {
        throw new TypeError('settings.enabled phải là true hoặc false');
    }
    if (
        !Number.isInteger(settings.days_before) ||
        settings.days_before < MIN_DAYS_BEFORE ||
        settings.days_before > MAX_DAYS_BEFORE
    ) {
        throw new RangeError(
            `settings.days_before phải là số nguyên từ ${MIN_DAYS_BEFORE} đến ${MAX_DAYS_BEFORE} (nhận được: ${String(settings.days_before)})`
        );
    }
    if (!Number.isInteger(settings.hour) || settings.hour < 0 || settings.hour > 23) {
        throw new RangeError(`settings.hour phải là số nguyên từ 0 đến 23 (nhận được: ${String(settings.hour)})`);
    }
}

function assertFridgeItem(item, index) {
    if (!item || typeof item !== 'object') {
        throw new TypeError(`fridgeItems[${index}] phải là một object`);
    }
    if (typeof item.ingredient_id !== 'string' || item.ingredient_id === '') {
        throw new TypeError(`fridgeItems[${index}].ingredient_id phải là chuỗi không rỗng`);
    }
    if (typeof item.name !== 'string' || item.name === '') {
        throw new TypeError(`fridgeItems[${index}].name phải là chuỗi không rỗng`);
    }
}

/**
 * Nội dung thông báo cho một nhóm nguyên liệu cùng ngày nhắc.
 * Core chỉ tạo câu chữ tối thiểu; cách trình bày đẹp hơn (emoji, màu…) do Frontend quyết định.
 */
function buildText(items, isOverdue) {
    const names = items.map(item => item.name);

    if (names.length === 1) {
        const [item] = items;
        const title = `${item.name} sắp hết hạn`;
        const body = isOverdue || item.remaining_days <= 0
            ? 'Đã đến hạn, hãy dùng ngay hôm nay.'
            : `Còn ${item.remaining_days} ngày nữa là hết hạn.`;
        return { title, body };
    }

    const title = `${names.length} nguyên liệu sắp hết hạn`;
    const body = `${names.join(', ')} — hãy dùng trước khi hết hạn.`;
    return { title, body };
}

/**
 * Tính lịch nhắc nguyên liệu sắp hết hạn.
 *
 * @param {Array<{ingredient_id: string, name: string, remaining_days: number}>} fridgeItems
 *   Danh sách nguyên liệu đang có trong tủ. `remaining_days` không phải số hữu hạn (ví dụ
 *   không theo dõi hạn dùng) thì mục đó được bỏ qua, không báo lỗi. Mục đã quá hạn
 *   (`remaining_days < 0`) cũng được bỏ qua — nhắc hàng đã hết hạn là việc của báo cáo
 *   lãng phí (weeklyReportService), không phải của lịch nhắc này.
 * @param {Object} settings
 * @param {boolean} settings.enabled - false thì trả về mảng rỗng, không tính gì thêm
 * @param {number} settings.days_before - Số ngày muốn được báo trước (0 đến {@link MAX_DAYS_BEFORE})
 * @param {number} settings.hour - Giờ trong ngày muốn nhận thông báo (0 đến 23)
 * @param {Date|string|number} [now=new Date()] - Thời điểm hiện tại, để test dễ tái lập
 * @returns {Array<{fire_at: Date, tag: string, title: string, body: string}>}
 *   Sắp theo `fire_at` tăng dần. `fire_at` không bao giờ ở quá khứ so với `now`: nếu thời điểm
 *   tính được đã qua (ví dụ do app lâu không mở), `fire_at` được kẹp về đúng `now` — nghĩa là
 *   "nhắc ngay". `tag` dùng để PWA và server thông báo không hiện trùng nhau trong cùng một ngày.
 * @throws {TypeError|RangeError} settings hoặc một mục trong fridgeItems không hợp lệ
 */
export function buildReminderSchedule(fridgeItems, settings, now = new Date()) {
    if (!Array.isArray(fridgeItems)) {
        throw new TypeError('fridgeItems phải là một mảng');
    }
    assertSettings(settings);
    const nowDate = toDate(now, 'now');

    if (!settings.enabled) return [];

    const { days_before: daysBefore, hour } = settings;
    const todayAtHour = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate(), hour, 0, 0, 0);

    // Nhóm các nguyên liệu theo "số ngày kể từ hôm nay" sẽ nhắc (đã kẹp về >= 0)
    const groups = new Map(); // dayOffset -> Map(ingredient_id -> item)  (loại trùng ingredient_id trong cùng nhóm)
    const overdueOffsets = new Set();

    fridgeItems.forEach((item, index) => {
        assertFridgeItem(item, index);
        const remainingDays = item.remaining_days;
        if (typeof remainingDays !== 'number' || !Number.isFinite(remainingDays) || remainingDays < 0) {
            return; // không theo dõi hạn dùng, hoặc đã hết hạn: không thuộc phạm vi hàm này
        }

        const rawOffset = remainingDays - daysBefore;
        const dayOffset = Math.max(0, rawOffset);
        if (rawOffset < 0) overdueOffsets.add(dayOffset);

        if (!groups.has(dayOffset)) groups.set(dayOffset, new Map());
        groups.get(dayOffset).set(item.ingredient_id, item);
    });

    const schedule = [...groups.entries()]
        .sort((a, b) => a[0] - b[0])
        .map(([dayOffset, itemsById]) => {
            const candidate = new Date(todayAtHour);
            candidate.setDate(candidate.getDate() + dayOffset);
            const fireAt = candidate < nowDate ? new Date(nowDate) : candidate;

            const items = [...itemsById.values()].sort(
                (a, b) => a.remaining_days - b.remaining_days || a.name.localeCompare(b.name)
            );
            const { title, body } = buildText(items, overdueOffsets.has(dayOffset));

            return { fire_at: fireAt, tag: `expiry-${isoDate(candidate)}`, title, body };
        });

    return schedule;
}
