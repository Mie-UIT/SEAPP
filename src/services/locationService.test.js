import test from 'node:test';
import assert from 'node:assert/strict';
import {
  STORE_PRESETS,
  isGeolocationSupported,
  buildGoogleMapsSearchUrl,
  getStoreSearchUrl,
  resolveMissingIngredients,
  formatShoppingListText
} from './locationService.js';

test('1. Kiểm tra cấu hình Preset cửa hàng và chợ (STORE_PRESETS)', () => {
  assert.ok(STORE_PRESETS.BACH_HOA_XANH, 'Phải có preset Bách Hóa Xanh');
  assert.equal(STORE_PRESETS.BACH_HOA_XANH.query, 'Bách Hóa Xanh');

  assert.ok(STORE_PRESETS.MARKET, 'Phải có preset Chợ dân sinh');
  assert.equal(STORE_PRESETS.MARKET.query, 'Chợ');

  assert.ok(STORE_PRESETS.SUPERMARKET, 'Phải có preset Siêu thị');
  assert.equal(STORE_PRESETS.SUPERMARKET.query, 'Siêu thị');
});

test('2. Kiểm tra hàm tạo URL Google Maps có và không có tọa độ GPS', () => {
  // Case A: Không có tọa độ (Fallback chung)
  const urlWithoutCoords = buildGoogleMapsSearchUrl('Bách Hóa Xanh');
  assert.ok(urlWithoutCoords.startsWith('https://www.google.com/maps/search/?api=1&query='));
  assert.ok(urlWithoutCoords.includes(encodeURIComponent('Bách Hóa Xanh')));

  // Case B: Có tọa độ GPS (Định vị chính xác quanh người dùng)
  const coords = { latitude: 10.7769, longitude: 106.7009 };
  const urlWithCoords = buildGoogleMapsSearchUrl('Bách Hóa Xanh', coords, 15);
  assert.equal(
    urlWithCoords,
    `https://www.google.com/maps/search/${encodeURIComponent('Bách Hóa Xanh')}/@10.7769,106.7009,15z`
  );
});

test('3. Kiểm tra hàm getStoreSearchUrl cho các loại điểm bán', () => {
  const coords = { latitude: 10.8700, longitude: 106.8030 }; // Khu ĐHQG Thủ Đức

  // Bách Hóa Xanh
  const bhxUrl = getStoreSearchUrl('BACH_HOA_XANH', coords);
  assert.ok(bhxUrl.includes(encodeURIComponent('Bách Hóa Xanh')));
  assert.ok(bhxUrl.includes('@10.87,106.803,15z'));

  // Chợ dân sinh
  const marketUrl = getStoreSearchUrl('MARKET', coords);
  assert.ok(marketUrl.includes(encodeURIComponent('Chợ')));

  // Siêu thị
  const superUrl = getStoreSearchUrl('SUPERMARKET', coords);
  assert.ok(superUrl.includes(encodeURIComponent('Siêu thị')));
});

test('4. Tra cứu thông tin nguyên liệu còn thiếu và định dạng danh sách mua sắm', () => {
  const mockIngredients = [
    { id: 'ing_001', name: 'Thịt ba chỉ', category: 'Thịt & Hải sản', unit: 'g' },
    { id: 'ing_002', name: 'Trứng gà', category: 'Trứng & Đậu', unit: 'quả' },
    { id: 'ing_003', name: 'Cà chua', category: 'Rau củ quả', unit: 'g' }
  ];

  const missingIds = ['ing_002', 'ing_003'];
  const resolved = resolveMissingIngredients(missingIds, mockIngredients);

  assert.equal(resolved.length, 2);
  assert.equal(resolved[0].name, 'Trứng gà');
  assert.equal(resolved[0].unit, 'quả');
  assert.equal(resolved[1].name, 'Cà chua');

  // Format chuỗi danh sách đi chợ
  const shoppingText = formatShoppingListText(resolved);
  assert.equal(shoppingText, 'Trứng gà, Cà chua');

  // Trường hợp không có nguyên liệu thiếu
  assert.equal(formatShoppingListText([]), 'Không có nguyên liệu nào cần mua thêm.');
});

test('5. Kiểm tra an toàn môi trường không có Geolocation (Node.js test runtime)', () => {
  // Trong môi trường Node test runner, navigator.geolocation mặc định không có
  const isSupported = isGeolocationSupported();
  assert.equal(typeof isSupported, 'boolean');
});

