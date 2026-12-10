
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { matchAndRankRecipes } from '../../js/algorithm.js';
import { DEFAULT_WEIGHTS, FREQUENCY_SATURATION, RECENCY_WINDOW_DAYS, rankWithHabits, rankByContext } from './habitScoring.js';

const NOW_EVENING = new Date(2026, 10, 24, 19, 0, 0); // 19h, thuộc khung "toi"

const baseRanked = (overrides = []) => {
  const defaults = [
    { recipe_id: 'a', recipe_name: 'Món A', recipe_type: 'main', match_ratio: 80, urgency_score: 50, final_score: 60, missing_count: 1, missing_ingredients: [{ ingredient_id: 'x', missing_amount: 1 }] },
    { recipe_id: 'b', recipe_name: 'Món B', recipe_type: 'main', match_ratio: 80, urgency_score: 50, final_score: 60, missing_count: 0, missing_ingredients: [] },
    { recipe_id: 'c', recipe_name: 'Món C', recipe_type: 'main', match_ratio: 80, urgency_score: 50, final_score: 60, missing_count: 0, missing_ingredients: [] }
  ];
  return overrides.length ? overrides : defaults;
};

const cookEvent = (recipe_id, at, weather_category) => ({ id: `e-${recipe_id}-${+at}`, type: 'cook', recipe_id, at, weather_category });

// ---------------------------------------------------------------------------
// Người dùng mới
// ---------------------------------------------------------------------------

test('người dùng mới (log rỗng): giữ nguyên mọi trường gốc, habit_score = 0, thứ tự không đổi', () => {
  const ranked = baseRanked();

  const result = rankWithHabits(ranked, { now: NOW_EVENING });

  result.forEach((item, index) => {
    const { habit_score, combined_score, habit_breakdown, ...original } = item;
    assert.deepEqual(original, ranked[index]); // giữ nguyên thứ tự và mọi trường gốc
    assert.equal(habit_score, 0);
    assert.equal(combined_score, ranked[index].final_score);
    assert.deepEqual(habit_breakdown, { cooked_count_in_slot: 0, days_since_last_cooked: null, matching_weather: null });
  });
});

test('log chỉ có sự kiện không phải cook (use/discard/add) thì coi như không có lịch sử nấu', () => {
  const ranked = baseRanked();
  const log = [
    { type: 'use', recipe_id: 'a', at: NOW_EVENING },
    { type: 'discard', ingredient_id: 'x', at: NOW_EVENING },
    { type: 'add', ingredient_id: 'y', at: NOW_EVENING },
    { type: 'future_type_chua_biet', recipe_id: 'a', at: NOW_EVENING } // chưa biết nhưng không được vỡ
  ];

  const result = rankWithHabits(ranked, { now: NOW_EVENING, log, weatherCategory: 'mua' });

  assert.ok(result.every(item => item.habit_score === 0));
});

test('rankedRecipes rỗng thì trả mảng rỗng', () => {
  assert.deepEqual(rankWithHabits([], { now: NOW_EVENING }), []);
});

// ---------------------------------------------------------------------------
// Tần suất theo khung giờ
// ---------------------------------------------------------------------------

test('nấu nhiều lần đúng khung giờ hiện tại thì habit_score cao hơn', () => {
  const ranked = baseRanked();
  const log = [
    cookEvent('a', new Date(2026, 10, 10, 19, 0, 0)),
    cookEvent('a', new Date(2026, 9, 1, 19, 0, 0)) // lâu rồi, để tránh ảnh hưởng độ gần đây khi so sánh
  ];

  const result = rankWithHabits(ranked, { now: NOW_EVENING, log });
  const byId = Object.fromEntries(result.map(item => [item.recipe_id, item]));

  assert.ok(byId.a.habit_score > byId.b.habit_score);
});

