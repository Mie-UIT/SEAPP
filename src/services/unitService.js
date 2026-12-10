// services/unitService.js
//
// Quy đổi đơn vị giữa UI (bó, quả, kg...) và default_unit của từng nguyên liệu, đọc THẲNG từ
// trường "conversions" trong data.json. Không còn bảng quy đổi gần đúng dựng sẵn (GENERIC_WEIGHT_MAP
// cũ): nguyên liệu nào chưa có conversions cho một đơn vị thì các hàm dưới đây NÉM LỖI rõ ràng
// thay vì âm thầm trả về một con số đoán mò hoặc nguyên số chưa quy đổi.
//
// Quy ước trong data.json cho "conversions" của một nguyên liệu:
//   1 <đơn vị> = conversions[<đơn vị>] × default_unit  (vd: default_unit="g", conversions.bó=300
//   nghĩa là 1 bó = 300 g). Một vài nguyên liệu để cả key trùng default_unit trong conversions
//   (vd: default_unit="tép", conversions={ tép:4, củ:24, g:1, kg:1000 }) — khi đó mọi giá trị đang
//   tính theo cùng một gốc (ở đây là gram), nên tỷ lệ thật của một đơn vị bất kỳ so với default_unit
//   là conversions[đơn_vị] / conversions[default_unit].

// GLOBAL_CONVERSIONS không phải "bảng cứng thay cho data.json" — đây chỉ là quy đổi toán học cố
// định giữa các đơn vị CÙNG HỆ (1 kg luôn là 1000 g, 1 lít luôn là 1000 ml), dùng khi nguyên liệu
// không liệt kê sẵn "kg"/"l" trong conversions. Không phụ thuộc vào nguyên liệu cụ thể nào.
const GLOBAL_CONVERSIONS = {
    g: { kg: 1000 },
    ml: { l: 1000 }
};

// Đơn vị đếm được: khi hiển thị (formatAmount) ưu tiên phân số thay vì số thập phân,
// và khi gộp danh sách đi chợ (formatForShopping) thì làm tròn lên thay vì làm tròn gần nhất.
const COUNTABLE_UNITS = [
    'bó', 'quả', 'trái', 'củ', 'tép', 'nhánh', 'cây', 'miếng', 'con', 'ổ',
    'gói', 'hộp', 'hũ', 'lon', 'cái', 'bắp', 'bông', 'chiếc', 'khúc', 'viên'
];

function normalizeUnit(unit) {
    return String(unit ?? '').trim().toLowerCase();
}

function assertIngredient(ing) {
    if (!ing || typeof ing !== 'object' || !ing.default_unit) {
        throw new TypeError(
            `Thiếu thông tin nguyên liệu hợp lệ (cần object có "default_unit"), nhận được: ${JSON.stringify(ing)}`
        );
    }
}

function assertAmount(amount) {
    // Không ép kiểu chuỗi số ("5") thành số — phải là number thật, tránh lặp lại kiểu lỗi
    // "âm thầm đoán ý người gọi" mà cả file này đang cố loại bỏ.
    if (typeof amount !== 'number' || !Number.isFinite(amount)) {
        throw new TypeError(`amount phải là số hữu hạn (nhận được: ${String(amount)})`);
    }
    return amount;
}

function assertUnit(unit, name = 'unit') {
    if (typeof unit !== 'string' || unit.trim() === '') {
        throw new TypeError(`${name} phải là chuỗi không rỗng (nhận được: ${String(unit)})`);
    }
}

/**
 * Tỷ lệ quy đổi dạng phân số { num, den } sao cho: 1 `unit` = (num / den) × default_unit.
 * Trả về null nếu nguyên liệu KHÔNG hỗ trợ đơn vị này (toDefaultUnit/fromDefaultUnit sẽ ném lỗi
 * dựa trên giá trị null này) — hàm nội bộ, không export, để tránh hai nơi tự ý xử lý null khác nhau.
 */
function getRatio(ing, unit) {
    const u = normalizeUnit(unit);
    const def = normalizeUnit(ing.default_unit);
    if (u === def) return { num: 1, den: 1 };

    const conversions = ing.conversions;
    if (conversions && conversions[u] !== undefined) {
        // Nếu conversions cũng khai báo chính default_unit, mọi giá trị đang tính theo cùng một
        // gốc chung (vd: gram) nên phải chia lại cho conversions[default_unit]. Không khai báo thì
        // coi conversions[u] là hệ số quy đổi trực tiếp về default_unit (mẫu số = 1).
        const base = conversions[def] !== undefined ? conversions[def] : 1;
        return { num: conversions[u], den: base };
    }

    const globalFactor = GLOBAL_CONVERSIONS[def]?.[u];
    if (globalFactor !== undefined) {
        return { num: globalFactor, den: 1 };
    }

    return null;
}

