import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ACTIVITY_FACTORS,
  MIN_AGE,
  MIN_ADULT_AGE,
  TEEN_PA_COEFFICIENTS,
  calculateBmr,
  calculateDailyTarget
} from './nutritionService.js';

const man = () => ({ sex: 'male', age: 30, height_cm: 180, weight_kg: 80, activity: 'moderate', goal: 'maintain' });
const woman = () => ({ sex: 'female', age: 25, height_cm: 165, weight_kg: 60, activity: 'light', goal: 'maintain' });

test('calculateBmr đúng công thức Mifflin–St Jeor cho nam và nữ', () => {
  // Nam: 10*80 + 6.25*180 - 5*30 + 5 = 1780
  assert.equal(calculateBmr(man()), 1780);
  // Nữ: 10*60 + 6.25*165 - 5*25 - 161 = 1345.25
  assert.equal(calculateBmr(woman()), 1345.25);
});

test('calculateDailyTarget trả đúng 5 trường và đúng số liệu (nam, duy trì)', () => {
  const target = calculateDailyTarget(man());

  assert.deepEqual(Object.keys(target).sort(), ['calories', 'carbs_g', 'fat_g', 'protein_g', 'tdee']);
  // TDEE = 1780 * 1.55 = 2759
  assert.equal(target.tdee, 2759);
  assert.equal(target.calories, 2759);
  assert.equal(target.protein_g, 80);   // 1.0 g/kg * 80 kg
  assert.equal(target.fat_g, 77);       // 25% * 2759 / 9
  assert.equal(target.carbs_g, 437);    // (2759 - 320 - 689.75) / 4
});

test('calculateDailyTarget điều chỉnh calo theo mục tiêu giảm, duy trì, tăng', () => {
  const maintain = calculateDailyTarget(woman());
  const lose = calculateDailyTarget({ ...woman(), goal: 'lose' });
  const gain = calculateDailyTarget({ ...woman(), goal: 'gain' });

  assert.equal(maintain.tdee, 1850);   // 1345.25 * 1.375
  assert.equal(maintain.calories, 1850);
  assert.equal(lose.calories, 1572);   // 85% TDEE
  assert.equal(gain.calories, 2035);   // 110% TDEE
  // TDEE không phụ thuộc mục tiêu
  assert.equal(lose.tdee, maintain.tdee);
  assert.equal(gain.tdee, maintain.tdee);
});

test('calculateDailyTarget tăng dần theo mức vận động', () => {
  const tdees = Object.keys(ACTIVITY_FACTORS).map(
    activity => calculateDailyTarget({ ...man(), activity }).tdee
  );

  for (let i = 0; i < tdees.length - 1; i++) {
    assert.ok(tdees[i] < tdees[i + 1], `TDEE phải tăng: ${tdees.join(', ')}`);
  }
});

test('calculateDailyTarget không đặt mục tiêu giảm cân thấp hơn ngưỡng tối thiểu', () => {
  // TDEE ≈ 1269, 85% ≈ 1079 < 1200 => nâng lên 1200
  const target = calculateDailyTarget({
    sex: 'female', age: 40, height_cm: 155, weight_kg: 45, activity: 'sedentary', goal: 'lose'
  });

  assert.equal(target.calories, 1200);
  assert.ok(target.calories < target.tdee);
});

test('calculateDailyTarget không bao giờ đặt mục tiêu giảm cân cao hơn TDEE', () => {
  // TDEE thấp hơn cả ngưỡng tối thiểu => mục tiêu giảm = TDEE (không có mức thâm hụt)
  const target = calculateDailyTarget({
    sex: 'female', age: 90, height_cm: 150, weight_kg: 42, activity: 'sedentary', goal: 'lose'
  });

  assert.ok(target.tdee < 1200);
  assert.equal(target.calories, target.tdee);
});

test('calculateDailyTarget từ chối mục tiêu giảm cân khi thiếu cân (BMI < 18.5)', () => {
  const underweight = { sex: 'female', age: 25, height_cm: 165, weight_kg: 45, activity: 'light', goal: 'lose' };

  assert.throws(
    () => calculateDailyTarget(underweight),
    err => err instanceof RangeError && err.code === 'UNDERWEIGHT_LOSE_GOAL'
  );
  // Cùng người đó chọn duy trì hoặc tăng cân thì vẫn tính được
  assert.doesNotThrow(() => calculateDailyTarget({ ...underweight, goal: 'maintain' }));
  assert.doesNotThrow(() => calculateDailyTarget({ ...underweight, goal: 'gain' }));
});