test('nấu cùng số lần nhưng KHÔNG đúng khung giờ hiện tại thì không được cộng điểm tần suất', () => {
  const ranked = baseRanked();
  // Cùng là 2 lần nấu món A, nhưng vào buổi sáng (khung "sang"), không phải buổi tối (NOW_EVENING)
  const log = [cookEvent('a', new Date(2026, 9, 1, 6, 0, 0)), cookEvent('a', new Date(2026, 9, 5, 6, 0, 0))];

  const result = rankWithHabits(ranked, { now: NOW_EVENING, log });
  const a = result.find(item => item.recipe_id === 'a');

  assert.equal(a.habit_breakdown.cooked_count_in_slot, 0);
});

test('điểm tần suất bão hòa: nấu rất nhiều lần không vượt quá trọng số frequency', () => {
  const ranked = baseRanked([{ recipe_id: 'a', final_score: 60 }]);
  // 50 lần nấu, rải rác nhiều năm trong quá khứ (khác ngày để không bị dedupe bởi logic nào khác)
  const log = Array.from({ length: 50 }, (_, i) => cookEvent('a', new Date(2000 + Math.floor(i / 12), i % 12, 1, 19, 0, 0)));

  const result = rankWithHabits(ranked, { now: NOW_EVENING, log })[0];

  assert.ok(result.habit_score <= DEFAULT_WEIGHTS.frequency + 1e-9);
});

test('công thức bão hòa đúng theo FREQUENCY_SATURATION', () => {
  // count / (count + K) với count = K => đúng 0.5
  const ranked = baseRanked([{ recipe_id: 'a', final_score: 0 }]);
  const log = Array.from({ length: FREQUENCY_SATURATION }, (_, i) =>
    cookEvent('a', new Date(2026, 9, 1 + i * 30, NOW_EVENING.getHours(), 0, 0))
  );

  const [result] = rankWithHabits(ranked, { now: new Date(2026, 11, 31, NOW_EVENING.getHours(), 0, 0), log });

  assert.equal(result.habit_score, round2(DEFAULT_WEIGHTS.frequency * 0.5));
});
function round2(v) { return Math.round(v * 100) / 100; }

// ---------------------------------------------------------------------------
// Độ gần đây (phạt, không phải thưởng)
// ---------------------------------------------------------------------------

test('vừa nấu món này hôm qua thì habit_score bị phạt, thấp hơn món chưa từng nấu', () => {
  const ranked = baseRanked();
  const log = [cookEvent('a', new Date(2026, 10, 23, 19, 0, 0))]; // hôm qua, cùng khung giờ tối nay

  const result = rankWithHabits(ranked, { now: NOW_EVENING, log });
  const byId = Object.fromEntries(result.map(item => [item.recipe_id, item]));

  // Dù được cộng điểm tần suất (vừa nấu => cùng khung giờ), vẫn bị phạt gần đây nặng hơn
  assert.ok(byId.a.habit_score < byId.b.habit_score);
});

test('nấu đã lâu (ngoài RECENCY_WINDOW_DAYS) thì không còn bị phạt gần đây', () => {
  const ranked = baseRanked([{ recipe_id: 'a', final_score: 0 }]);
  const MS_PER_DAY = 24 * 60 * 60 * 1000;
  // Chính xác (RECENCY_WINDOW_DAYS + 5) ngày trước NOW_EVENING, giờ trong ngày giữ nguyên
  // (19h, trùng khung giờ "toi") để không bị lẫn với ảnh hưởng của tần suất khi kiểm tra riêng phạt gần đây
  const longAgo = new Date(NOW_EVENING.getTime() - (RECENCY_WINDOW_DAYS + 5) * MS_PER_DAY);

  const [result] = rankWithHabits(ranked, { now: NOW_EVENING, log: [cookEvent('a', longAgo)] });

  assert.equal(result.habit_breakdown.days_since_last_cooked, RECENCY_WINDOW_DAYS + 5);
  assert.equal(result.habit_score, round2(DEFAULT_WEIGHTS.frequency * (1 / (1 + FREQUENCY_SATURATION))));
  // Không còn bị phạt gần đây (đã ngoài cửa sổ), dù vẫn được cộng điểm tần suất vì trùng khung giờ "toi"
});

