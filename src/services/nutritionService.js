/**
 * nutritionService.js [F2 - Bàn ăn dinh dưỡng]
 *
 * Tính mục tiêu năng lượng và macro mỗi ngày cho MỘT người. Dùng MỘT TRONG HAI công thức tùy tuổi:
 *  - Từ {@link MIN_ADULT_AGE} tuổi trở lên: Mifflin–St Jeor (calculateBmr) + hệ số vận động +
 *    điều chỉnh theo mục tiêu (giảm/duy trì/tăng cân).
 *  - Từ {@link MIN_AGE} đến dưới {@link MIN_ADULT_AGE} tuổi (vị thành niên): công thức EER
 *    (Estimated Energy Requirement) của Viện Y học Hoa Kỳ / Dietary Reference Intakes (IOM/DRI,
 *    2005) cho lứa tuổi 9-18. Công thức này đã tính luôn nhu cầu năng lượng cho tăng trưởng, nên
 *    KHÔNG áp dụng hệ số giảm/tăng cân của người lớn lên nhóm tuổi này — xem phần "Mục tiêu" dưới.
 * Hàm thuần: không đọc/ghi storage.
 *
 * Profile (userSettingsService lưu, form phải đổi chuỗi thành số trước khi gọi):
 *   {
 *     sex: 'male' | 'female',
 *     age: số năm ({@link MIN_AGE}..{@link MAX_AGE})
 *     height_cm: số (100..250),
 *     weight_kg: số (30..300),
 *     activity: 'sedentary' | 'light' | 'moderate' | 'active' | 'very_active',
 *     goal: 'lose' | 'maintain' | 'gain'
 *   }
 *
 * Mục tiêu (goal) cho người dưới {@link MIN_ADULT_AGE} tuổi: CHỈ hỗ trợ 'maintain'. Cơ thể đang
 * trong giai đoạn phát triển, nên việc tự động đặt mức thâm hụt/thặng dư calo (như với người lớn)
 * cần người có chuyên môn (bác sĩ/chuyên gia dinh dưỡng) theo dõi riêng, không phù hợp để một app
 * tự tính. Gọi với goal 'lose' hoặc 'gain' cho profile dưới {@link MIN_ADULT_AGE} tuổi sẽ ném lỗi
 * có `code = 'MINOR_GOAL_NOT_SUPPORTED'`; Frontend nên ẩn hai lựa chọn đó khi tuổi dưới 18.
 *
 * Đây là ước tính, không phải tư vấn y tế. Các hằng số bên dưới là quy ước chung của app và có
 * thể điều chỉnh.
 */

// Hệ số vận động nhân với BMR để ra TDEE
export const ACTIVITY_FACTORS = {
    sedentary: 1.2,      // ít vận động (ngồi nhiều)
    light: 1.375,        // tập nhẹ 1-3 buổi/tuần
    moderate: 1.55,      // tập vừa 3-5 buổi/tuần
    active: 1.725,       // tập nặng 6-7 buổi/tuần
    very_active: 1.9     // lao động nặng hoặc tập 2 lần/ngày
};

// Điều chỉnh calo theo mục tiêu (nhân với TDEE) — CHỈ áp dụng cho người từ MIN_ADULT_AGE trở lên
export const GOAL_MULTIPLIERS = {
    lose: 0.85,          // giảm khoảng 15%
    maintain: 1,
    gain: 1.1            // tăng khoảng 10%
};

// Ngưỡng calo tối thiểu tham khảo khi đặt mục tiêu giảm cân (người lớn)
export const MIN_CALORIES = { female: 1200, male: 1500 };

// Lượng đạm (g) trên mỗi kg cân nặng theo mục tiêu. Dùng chung cho cả nhánh vị thành niên
// (luôn ở mức 'maintain') như một ước lượng chung, không phải khuyến nghị dinh dưỡng nhi khoa riêng.
export const PROTEIN_G_PER_KG = { lose: 1.4, maintain: 1.0, gain: 1.6 };

// Chất béo chiếm 25% tổng calo; phần còn lại sau đạm và béo là tinh bột
export const FAT_CALORIE_SHARE = 0.25;

export const MIN_AGE = 17;        // tuổi tối thiểu toàn hàm (dùng nhánh EER/IOM nếu dưới MIN_ADULT_AGE)
export const MIN_ADULT_AGE = 18;  // từ tuổi này mới dùng Mifflin–St Jeor (calculateBmr)
export const MAX_AGE = 100;

