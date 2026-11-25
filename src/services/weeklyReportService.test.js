import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWeeklyReport,
  closeWeekIfNeeded,
  getReportHistory,
  computeStreak,
  clearReportHistory
} from './weeklyReportService.js';
import {
  clearActivityLogs,
  logAddEvent,
  logUseEvent,
  logCookEvent
} from './activityLogService.js';
import { setPricesCatalog } from './priceService.js';

const MOCK_CATALOG = [
  { id: 'ing_a', name: 'Cải thìa', default_unit: 'g', conversions: { bó: 300, g: 1, kg: 1000 } },
  { id: 'ing_b', name: 'Thịt bò', default_unit: 'g', conversions: { g: 1, kg: 1000 } },
  { id: 'ing_c', name: 'Trứng gà', default_unit: 'quả' },
  { id: 'ing_no_price', name: 'Gia vị lạ', default_unit: 'g' }
];

test('1. Quy đổi đơn vị trước khi tính tỷ lệ và chuyển toàn tuần về V=1 nếu có lô thiếu giá', () => {
  setPricesCatalog({
    items: {
      ing_a: { name: 'Cải thìa', unit: 'g', price_per_unit: 100 },
      ing_b: { name: 'Thịt bò', unit: 'g', price_per_unit: 300 },
      ing_c: { name: 'Trứng gà', unit: 'quả', price_per_unit: 3500 }
    }
  });

  // Trường hợp có đủ giá: dùng trọng số giá trị
  const logsPriced = [
    { type: 'add', lot_id: 'l1', ingredient_id: 'ing_a', amount: 1, unit: 'bó', expiry_date: '18-11-2026', timestamp: '2026-11-16T08:00:00Z' }, // 300g * 100 = 30,000
    { type: 'use', lot_id: 'l1', ingredient_id: 'ing_a', amount: 150, unit: 'g', timestamp: '2026-11-17T08:00:00Z' }, // ratio = 0.5
    { type: 'add', lot_id: 'l2', ingredient_id: 'ing_b', amount: 200, unit: 'g', expiry_date: '19-11-2026', timestamp: '2026-11-16T08:00:00Z' }, // 200g * 300 = 60,000
    { type: 'use', lot_id: 'l2', ingredient_id: 'ing_b', amount: 200, unit: 'g', timestamp: '2026-11-18T08:00:00Z' }, // ratio = 1.0
    { type: 'add', lot_id: 'l3', ingredient_id: 'ing_c', amount: 2, unit: 'quả', expiry_date: '20-11-2026', timestamp: '2026-11-16T08:00:00Z' }, // 2 * 3500 = 7,000
    { type: 'use', lot_id: 'l3', ingredient_id: 'ing_c', amount: 2, unit: 'quả', timestamp: '2026-11-19T08:00:00Z' }, // ratio = 1.0
    { type: 'cook', recipe_id: 'rec_01', from_suggestion: true, urgent_ingredient_ids: ['ing_b'], timestamp: '2026-11-18T12:00:00Z' }
  ];

  const reportPriced = buildWeeklyReport(new Date('2026-11-18T10:00:00'), {
    catalog: MOCK_CATALOG,
    logs: logsPriced
  });

  assert.equal(reportPriced.weight_mode, 'value');
  assert.equal(reportPriced.total_lots, 3);
  const expectedRate = (0.5 * 30000 + 1 * 60000 + 1 * 7000) / (30000 + 60000 + 7000);
  assert.ok(Math.abs(reportPriced.rescue_rate - expectedRate) < 1e-6);
  assert.equal(reportPriced.passed_threshold, true);
  assert.equal(reportPriced.saved_by_suggestion.cook_count, 1);
  assert.equal(reportPriced.saved_by_suggestion.lots_count, 1);

  // Trường hợp có 1 lô thiếu giá -> toàn bộ lô trong tuần chuyển sang V = 1
  const logsMissingPrice = [
    ...logsPriced,
    { type: 'add', lot_id: 'l4', ingredient_id: 'ing_no_price', amount: 100, unit: 'g', expiry_date: '21-11-2026', timestamp: '2026-11-16T08:00:00Z' }
  ];
  const reportEqual = buildWeeklyReport(new Date('2026-11-18T10:00:00'), {
    catalog: MOCK_CATALOG,
    logs: logsMissingPrice
  });
  assert.equal(reportEqual.weight_mode, 'equal');
  // 4 lô với ratio 0.5, 1, 1, 0 -> trung bình 2.5 / 4 = 0.625
  assert.ok(Math.abs(reportEqual.rescue_rate - 0.625) < 1e-6);
  assert.equal(reportEqual.passed_threshold, false);

  setPricesCatalog(null);
});