/**
 * Danh sách đơn vị hợp lệ để UI cho người dùng chọn với nguyên liệu này: default_unit, mọi key
 * trong conversions, và các đơn vị cùng hệ (kg/l) nếu áp dụng được.
 */
export function getSupportedUnits(ing) {
    assertIngredient(ing);
    const units = new Set([ing.default_unit]);
    Object.keys(ing.conversions || {}).forEach(u => units.add(u));
    Object.keys(GLOBAL_CONVERSIONS[normalizeUnit(ing.default_unit)] || {}).forEach(u => units.add(u));
    return [...units];
}

/**
 * Người dùng nhập (amount, unit) -> lượng tương ứng theo default_unit của nguyên liệu.
 * @throws {TypeError} ing/amount/unit không hợp lệ, hoặc nguyên liệu không hỗ trợ quy đổi đơn vị này
 */
export function toDefaultUnit(ing, amount, unit) {
    assertIngredient(ing);
    const value = assertAmount(amount);
    assertUnit(unit);

    const ratio = getRatio(ing, unit);
    if (!ratio) {
        throw new TypeError(`"${ing.name ?? ing.id}" chưa hỗ trợ quy đổi đơn vị "${unit}"`);
    }
    return (value * ratio.num) / ratio.den;
}

/**
 * default_unit -> đơn vị hiển thị (vd: đọc kết quả thuật toán ra cho người dùng xem).
 * @throws {TypeError} ing/amount/unit không hợp lệ, hoặc nguyên liệu không hỗ trợ quy đổi đơn vị này
 */
export function fromDefaultUnit(ing, amount, unit) {
    assertIngredient(ing);
    const value = assertAmount(amount);
    assertUnit(unit);

    const ratio = getRatio(ing, unit);
    if (!ratio) {
        throw new TypeError(`"${ing.name ?? ing.id}" chưa hỗ trợ quy đổi đơn vị "${unit}"`);
    }
    return (value * ratio.den) / ratio.num;
}

/**
 * Quy đổi (amount, fromUnit) của một nguyên liệu về default_unit, làm tròn 2 chữ số thập phân
 * cho gọn khi hiển thị/lưu lại. Về bản chất là toDefaultUnit + làm tròn — giữ tên "Approx" để
 * không phải sửa các chỗ đã import tên này (fridgeService.js, main.js), dù giờ không còn "đoán
 * xấp xỉ" qua bảng cứng nữa mà tính CHÍNH XÁC từ conversions của data.json.
 * @throws {TypeError} ing/amount/fromUnit không hợp lệ, hoặc không quy đổi được (KHÔNG còn âm
 *   thầm trả nguyên amount như bản cũ — nơi gọi cần tự bắt lỗi này nếu muốn hiển thị thông báo)
 */
export function convertToDefaultUnitApprox(ing, amount, fromUnit) {
    return Math.round(toDefaultUnit(ing, amount, fromUnit) * 100) / 100;
}

/**
 * Chiều ngược lại của convertToDefaultUnitApprox: default_unit -> đơn vị đích, làm tròn 2 chữ số.
 * Dùng khi trừ kho tủ lạnh theo đúng đơn vị của lô hàng lúc nấu xong món ăn.
 * @throws {TypeError} ing/amountInDefault/toUnit không hợp lệ, hoặc không quy đổi được
 */
export function convertFromDefaultUnitApprox(ing, amountInDefault, toUnit) {
    return Math.round(fromDefaultUnit(ing, amountInDefault, toUnit) * 100) / 100;
}

/**
 * Dùng cho danh sách đi chợ: đơn vị đếm được thì làm tròn lên (mua dư còn hơn thiếu),
 * đơn vị khác (g, ml, kg, l...) thì làm tròn đến số nguyên gần nhất.
 * @throws {TypeError} như fromDefaultUnit
 */
export function formatForShopping(ing, amountInDefault, unit = ing.default_unit) {
    const value = fromDefaultUnit(ing, amountInDefault, unit);
    return roundForShoppingAmount(value, unit);
}

export function isCountableUnit(unit) {
    return COUNTABLE_UNITS.includes(normalizeUnit(unit));
}

/**
 * Làm tròn lượng mua theo đơn vị đang hiển thị: đơn vị đếm được làm tròn lên,
 * đơn vị cân đong làm tròn đến số nguyên gần nhất.
 */