test('phạt gần đây giảm dần tuyến tính về 0 khi đến gần RECENCY_WINDOW_DAYS', () => {
  const dayBefore = days => {
    const date = new Date(NOW_EVENING);
    date.setDate(date.getDate() - days);
    date.setHours(3); // khác khung giờ hiện tại, để chỉ đo riêng phạt gần đây
    return date;
  };
  const ranked = baseRanked([{ recipe_id: 'a', final_score: 0 }]);

  const near = rankWithHabits(ranked, { now: NOW_EVENING, log: [cookEvent('a', dayBefore(0))] })[0].habit_score;
  const mid = rankWithHabits(ranked, { now: NOW_EVENING, log: [cookEvent('a', dayBefore(1))] })[0].habit_score;
  const far = rankWithHabits(ranked, { now: NOW_EVENING, log: [cookEvent('a', dayBefore(RECENCY_WINDOW_DAYS))] })[0].habit_score;

  assert.ok(near < mid && mid < far, `phải tăng dần về 0: ${near}, ${mid}, ${far}`);
  assert.equal(far, 0);
});

test('chỉ lần nấu gần nhất quyết định phạt gần đây, không phải lần đầu tiên', () => {
  const ranked = baseRanked([{ recipe_id: 'a', final_score: 0 }]);
  const MS_PER_DAY = 24 * 60 * 60 * 1000;
  const recent = new Date(NOW_EVENING.getTime() - 0.5 * MS_PER_DAY); // nửa ngày trước, rõ ràng là lần gần nhất
  const log = [cookEvent('a', new Date(2026, 0, 1, 3, 0, 0)), cookEvent('a', recent)];

  const [result] = rankWithHabits(ranked, { now: NOW_EVENING, log });

  assert.equal(result.habit_breakdown.days_since_last_cooked, 0.5);
});

// ---------------------------------------------------------------------------
// Độ hợp thời tiết
// ---------------------------------------------------------------------------

test('weatherCategory không truyền (null): không cộng cũng không trừ điểm thời tiết', () => {
  const ranked = baseRanked([{ recipe_id: 'a', final_score: 0 }]);
  const log = [cookEvent('a', new Date(2026, 9, 1, 3, 0, 0), 'mua')];

  const [result] = rankWithHabits(ranked, { now: NOW_EVENING, log, weatherCategory: null });

  assert.equal(result.habit_breakdown.matching_weather, null);
  assert.equal(result.habit_score, 0);
});

test('thời tiết hiện tại trùng với phần lớn các lần nấu trước đây thì được cộng điểm', () => {
  const ranked = baseRanked([{ recipe_id: 'a', final_score: 0 }]);
  const log = [
    cookEvent('a', new Date(2026, 8, 1, 3, 0, 0), 'mua'),
    cookEvent('a', new Date(2026, 8, 5, 3, 0, 0), 'mua'),
    cookEvent('a', new Date(2026, 8, 10, 3, 0, 0), 'nong')
  ];

  const [result] = rankWithHabits(ranked, { now: NOW_EVENING, log, weatherCategory: 'mua' });

  assert.equal(result.habit_breakdown.matching_weather, true);
  assert.equal(result.habit_score, round2(DEFAULT_WEIGHTS.weather * (2 / 3)));
});

test('món chưa từng được ghi nhận thời tiết thì không bị ảnh hưởng bởi tín hiệu thời tiết', () => {
  const ranked = baseRanked([{ recipe_id: 'a', final_score: 0 }]);
  // Có lịch sử nấu nhưng chưa từng ghi weather_category
  const log = [cookEvent('a', new Date(2026, 8, 1, 3, 0, 0))];

  const [result] = rankWithHabits(ranked, { now: NOW_EVENING, log, weatherCategory: 'mua' });

  assert.equal(result.habit_breakdown.matching_weather, null);
});

// ---------------------------------------------------------------------------
// Sắp xếp lại
// ---------------------------------------------------------------------------

