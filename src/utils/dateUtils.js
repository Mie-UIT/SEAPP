/**
 * Các hàm tiện ích xử lý ngày tháng và trạng thái hạn sử dụng cho MiauCook
 * Chuẩn định dạng ngày hiển thị và lưu trữ: DD-MM-YYYY (Ngày-Tháng-Năm)
 */

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Phân tích đối tượng Date hoặc chuỗi ngày (hỗ trợ cả DD-MM-YYYY và YYYY-MM-DD)
 * về bộ { day, month, year } hợp lệ
 * @param {Date|string} [dateInput=new Date()]
 * @returns {{ day: number, month: number, year: number }}
 */
function parseDateParts(dateInput = new Date()) {
    if (typeof dateInput === 'string') {
        const trimmed = dateInput.trim();

        // 1. Định dạng chuẩn DD-MM-YYYY (hoặc DD/MM/YYYY)
        const dmyMatch = trimmed.match(/^(\d{2})[-/](\d{2})[-/](\d{4})$/);
        if (dmyMatch) {
            const day = Number(dmyMatch[1]);
            const month = Number(dmyMatch[2]);
            const year = Number(dmyMatch[3]);
            return { day, month, year };
        }

        // 2. Hỗ trợ tương thích chuỗi YYYY-MM-DD (ví dụ từ thẻ <input type="date">)
        const ymdMatch = trimmed.match(/^(\d{4})[-/](\d{2})[-/](\d{2})$/);
        if (ymdMatch) {
            const year = Number(ymdMatch[1]);
            const month = Number(ymdMatch[2]);
            const day = Number(ymdMatch[3]);
            return { day, month, year };
        }
    }

    const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
    if (Number.isNaN(d.getTime())) {
        throw new Error(`Ngày không hợp lệ: ${dateInput}`);
    }
    return {
        day: d.getDate(),
        month: d.getMonth() + 1,
        year: d.getFullYear()
    };
}

/**
 * Chuẩn hóa đối tượng Date hoặc chuỗi ngày về định dạng DD-MM-YYYY
 * @param {Date|string} [dateInput=new Date()]
 * @returns {string} Chuỗi ngày chuẩn DD-MM-YYYY
 */
export function formatDate(dateInput = new Date()) {
    const { day, month, year } = parseDateParts(dateInput);
    const dd = String(day).padStart(2, '0');
    const mm = String(month).padStart(2, '0');
    return `${dd}-${mm}-${year}`;
}

/**
 * Chuẩn hóa đối tượng Date hoặc chuỗi ngày về định dạng chuẩn ISO 8601 YYYY-MM-DD
 * (ví dụ dùng cho thuộc tính value của thẻ <input type="date">)
 * @param {Date|string} [dateInput=new Date()]
 * @returns {string} Chuỗi ngày chuẩn YYYY-MM-DD
 */
export function formatDateISO(dateInput = new Date()) {
    const { day, month, year } = parseDateParts(dateInput);
    const dd = String(day).padStart(2, '0');
    const mm = String(month).padStart(2, '0');
    return `${year}-${mm}-${dd}`;
}

/**
 * Chuyển ngày đầu vào (DD-MM-YYYY, YYYY-MM-DD hoặc Date) thành timestamp 00:00:00 UTC
 * Dùng để tính khoảng cách ngày và so sánh ngày sớm/muộn chính xác
 * @param {Date|string} dateInput
 * @returns {number}
 */
export function toDayTimestamp(dateInput) {
    const { day, month, year } = parseDateParts(dateInput);
    return Date.UTC(year, month - 1, day);
}

/**
 * Tính ngày hết hạn dự kiến dựa trên ngày nhập và số ngày bảo quản an toàn (safe_days từ data.json)
 * @param {string|Date} addedDate - Ngày thêm vào kho (DD-MM-YYYY)
 * @param {number} safeDays - Số ngày bảo quản an toàn của nguyên liệu
 * @returns {string} Ngày hết hạn định dạng DD-MM-YYYY
 */