// BMI dưới ngưỡng này (thiếu cân) thì không đặt mục tiêu giảm cân (chỉ áp dụng nhánh người lớn)
export const UNDERWEIGHT_BMI = 18.5;

/**
 * Hệ số hoạt động (PA) cho công thức EER/IOM, lứa tuổi 9-18, theo giới tính — nguồn: Viện Y học
 * Hoa Kỳ / Dietary Reference Intakes (IOM/DRI, 2005). IOM chỉ chia 4 mức (ít vận động, vận động
 * nhẹ, vận động, vận động nhiều), thô hơn 5 mức ACTIVITY_FACTORS của người lớn. Để dùng chung một
 * danh sách lựa chọn activity cho cả hai nhánh tuổi, 'moderate' và 'active' của người lớn tạm dùng
 * chung hệ số "vận động" của IOM (không có mức tương ứng riêng cho mỗi cái) — nhóm có thể tách lại
 * nếu muốn 2 mức rõ rệt hơn cho vị thành niên.
 */
export const TEEN_PA_COEFFICIENTS = {
    male: { sedentary: 1.00, light: 1.13, moderate: 1.26, active: 1.26, very_active: 1.42 },
    female: { sedentary: 1.00, light: 1.16, moderate: 1.31, active: 1.31, very_active: 1.56 }
};

const KCAL_PER_G = { protein: 4, carbs: 4, fat: 9 };

function assertNumberInRange(value, name, min, max) {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
        throw new TypeError(`${name} phải là số hữu hạn (nhận được: ${String(value)})`);
    }
    if (value < min || value > max) {
        throw new RangeError(`${name} phải nằm trong khoảng ${min} đến ${max} (nhận được: ${value})`);
    }
}

function assertOneOf(value, name, allowed) {
    if (!allowed.includes(value)) {
        throw new TypeError(`${name} phải là một trong: ${allowed.join(', ')} (nhận được: ${String(value)})`);
    }
}

function assertProfile(profile) {
    if (profile === null || typeof profile !== 'object') {
        throw new TypeError('profile phải là một object');
    }
    assertOneOf(profile.sex, 'sex', Object.keys(MIN_CALORIES));
    assertNumberInRange(profile.age, 'age', MIN_AGE, MAX_AGE);
    assertNumberInRange(profile.height_cm, 'height_cm', 100, 250);
    assertNumberInRange(profile.weight_kg, 'weight_kg', 30, 300);
    assertOneOf(profile.activity, 'activity', Object.keys(ACTIVITY_FACTORS));
    assertOneOf(profile.goal, 'goal', Object.keys(GOAL_MULTIPLIERS));
}

/**
 * BMR (năng lượng nghỉ) theo Mifflin–St Jeor, đơn vị kcal/ngày, chưa làm tròn.
 *   nam: 10*kg + 6.25*cm - 5*tuổi + 5
 *   nữ : 10*kg + 6.25*cm - 5*tuổi - 161
 *
 * Công thức này chỉ được kiểm chứng cho người trưởng thành. Với tuổi dưới {@link MIN_ADULT_AGE},
 * dùng calculateDailyTarget — hàm đó sẽ tự chuyển sang công thức EER (IOM/DRI) phù hợp hơn,
 * thay vì gọi hàm này.
 *
 * @throws {RangeError} profile.age < MIN_ADULT_AGE
 */
export function calculateBmr(profile) {
    assertProfile(profile);
    if (profile.age < MIN_ADULT_AGE) {
        throw new RangeError(
            `calculateBmr (Mifflin–St Jeor) chỉ áp dụng cho người từ ${MIN_ADULT_AGE} tuổi trở lên ` +
            `(nhận được: ${profile.age}). Dưới tuổi đó, dùng calculateDailyTarget — hàm đó sẽ tự ` +
            `chuyển sang công thức EER (IOM/DRI) phù hợp hơn với lứa tuổi này.`
        );
    }
    const base = 10 * profile.weight_kg + 6.25 * profile.height_cm - 5 * profile.age;
    return base + (profile.sex === 'male' ? 5 : -161);
}

/**
 * EER (Estimated Energy Requirement) theo Viện Y học Hoa Kỳ / Dietary Reference Intakes
 * (IOM/DRI, 2005), áp dụng cho lứa tuổi 9-18. Khác với Mifflin–St Jeor, công thức này tính
 * thẳng ra tổng năng lượng cần mỗi ngày (đã gồm cả nhu cầu tăng trưởng), không tách riêng
 * "năng lượng nghỉ" rồi nhân hệ số vận động như calculateBmr.
 *
 *   nam : 88.5  - 61.9×tuổi + PA×(26.7×kg + 903×m) + 25
 *   nữ  : 135.3 - 30.8×tuổi + PA×(10.0×kg + 934×m) + 25
 * (PA lấy từ TEEN_PA_COEFFICIENTS theo giới tính và mức vận động; m = height_cm / 100)
 *
 * @returns {number} kcal/ngày, chưa làm tròn
 */
