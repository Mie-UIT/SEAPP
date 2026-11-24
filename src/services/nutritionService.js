/**
 * nutritionService.js [F2 - Bàn ăn dinh dưỡng]
 *
 * Tính mục tiêu năng lượng và macro mỗi ngày cho MỘT người, theo công thức Mifflin–St Jeor.
 * Hàm thuần: không đọc/ghi storage.
 *
 * Profile (do userSettingsService lưu, form phải đổi chuỗi thành số trước khi gọi):
 *   {
 *     sex: 'male' | 'female',
 *     age: số năm (18..100),
 *     height_cm: số (100..250),
 *     weight_kg: số (30..300),
 *     activity: 'sedentary' | 'light' | 'moderate' | 'active' | 'very_active',
 *     goal: 'lose' | 'maintain' | 'gain'
 *   }
 *
 * Đây chỉ là ước tính cho người trưởng thành khỏe mạnh, không phải tư vấn y tế. Các hằng số bên dưới là quy ước chung của app và có thể điều chỉnh.
 */

// Hệ số vận động nhân với BMR để ra TDEE
export const ACTIVITY_FACTORS = {
    sedentary: 1.2,      // ít vận động (ngồi nhiều)
    light: 1.375,        // tập nhẹ 1-3 buổi/tuần
    moderate: 1.55,      // tập vừa 3-5 buổi/tuần
    active: 1.725,       // tập nặng 6-7 buổi/tuần
    very_active: 1.9     // lao động nặng hoặc tập 2 lần/ngày
};

// Điều chỉnh calo theo mục tiêu (nhân với TDEE)
export const GOAL_MULTIPLIERS = {
    lose: 0.85,          // giảm khoảng 15%
    maintain: 1,
    gain: 1.1            // tăng khoảng 10%
};

// Ngưỡng calo tối thiểu tham khảo khi đặt mục tiêu giảm cân
export const MIN_CALORIES = { female: 1200, male: 1500 };

// Lượng đạm (g) trên mỗi kg cân nặng theo mục tiêu
export const PROTEIN_G_PER_KG = { lose: 1.4, maintain: 1.0, gain: 1.6 };

// Chất béo chiếm 25% tổng calo; phần còn lại sau đạm và béo là tinh bột
export const FAT_CALORIE_SHARE = 0.25;

// Công thức chỉ được kiểm chứng cho người trưởng thành
export const MIN_AGE = 18;
export const MAX_AGE = 100;

// BMI dưới ngưỡng này (thiếu cân) thì không đặt mục tiêu giảm cân
export const UNDERWEIGHT_BMI = 18.5;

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
 */
export function calculateBmr(profile) {
    assertProfile(profile);
    const base = 10 * profile.weight_kg + 6.25 * profile.height_cm - 5 * profile.age;
    return base + (profile.sex === 'male' ? 5 : -161);
}

/**
 * Mục tiêu dinh dưỡng mỗi ngày cho một người.
 *
 * @param {Object} profile - Xem mô tả ở đầu file
 * @returns {{tdee: number, calories: number, protein_g: number, fat_g: number, carbs_g: number}}
 *   tdee: tổng năng lượng tiêu hao mỗi ngày (kcal)
 *   calories: mục tiêu ăn vào mỗi ngày (đã điều chỉnh theo goal)
 *   protein_g, fat_g, carbs_g: mục tiêu macro (gram)
 * @throws {TypeError|RangeError} profile sai kiểu hoặc ngoài khoảng cho phép
 * @throws {RangeError} có `code = 'UNDERWEIGHT_LOSE_GOAL'` khi BMI thiếu cân mà chọn giảm cân
 */
export function calculateDailyTarget(profile) {
    const bmr = calculateBmr(profile); // đã kiểm tra profile
    const tdeeExact = bmr * ACTIVITY_FACTORS[profile.activity];

    let caloriesExact = tdeeExact * GOAL_MULTIPLIERS[profile.goal];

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
