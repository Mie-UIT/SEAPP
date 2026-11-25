import test from 'node:test';
import assert from 'node:assert/strict';

import { SLOTS, SLOT_HOUR_RANGES, getMealSlot } from './timeUtils.js';

test('getMealSlot: phân loại đúng khung giờ ở biên và giữa khung', () => {
  const cases = [
    [0, 'sang'], [6, 'sang'], [9, 'sang'],
    [10, 'trua'], [12, 'trua'], [14, 'trua'],
    [15, 'toi'], [19, 'toi'], [23, 'toi']
  ];

  for (const [hour, expected] of cases) {
    assert.equal(getMealSlot(new Date(2026, 10, 24, hour, 0, 0)), expected, `giờ ${hour} phải là "${expected}"`);
  }
});

test('getMealSlot: phút và giây trong giờ không ảnh hưởng tới khung giờ', () => {
  assert.equal(getMealSlot(new Date(2026, 10, 24, 9, 59, 59)), 'sang');
  assert.equal(getMealSlot(new Date(2026, 10, 24, 10, 0, 1)), 'trua');
});

test('getMealSlot: mọi giờ trong ngày đều rơi vào đúng một khung (phủ đủ 24 giờ)', () => {
  for (let hour = 0; hour < 24; hour++) {
    const slot = getMealSlot(new Date(2026, 10, 24, hour, 0, 0));
    assert.ok(SLOTS.includes(slot), `giờ ${hour} không khớp khung giờ nào`);
  }
});

test('getMealSlot: chấp nhận chuỗi ISO và số mili-giây, cho kết quả giống Date', () => {
  const asDate = new Date(2026, 10, 24, 19, 0, 0);

  assert.equal(getMealSlot(asDate.toISOString()), getMealSlot(asDate));
  assert.equal(getMealSlot(asDate.getTime()), getMealSlot(asDate));
});

test('getMealSlot: báo lỗi rõ khi đầu vào không hợp lệ', () => {
  assert.throws(() => getMealSlot('khong-phai-ngay'), TypeError);
  assert.throws(() => getMealSlot(new Date('invalid')), TypeError);
  assert.throws(() => getMealSlot(null), TypeError);
  assert.throws(() => getMealSlot(undefined), TypeError);
});

test('SLOT_HOUR_RANGES: các khung nối tiếp nhau, không chồng lấn, không bỏ sót giờ nào', () => {
  const sorted = [...SLOT_HOUR_RANGES].sort((a, b) => a.from - b.from);

  assert.equal(sorted[0].from, 0);
  assert.equal(sorted[sorted.length - 1].to, 23);
  for (let i = 0; i < sorted.length - 1; i++) {
    assert.equal(sorted[i].to + 1, sorted[i + 1].from, `có khoảng trống hoặc chồng lấn giữa ${sorted[i].slot} và ${sorted[i + 1].slot}`);
  }
});