export function calculateExpiryDate(addedDate, safeDays) {
    const daysToAdd = Number.isFinite(Number(safeDays)) ? Math.max(0, Math.floor(Number(safeDays))) : 0;
    const startTs = toDayTimestamp(addedDate);
    const expiryDate = new Date(startTs + daysToAdd * MS_PER_DAY);
    const day = String(expiryDate.getUTCDate()).padStart(2, '0');
    const month = String(expiryDate.getUTCMonth() + 1).padStart(2, '0');
    const year = expiryDate.getUTCFullYear();
    return `${day}-${month}-${year}`;
}

/**
 * Tính số ngày còn lại từ ngày tham chiếu (mặc định là hôm nay) đến ngày hết hạn
 * @param {string|Date} expiryDate - Ngày hết hạn (DD-MM-YYYY)
 * @param {string|Date} [referenceDate=new Date()] - Ngày hiện tại / ngày đối chiếu (DD-MM-YYYY)
 * @returns {number} Số ngày còn lại (có thể âm nếu đã quá hạn)
 */
export function getRemainingDays(expiryDate, referenceDate = new Date()) {
    const expiryTs = toDayTimestamp(expiryDate);
    const refTs = toDayTimestamp(referenceDate);
    return Math.round((expiryTs - refTs) / MS_PER_DAY);
}

/**
 * Phân loại mã trạng thái cảnh báo hạn sử dụng theo 3 mức:
 * - "danger" (Đỏ): Đồ ăn thừa (isLeftover === true) HOẶC remainingDays <= 2
 * - "warning" (Vàng): 3 <= remainingDays <= 5
 * - "safe" (Xanh): remainingDays > 5
 *
 * @param {number} remainingDays - Số ngày sử dụng còn lại
 * @param {boolean} [isLeftover=false] - Có phải đồ ăn thừa cần dùng ngay không
 * @returns {'danger' | 'warning' | 'safe'}
 */
export function getExpiryStatus(remainingDays, isLeftover = false) {
    if (isLeftover || remainingDays <= 2) {
        return 'danger';
    }
    if (remainingDays <= 5) {
        return 'warning';
    }
    return 'safe';
}

/**
 * Trả về nhãn màu tiếng Việt ('Đỏ' | 'Vàng' | 'Xanh') tương ứng với trạng thái hạn sử dụng
 * @param {number} remainingDays - Số ngày sử dụng còn lại
 * @param {boolean} [isLeftover=false] - Có phải đồ ăn thừa không
 * @returns {'Đỏ' | 'Vàng' | 'Xanh'}
 */
export function getExpiryColorLabel(remainingDays, isLeftover = false) {
    const status = getExpiryStatus(remainingDays, isLeftover);
    if (status === 'danger') return 'Đỏ';
    if (status === 'warning') return 'Vàng';
    return 'Xanh';
}

/**
 * Hàm tổng hợp: Tự động so sánh ngày hết hạn (expiryDate) với ngày đối chiếu (referenceDate)
 * để trả về đồng thời số ngày còn lại, mã trạng thái và nhãn màu Đỏ/Vàng/Xanh
 *
 * @param {string|Date} expiryDate - Ngày hết hạn (DD-MM-YYYY)
 * @param {string|Date} [referenceDate=new Date()] - Ngày đối chiếu (DD-MM-YYYY)
 * @param {boolean} [isLeftover=false] - Có phải đồ ăn thừa không
 * @returns {{ remaining_days: number, status: 'danger'|'warning'|'safe', color_label: 'Đỏ'|'Vàng'|'Xanh' }}
 */
export function evaluateExpiryByDate(expiryDate, referenceDate = new Date(), isLeftover = false) {
    const remainingDays = getRemainingDays(expiryDate, referenceDate);
    const status = getExpiryStatus(remainingDays, isLeftover);
    const colorLabel = getExpiryColorLabel(remainingDays, isLeftover);
    return {
        remaining_days: remainingDays,
        status,
        color_label: colorLabel
    };
}