export function roundForShoppingAmount(amount, unit) {
    const value = assertAmount(amount);
    assertUnit(unit);
    if (!isCountableUnit(unit)) {
        // Giữ phép làm tròn ổn định với sai số dấu phẩy động
        // (vd. 150.49999999999997 vẫn làm tròn thành 150).
        const nearestInteger = Math.round(value);
        if (Math.abs(value - nearestInteger) <= 1e-9) return nearestInteger;
        return Math.round(value);
    }

    const nearestInteger = Math.round(value);
    if (Math.abs(value - nearestInteger) <= 1e-9) return nearestInteger;
    return Math.ceil(value);
}

// ===========================================================================
// formatAmount: hiển thị số lượng dễ đọc, dùng phân số cho đơn vị đếm được
// ===========================================================================

// Các mẫu số được thử khi tìm phân số "đẹp" để hiển thị (1/2, 1/3, 2/3, 1/4, 3/4...).
// Thêm số vào đây (vd: 8) nếu nhóm muốn hiển thị phân số nhỏ hơn như 1/8.
export const FRACTION_DENOMINATORS = [2, 3, 4];
if (FRACTION_DENOMINATORS.some((d, i) => i > 0 && d <= FRACTION_DENOMINATORS[i - 1])) {
    throw new Error('FRACTION_DENOMINATORS phải là danh sách tăng dần (xem ghi chú trong toNiceFraction)');
}

// Sai số cho phép khi coi một số thập phân là "khớp" với một phân số đẹp
const FRACTION_TOLERANCE = 0.04;

/**
 * Tìm phân số đẹp gần nhất cho phần thập phân của amount, trong FRACTION_DENOMINATORS.
 * FRACTION_DENOMINATORS được dò theo thứ tự TĂNG DẦN, nên phân số tìm được luôn đã ở dạng
 * tối giản tự nhiên (vd: với frac=0.5, hàm luôn khớp 1/2 ở mẫu số 2 trước khi kịp thử tới
 * mẫu số 4 — nơi lẽ ra sẽ ra 2/4 — nên không cần rút gọn phân số thêm một bước nào nữa).
 *
 * @returns {{whole: number, num: number, den: number} | null} null nếu không khớp phân số đẹp nào
 *   (khi đó formatAmount sẽ hiển thị số thập phân thay vì phân số)
 */
function toNiceFraction(amount) {
    const whole = Math.floor(amount + 1e-9);
    const frac = amount - whole;

    if (frac <= FRACTION_TOLERANCE) return { whole, num: 0, den: 1 };
    if (frac >= 1 - FRACTION_TOLERANCE) return { whole: whole + 1, num: 0, den: 1 };

    for (const den of FRACTION_DENOMINATORS) {
        for (let num = 1; num < den; num++) {
            if (Math.abs(frac - num / den) <= FRACTION_TOLERANCE) {
                return { whole, num, den };
            }
        }
    }
    return null;
}

// "150.50" -> "150.5", "150.00" -> "150" — bỏ số 0 thừa thay vì cộng/trừ chuỗi thủ công
function formatDecimal(value) {
    return String(Math.round(value * 100) / 100);
}

/**
 * Hiển thị (amount, unit) thành chuỗi dễ đọc cho người dùng.
 *  - Đơn vị đếm được (bó, quả, củ...): dùng phân số khi phần lẻ khớp 1/2, 1/3, 2/3, 1/4, 3/4
 *    (vd: 0.5 -> "1/2 quả", 1.5 -> "1 1/2 bó"). Không khớp phân số đẹp nào thì hiện số thập phân.
 *  - Đơn vị khác (g, ml, kg, l...): luôn hiện số thập phân, không dùng phân số (không ai nói
 *    "1/2 g").
 *
 * @param {number} amount - Số lượng, đã ở đúng đơn vị `unit` (hàm này KHÔNG tự quy đổi đơn vị)
 * @param {string} unit - Đơn vị hiển thị kèm theo, vd "quả", "g"
 * @returns {string} vd: "1/2 quả", "2 bó", "150 g", "0 quả"
 * @throws {TypeError} amount không phải số hữu hạn, hoặc không phải số âm
 * @throws {RangeError} amount âm
 * @throws {TypeError} unit không phải chuỗi không rỗng
 */
export function formatAmount(amount, unit) {
    const value = assertAmount(amount);
    assertUnit(unit);
    if (value < 0) {
        throw new RangeError(`amount không được âm (nhận được: ${value})`);
    }

    if (!COUNTABLE_UNITS.includes(normalizeUnit(unit))) {
        return `${formatDecimal(value)} ${unit}`;
    }

    const nice = toNiceFraction(value);
    if (!nice) {
        return `${formatDecimal(value)} ${unit}`;
    }

    const parts = [];
    if (nice.whole > 0) parts.push(String(nice.whole));
    if (nice.num > 0) parts.push(`${nice.num}/${nice.den}`);
    if (parts.length === 0) parts.push('0');

    return `${parts.join(' ')} ${unit}`;
}
