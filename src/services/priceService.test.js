import test from 'node:test';
import assert from 'node:assert/strict';
import {
  estimateValue,
  hasPrice,
  getPriceEntry,
  setPricesCatalog
} from './priceService.js';

test('1. Ước tính giá trị nguyên liệu từ prices.json và quy đổi đơn vị', () => {
  setPricesCatalog(null);
  assert.equal(hasPrice('ing_001'), true);
  const entry = getPriceEntry('ing_001');
  assert.ok(entry && Number.isFinite(entry.price_per_unit));

  const val100g = estimateValue('ing_001', 100);
  assert.equal(val100g, Math.round(100 * entry.price_per_unit * 100) / 100);

  // Quy đổi 0.5 kg = 500 g khi default_unit là g
  const valHalfKg = estimateValue('ing_001', 0.5, 'kg', [{ id: 'ing_001', name: entry.name, default_unit: 'g' }]);
  assert.equal(valHalfKg, Math.round(500 * entry.price_per_unit * 100) / 100);
});

test('2. Thiếu giá trong prices.json hoặc đầu vào không hợp lệ trả về null', () => {
  assert.equal(hasPrice('ing_khong_ton_tai'), false);
  assert.equal(estimateValue('ing_khong_ton_tai', 100), null);
  assert.equal(estimateValue('', 100), null);
  assert.equal(estimateValue('ing_001', -10), null);
});