function calculateTeenEer(profile) {
    const heightM = profile.height_cm / 100;
    const pa = TEEN_PA_COEFFICIENTS[profile.sex][profile.activity];

    return profile.sex === 'male'
        ? 88.5 - 61.9 * profile.age + pa * (26.7 * profile.weight_kg + 903 * heightM) + 25
        : 135.3 - 30.8 * profile.age + pa * (10.0 * profile.weight_kg + 934 * heightM) + 25;
}

/**
 * Mục tiêu dinh dưỡng mỗi ngày cho một người. Tự chọn công thức theo tuổi — xem đầu file.
 *
 * @param {Object} profile - Xem mô tả ở đầu file
 * @returns {{tdee: number, calories: number, protein_g: number, fat_g: number, carbs_g: number}}
 *   tdee: tổng năng lượng cần/tiêu hao mỗi ngày (kcal) — TDEE (Mifflin) hoặc EER (IOM), tùy tuổi
 *   calories: mục tiêu ăn vào mỗi ngày (người lớn: đã điều chỉnh theo goal; vị thành niên: bằng tdee)
 *   protein_g, fat_g, carbs_g: mục tiêu macro (gram)
 * @throws {TypeError|RangeError} profile sai kiểu hoặc ngoài khoảng cho phép
 * @throws {RangeError} có `code = 'UNDERWEIGHT_LOSE_GOAL'` khi người lớn có BMI thiếu cân mà chọn giảm cân
 * @throws {RangeError} có `code = 'MINOR_GOAL_NOT_SUPPORTED'` khi dưới {@link MIN_ADULT_AGE} tuổi
 *   mà chọn goal khác 'maintain'
 */
export function calculateDailyTarget(profile) {
    assertProfile(profile);

    let tdeeExact;
    let caloriesExact;

    if (profile.age < MIN_ADULT_AGE) {
        if (profile.goal !== 'maintain') {
            const error = new RangeError(
                `Người dùng dưới ${MIN_ADULT_AGE} tuổi: chỉ hỗ trợ mục tiêu 'maintain', ` +
                `không tự đặt mục tiêu giảm/tăng cân (nhận được goal: "${profile.goal}")`
            );
            error.code = 'MINOR_GOAL_NOT_SUPPORTED';
            throw error;
        }
        // EER đã tính thẳng ra tổng nhu cầu năng lượng mỗi ngày (gồm cả tăng trưởng), nên
        // calories ăn vào = tdee, không có bước nhân GOAL_MULTIPLIERS như nhánh người lớn.
        tdeeExact = calculateTeenEer(profile);
        caloriesExact = tdeeExact;
    } else {
        const bmr = calculateBmr(profile);
        tdeeExact = bmr * ACTIVITY_FACTORS[profile.activity];
        caloriesExact = tdeeExact * GOAL_MULTIPLIERS[profile.goal];

        if (profile.goal === 'lose') {
            const bmi = profile.weight_kg / (profile.height_cm / 100) ** 2;
            if (bmi < UNDERWEIGHT_BMI) {
                const error = new RangeError(
                    `BMI ${bmi.toFixed(1)} thấp hơn ${UNDERWEIGHT_BMI}, không nên đặt mục tiêu giảm cân`
                );
                error.code = 'UNDERWEIGHT_LOSE_GOAL';
                throw error;
            }
            // Không đẩy mục tiêu xuống dưới ngưỡng tối thiểu, và không bao giờ cao hơn TDEE
            const floor = Math.min(MIN_CALORIES[profile.sex], tdeeExact);
            caloriesExact = Math.max(caloriesExact, floor);
        }
    }

    const proteinG = profile.weight_kg * PROTEIN_G_PER_KG[profile.goal];
    const fatKcal = caloriesExact * FAT_CALORIE_SHARE;
    const carbsKcal = Math.max(0, caloriesExact - proteinG * KCAL_PER_G.protein - fatKcal);

    return {
        tdee: Math.round(tdeeExact),
        calories: Math.round(caloriesExact),
        protein_g: Math.round(proteinG),
        fat_g: Math.round(fatKcal / KCAL_PER_G.fat),
        carbs_g: Math.round(carbsKcal / KCAL_PER_G.carbs)
    };
}