test('calculateDailyTarget có macro hợp lý: không âm và cộng lại xấp xỉ calo mục tiêu', () => {
  const sexes = ['male', 'female'];
  const goals = ['lose', 'maintain', 'gain'];

  for (const sex of sexes) {
    for (const goal of goals) {
      for (const activity of Object.keys(ACTIVITY_FACTORS)) {
        for (const weight_kg of [55, 70, 95]) {
          const profile = { sex, age: 28, height_cm: 170, weight_kg, activity, goal };
          const t = calculateDailyTarget(profile);
          const label = JSON.stringify(profile);

          assert.ok(t.protein_g > 0 && t.fat_g > 0 && t.carbs_g >= 0, `macro âm: ${label}`);
          const kcalFromMacros = t.protein_g * 4 + t.carbs_g * 4 + t.fat_g * 9;
          assert.ok(Math.abs(kcalFromMacros - t.calories) <= 15, `macro lệch calo quá 15 kcal: ${label}`);
        }
      }
    }
  }
});

test('calculateDailyTarget không sửa profile đầu vào', () => {
  const profile = man();
  const snapshot = structuredClone(profile);

  calculateDailyTarget(profile);

  assert.deepEqual(profile, snapshot);
});

test('calculateDailyTarget báo lỗi rõ khi profile sai kiểu', () => {
  assert.throws(() => calculateDailyTarget(null), TypeError);
  assert.throws(() => calculateDailyTarget('abc'), TypeError);
  // form trả về chuỗi: phải đổi thành số trước khi gọi
  assert.throws(() => calculateDailyTarget({ ...man(), weight_kg: '80' }), { name: 'TypeError', message: /weight_kg/ });
  assert.throws(() => calculateDailyTarget({ ...man(), age: NaN }), { name: 'TypeError', message: /age/ });
  assert.throws(() => calculateDailyTarget({ ...man(), sex: 'other' }), { name: 'TypeError', message: /sex/ });
  assert.throws(() => calculateDailyTarget({ ...man(), activity: 'extreme' }), { name: 'TypeError', message: /activity/ });
  assert.throws(() => calculateDailyTarget({ ...man(), goal: 'bulk' }), { name: 'TypeError', message: /goal/ });
});

test('calculateDailyTarget báo lỗi khi giá trị ngoài khoảng cho phép', () => {
  assert.throws(() => calculateDailyTarget({ ...man(), age: MIN_AGE - 1 }), { name: 'RangeError', message: /age/ });
  assert.throws(() => calculateDailyTarget({ ...man(), age: 101 }), RangeError);
  assert.throws(() => calculateDailyTarget({ ...man(), height_cm: 50 }), { name: 'RangeError', message: /height_cm/ });
  assert.throws(() => calculateDailyTarget({ ...man(), weight_kg: 10 }), { name: 'RangeError', message: /weight_kg/ });
  assert.throws(() => calculateDailyTarget({ ...man(), weight_kg: 500 }), RangeError);
});

// ---------------------------------------------------------------------------
// Vị thành niên (MIN_AGE..MIN_ADULT_AGE-1): công thức EER của IOM/DRI
// ---------------------------------------------------------------------------

const teenBoy = () => ({ sex: 'male', age: 17, height_cm: 170, weight_kg: 60, activity: 'moderate', goal: 'maintain' });
const teenGirl = () => ({ sex: 'female', age: 17, height_cm: 160, weight_kg: 55, activity: 'sedentary', goal: 'maintain' });

test('calculateDailyTarget: 17 tuổi dùng công thức EER (IOM/DRI), không phải Mifflin–St Jeor', () => {
  // Tính tay: EER nam = 88.5 - 61.9*17 + 1.26*(26.7*60 + 903*1.70) + 25 = 3013.95 -> 3014
  const boy = calculateDailyTarget(teenBoy());
  assert.equal(boy.tdee, 3014);
  assert.equal(boy.calories, 3014); // vị thành niên: calories = tdee, không nhân GOAL_MULTIPLIERS

  // Tính tay: EER nữ = 135.3 - 30.8*17 + 1.00*(10*55 + 934*1.60) + 25 = 1681.1 -> 1681
  const girl = calculateDailyTarget(teenGirl());
  assert.equal(girl.tdee, 1681);
  assert.equal(girl.calories, 1681);
});