test('sắp lại theo combined_score giảm dần', () => {
  const ranked = baseRanked([
    { recipe_id: 'a', final_score: 85 },
    { recipe_id: 'b', final_score: 90 }
  ]);
  // Món a có điểm gốc thấp hơn nhưng hay được nấu đúng khung giờ hiện tại (đã lâu, không còn bị phạt
  // gần đây), đủ để điểm hành vi kéo nó vượt lên trên b
  const log = Array.from({ length: 10 }, (_, i) => cookEvent('a', new Date(2010 + i, 10, 24, 19, 0, 0)));

  const result = rankWithHabits(ranked, { now: NOW_EVENING, log });

  assert.deepEqual(result.map(item => item.recipe_id), ['a', 'b']);
  assert.ok(result[0].combined_score > ranked[1].final_score);
});

test('bằng điểm combined_score thì giữ nguyên thứ tự ban đầu (sort ổn định)', () => {
  const ranked = baseRanked([
    { recipe_id: 'x', final_score: 50 },
    { recipe_id: 'y', final_score: 50 },
    { recipe_id: 'z', final_score: 50 }
  ]);

  const result = rankWithHabits(ranked, { now: NOW_EVENING });

  assert.deepEqual(result.map(item => item.recipe_id), ['x', 'y', 'z']);
});

// ---------------------------------------------------------------------------
// Tùy biến trọng số, đầu vào
// ---------------------------------------------------------------------------

test('weights cho phép ghi đè một phần, phần còn lại dùng mặc định', () => {
  const ranked = baseRanked([{ recipe_id: 'a', final_score: 0 }]);
  const log = [cookEvent('a', new Date(2026, 8, 1, 19, 0, 0))];

  const withZeroFrequency = rankWithHabits(ranked, { now: NOW_EVENING, log, weights: { frequency: 0 } })[0];

  assert.equal(withZeroFrequency.habit_breakdown.cooked_count_in_slot, 1);
  assert.equal(withZeroFrequency.habit_score, 0); // frequency=0 nên không còn phần cộng
});

test('không sửa rankedRecipes hay log đầu vào', () => {
  const ranked = baseRanked();
  const log = [cookEvent('a', new Date(2026, 8, 1, 19, 0, 0), 'mua')];
  const snapshot = structuredClone({ ranked, log });

  rankWithHabits(ranked, { now: NOW_EVENING, log, weatherCategory: 'mua' });

  assert.deepEqual({ ranked, log }, snapshot);
});

test('chấp nhận now và at dạng chuỗi ISO hoặc số mili-giây', () => {
  const ranked = baseRanked([{ recipe_id: 'a', final_score: 0 }]);
  const at = new Date(2026, 8, 1, 19, 0, 0);
  const log = [cookEvent('a', at)];

  const asDate = rankWithHabits(ranked, { now: NOW_EVENING, log });
  const asIsoLog = rankWithHabits(ranked, { now: NOW_EVENING, log: [cookEvent('a', at.toISOString())] });
  const asMsNow = rankWithHabits(ranked, { now: NOW_EVENING.getTime(), log });

  assert.deepEqual(asIsoLog, asDate);
  assert.deepEqual(asMsNow, asDate);
});

test('báo lỗi rõ khi đầu vào không hợp lệ', () => {
  assert.throws(() => rankWithHabits('khong-phai-mang'), TypeError);
  assert.throws(() => rankWithHabits([{ final_score: 1 }]), { name: 'TypeError', message: /recipe_id/ });
  assert.throws(() => rankWithHabits([{ recipe_id: 'a', final_score: 'cao' }]), { name: 'TypeError', message: /final_score/ });
  assert.throws(() => rankWithHabits(baseRanked(), { log: 'khong-phai-mang' }), TypeError);
  assert.throws(() => rankWithHabits(baseRanked(), { now: 'khong-phai-ngay' }), TypeError);
  assert.throws(
    () => rankWithHabits(baseRanked(), { log: [{ type: 'cook', at: new Date() }] }),
    { name: 'TypeError', message: /recipe_id/ }
  );
  assert.throws(
    () => rankWithHabits(baseRanked(), { log: [{ type: 'cook', recipe_id: 'a', at: 'khong-hop-le' }] }),
    TypeError
  );
});

// ---------------------------------------------------------------------------
// Tích hợp với algorithm.js và dữ liệu thật
// ---------------------------------------------------------------------------