test('2. Chốt tuần vào thứ Ba (ân hạn thứ Hai) và lưu lịch sử', () => {
  clearReportHistory();
  clearActivityLogs();

  logAddEvent({ lot_id: 'lot_m1', ingredient_id: 'ing_a', amount: 300, unit: 'g', expiry_date: '15-11-2026', timestamp: '2026-11-12T09:00:00' });
  logUseEvent({ lot_id: 'lot_m1', ingredient_id: 'ing_a', amount: 300, unit: 'g', timestamp: '2026-11-14T09:00:00' });
  logCookEvent({ recipe_id: 'rec_01', from_suggestion: false, urgent_ingredient_ids: [], timestamp: '2026-11-14T10:00:00' });

  // Thứ Hai 16-11-2026 -> chưa chốt (còn ân hạn)
  const mondayAttempt = closeWeekIfNeeded(new Date('2026-11-16T09:00:00'), { catalog: MOCK_CATALOG });
  assert.equal(mondayAttempt, null);

  // Thứ Ba 17-11-2026 -> chốt tuần 09-11-2026 .. 15-11-2026
  const tuesdayClose = closeWeekIfNeeded(new Date('2026-11-17T08:00:00'), { catalog: MOCK_CATALOG });
  assert.ok(tuesdayClose);
  assert.equal(tuesdayClose.week_start, '2026-11-09');
  assert.equal(tuesdayClose.total_lots, 1);

  // Gọi lại lần nữa cùng tuần -> không chốt trùng
  const duplicateClose = closeWeekIfNeeded(new Date('2026-11-18T08:00:00'), { catalog: MOCK_CATALOG });
  assert.equal(duplicateClose, null);
  assert.equal(getReportHistory(5).length, 1);
});

test('3. Tính chuỗi 4 trạng thái (Tuần xanh, Tuần đỏ + Bảo lưu 1 lần/tháng, Tuần nghỉ, Tạm dừng) và so sánh trước làm tròn', () => {
  const history = [
    { week_start: '2026-10-05', total_lots: 4, rescue_rate: 0.85 },  // green -> 1
    { week_start: '2026-10-12', total_lots: 3, rescue_rate: 0.7996 }, // red (< 0.8 dù làm tròn 80.0%) -> dùng Bảo lưu tháng 10 -> giữ 1
    { week_start: '2026-10-19', total_lots: 3, rescue_rate: 0.80 },  // green -> 2
    { week_start: '2026-10-26', total_lots: 5, rescue_rate: 0.50 },  // red lần 2 trong tháng 10 -> hết Bảo lưu -> về 0
    { week_start: '2026-11-02', total_lots: 4, rescue_rate: 0.90 },  // green -> 1
    { week_start: '2026-11-09', total_lots: 2, rescue_rate: 0.0 },   // rest -> giữ 1
    { week_start: '2026-11-16', total_lots: 1, rescue_rate: 0.0 },   // rest -> giữ 1
    { week_start: '2026-11-23', total_lots: 0, rescue_rate: 0.0 }    // rest lần 3 liên tiếp -> paused, vẫn giữ 1
  ];

  const streak = computeStreak(history);
  assert.equal(streak.current_streak, 1);
  assert.equal(streak.best_streak, 2);
  assert.equal(streak.status, 'paused');
  assert.equal(streak.consecutive_rest_weeks, 3);
  assert.deepEqual(streak.freeze_used_months, ['2026-10']);
  assert.equal(streak.timeline[1].status, 'red');
  assert.equal(streak.timeline[1].freeze_used, true);
  assert.equal(streak.timeline[3].freeze_used, false);
  assert.equal(streak.timeline[3].streak_after, 0);
});