test('calculateDailyTarget: dùng đúng hệ số PA theo GIỚI TÍNH (nữ khác nam ở cùng mức vận động)', () => {
  // Cố tình chọn activity 'active' (PA nữ 1.31 ≠ PA nam 1.26) để không thể lẫn bảng hệ số
  // Tính tay: EER = 135.3 - 30.8*17 + 1.31*(10*55 + 934*1.60) + 25 = 2314.864 -> 2315
  const girl = calculateDailyTarget({ ...teenGirl(), activity: 'active' });
  assert.equal(girl.tdee, 2315);
});

test('calculateDailyTarget: ranh giới tuổi — 17 dùng EER, 18 dùng Mifflin–St Jeor (khác công thức)', () => {
  const at17 = calculateDailyTarget({ ...teenBoy(), age: 17 });
  const at18 = calculateDailyTarget({ ...teenBoy(), age: 18 });

  // Không yêu cầu giá trị cụ thể, chỉ xác nhận đây thực sự là hai công thức khác nhau
  // (Mifflin ở tuổi 18 không thể tình cờ cho đúng số của công thức EER tuổi 17)
  assert.notEqual(at17.tdee, at18.tdee);
});

test("calculateDailyTarget: vị thành niên chỉ hỗ trợ goal 'maintain', từ chối 'lose' và 'gain'", () => {
  for (const goal of ['lose', 'gain']) {
    assert.throws(
      () => calculateDailyTarget({ ...teenBoy(), goal }),
      err => err instanceof RangeError && err.code === 'MINOR_GOAL_NOT_SUPPORTED',
      `goal "${goal}" phải bị từ chối cho vị thành niên`
    );
  }
  assert.doesNotThrow(() => calculateDailyTarget({ ...teenBoy(), goal: 'maintain' }));
});

test('calculateDailyTarget: TDEE của vị thành niên tăng dần theo mức vận động (nam và nữ)', () => {
  for (const sex of ['male', 'female']) {
    const base = sex === 'male' ? teenBoy() : teenGirl();
    const tdees = Object.keys(ACTIVITY_FACTORS).map(activity => calculateDailyTarget({ ...base, activity }).tdee);

    for (let i = 0; i < tdees.length - 1; i++) {
      assert.ok(tdees[i] <= tdees[i + 1], `TDEE (${sex}) không được giảm: ${tdees.join(', ')}`);
    }
    assert.ok(tdees[0] < tdees[tdees.length - 1]);
  }
});

test('calculateDailyTarget: vị thành niên vẫn có macro hợp lý, cộng lại khớp calories', () => {
  for (const base of [teenBoy(), teenGirl()]) {
    const target = calculateDailyTarget(base);
    const kcalFromMacros = target.protein_g * 4 + target.carbs_g * 4 + target.fat_g * 9;

    assert.ok(target.protein_g > 0 && target.fat_g > 0 && target.carbs_g >= 0);
    assert.ok(Math.abs(kcalFromMacros - target.calories) <= 15);
  }
});

test('calculateBmr: từ chối profile dưới MIN_ADULT_AGE, dù trong khoảng MIN_AGE..MAX_AGE hợp lệ', () => {
  assert.throws(
    () => calculateBmr(teenBoy()),
    { name: 'RangeError', message: /calculateBmr/ }
  );
});

test('TEEN_PA_COEFFICIENTS: có đủ hệ số cho mọi giá trị activity, cả hai giới tính, đều dương', () => {
  for (const sex of ['male', 'female']) {
    for (const activity of Object.keys(ACTIVITY_FACTORS)) {
      const pa = TEEN_PA_COEFFICIENTS[sex][activity];
      assert.equal(typeof pa, 'number', `thiếu hệ số PA cho ${sex}/${activity}`);
      assert.ok(pa > 0);
    }
  }
});

test('MIN_ADULT_AGE lớn hơn MIN_AGE (luôn có khoảng tuổi vị thành niên hợp lệ)', () => {
  assert.ok(MIN_ADULT_AGE > MIN_AGE);
});