test('tích hợp: dùng trực tiếp kết quả của matchAndRankRecipes', () => {
  const recipes = [
    { id: 'rec_a', name: 'A', recipe_type: 'main', base_portion: 1, ingredients_required: [] },
    { id: 'rec_b', name: 'B', recipe_type: 'main', base_portion: 1, ingredients_required: [] }
  ];
  const base = matchAndRankRecipes({}, recipes);

  const result = rankWithHabits(base, { now: NOW_EVENING });

  assert.equal(result.length, 2);
  assert.ok(result.every(item => 'habit_score' in item && 'combined_score' in item));
});

test('dữ liệu thật: với log rỗng, thứ tự recipe_id và final_score giống hệt matchAndRankRecipes', () => {
  const data = JSON.parse(readFileSync(new URL('../data/data.json', import.meta.url), 'utf8'));
  const base = matchAndRankRecipes({}, data.recipes);

  const result = rankWithHabits(base, { now: NOW_EVENING });

  assert.deepEqual(result.map(item => item.recipe_id), base.map(item => item.recipe_id));
  assert.deepEqual(result.map(item => item.final_score), base.map(item => item.final_score));
  assert.deepEqual(result.map(item => item.combined_score), base.map(item => item.final_score));
});

test('báo lỗi khi log có sự kiện cook ở thời điểm tương lai so với now', () => {
  const future = new Date(NOW_EVENING.getTime() + 24 * 60 * 60 * 1000);

  assert.throws(
    () => rankWithHabits(baseRanked(), { now: NOW_EVENING, log: [cookEvent('a', future)] }),
    { name: 'TypeError', message: /tương lai/ }
  );
});


// New block 
// =====================================================================
// rankByContext
// =====================================================================

const NOW_EVENING_CTX = new Date(2026, 10, 25, 21, 43, 0); // 21:43 -> buổi "toi"
const NOW_MORNING_CTX = new Date(2026, 10, 25, 7, 0, 0);   // 07:00 -> buổi "sang"

function makeContextRecipe(id, overrides = {}) {
  return {
    id, name: `Món ${id}`, recipe_type: 'Món mặn', base_portion: 2,
    ingredients_required: [{ ingredient_id: `nl_${id}`, amount: 100 }],
    ...overrides
  };
}

test('rankByContext: tủ trống vẫn trả về món hợp buổi, không trả mảng rỗng', () => {
  const recipes = [makeContextRecipe('a'), makeContextRecipe('b'), makeContextRecipe('c')];

  const result = rankByContext(recipes, {}, { now: NOW_EVENING_CTX });

  assert.equal(result.length, 3);
  assert.ok(result.every(r => r.match_ratio === 0)); // đúng vì tủ trống thật, không phải lỗi
});

test('rankByContext: lọc đúng theo buổi hiện tại, loại món chỉ dành cho buổi khác', () => {
  const recipes = [
    makeContextRecipe('sang_only', { meal_type: ['sang'] }),
    makeContextRecipe('toi_only', { meal_type: ['toi'] }),
    makeContextRecipe('ca_ngay', {}) // không khai meal_type -> hợp mọi buổi
  ];

  const eveningResult = rankByContext(recipes, {}, { now: NOW_EVENING_CTX });
  const morningResult = rankByContext(recipes, {}, { now: NOW_MORNING_CTX });

  assert.deepEqual(eveningResult.map(r => r.recipe_id).sort(), ['ca_ngay', 'toi_only']);
  assert.deepEqual(morningResult.map(r => r.recipe_id).sort(), ['ca_ngay', 'sang_only']);
});

test('rankByContext: không có món nào hợp buổi thì trả mảng rỗng (khác với lỗi lọc match_ratio)', () => {
  const recipes = [makeContextRecipe('a', { meal_type: ['sang'] })];

  assert.deepEqual(rankByContext(recipes, {}, { now: NOW_EVENING_CTX }), []);
});

test('rankByContext: tủ có đủ nguyên liệu thì match_ratio phản ánh đúng, không bị ghi đè về 0', () => {
  const recipe = makeContextRecipe('a');
  const fridge = { nl_a: { amount: 100, remaining_days: 3 } };

  const [result] = rankByContext([recipe], fridge, { now: NOW_EVENING_CTX });

  assert.equal(result.match_ratio, 100);
  assert.equal(result.missing_count, 0);
});

test('rankByContext: món được nấu nhiều lần đúng buổi, đúng thời tiết thì xếp lên đầu dù match_ratio bằng nhau', () => {
  const recipes = [makeContextRecipe('quen_thuoc'), makeContextRecipe('chua_nau_bao_gio')];
  const log = [
    { type: 'cook', recipe_id: 'quen_thuoc', at: new Date(2026, 9, 10, 20, 0, 0), weather_category: 'mat' },
    { type: 'cook', recipe_id: 'quen_thuoc', at: new Date(2026, 9, 17, 20, 0, 0), weather_category: 'mat' }
  ];

  const result = rankByContext(recipes, {}, { now: NOW_EVENING_CTX, weatherCategory: 'mat', log });

  assert.equal(result[0].recipe_id, 'quen_thuoc');
  assert.ok(result[0].combined_score > result[1].combined_score);
});

test('rankByContext: weatherCategory được truyền đúng xuống rankWithHabits (không bị bỏ qua)', () => {
  // Cùng tần suất (1 lần/mỗi món, đã lâu nên không còn bị phạt gần đây) -> chỉ thời tiết tạo khác biệt
  const recipes = [makeContextRecipe('hop_thoi_tiet'), makeContextRecipe('khong_hop_thoi_tiet')];
  const longAgo = new Date(2026, 8, 1, 20, 0, 0);
  const log = [
    { type: 'cook', recipe_id: 'hop_thoi_tiet', at: longAgo, weather_category: 'mat' },
    { type: 'cook', recipe_id: 'khong_hop_thoi_tiet', at: longAgo, weather_category: 'nong' }
  ];

  const result = rankByContext(recipes, {}, { now: NOW_EVENING_CTX, weatherCategory: 'mat', log });
  const byId = Object.fromEntries(result.map(r => [r.recipe_id, r]));

  assert.ok(byId.hop_thoi_tiet.combined_score > byId.khong_hop_thoi_tiet.combined_score);
});

test('rankByContext: truyền matchOptions.servings thì áp dụng đúng cho khẩu phần', () => {
  const recipe = makeContextRecipe('a', { ingredients_required: [{ ingredient_id: 'nl_a', amount: 100 }] });
  const fridge = { nl_a: { amount: 100, remaining_days: 3 } };

  const forOne = rankByContext([recipe], fridge, { now: NOW_EVENING_CTX, matchOptions: { servings: 1 } });
  const forFour = rankByContext([recipe], fridge, { now: NOW_EVENING_CTX, matchOptions: { servings: 4 } });

  assert.equal(forOne[0].match_ratio, 100); // 100g đủ cho 1 người (base_portion=2, cần 50g)
  assert.ok(forFour[0].match_ratio < 100);  // cần 200g cho 4 người, tủ chỉ có 100g
});

test('rankByContext: không sửa recipes hay userFridge đầu vào', () => {
  const recipes = [makeContextRecipe('a')];
  const fridge = { nl_a: { amount: 100, remaining_days: 3 } };
  const snapshot = structuredClone({ recipes, fridge });

  rankByContext(recipes, fridge, { now: NOW_EVENING_CTX, log: [] });

  assert.deepEqual({ recipes, fridge }, snapshot);
});

test('rankByContext: báo lỗi rõ khi đầu vào không hợp lệ', () => {
  assert.throws(() => rankByContext('khong-phai-mang', {}), TypeError);
  assert.throws(() => rankByContext([], null), TypeError);
  assert.throws(() => rankByContext([], {}, { now: 'khong-phai-ngay' }), TypeError);
  assert.throws(
    () => rankByContext([makeContextRecipe('a')], {}, { now: NOW_EVENING_CTX, log: [{ type: 'cook', at: NOW_EVENING_CTX }] }),
    { name: 'TypeError', message: /recipe_id/ }
  );
});