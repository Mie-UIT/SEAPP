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

  // Case C: Tọa độ float quá dài được làm tròn tối đa 6 chữ số thập phân
  const longCoords = { latitude: 10.776912345678, longitude: 106.700987654321 };
  const urlRounded = buildGoogleMapsSearchUrl('Chợ', longCoords, 15);
  assert.equal(
    urlRounded,
    `https://www.google.com/maps/search/${encodeURIComponent('Chợ')}/@10.776912,106.700988,15z`
  );

  // Case D: Tọa độ NaN / Infinity không hợp lệ -> fallback về URL không có tọa độ
  const invalidCoords = { latitude: NaN, longitude: 106.7009 };
  const urlInvalid = buildGoogleMapsSearchUrl('Siêu thị', invalidCoords);
  assert.ok(urlInvalid.startsWith('https://www.google.com/maps/search/?api=1&query='));
});

test('3. Kiểm tra hàm getStoreSearchUrl cho các loại điểm bán', () => {
  const coords = { latitude: 10.8700, longitude: 106.8030 }; // Khu ĐHQG Thủ Đức

  // Bách Hóa Xanh
  const bhxUrl = getStoreSearchUrl('BACH_HOA_XANH', coords);
  assert.ok(bhxUrl.includes(encodeURIComponent('Bách Hóa Xanh')));
  assert.ok(bhxUrl.includes('@10.87,106.803,15z'));

  // Chợ dân sinh (cả chữ thường lẫn chữ hoa)
  const marketUrl = getStoreSearchUrl('MARKET', coords);
  assert.ok(marketUrl.includes(encodeURIComponent('Chợ')));
  const marketLowerUrl = getStoreSearchUrl('market', coords);
  assert.equal(marketLowerUrl, marketUrl);

  // Siêu thị
  const superUrl = getStoreSearchUrl('SUPERMARKET', coords);
  assert.ok(superUrl.includes(encodeURIComponent('Siêu thị')));

  // Giá trị null hoặc loại không tồn tại -> fallback về Bách Hóa Xanh
  assert.equal(getStoreSearchUrl(null, coords), bhxUrl);
  assert.equal(getStoreSearchUrl('UNKNOWN_STORE', coords), bhxUrl);
});

test('4. Tra cứu thông tin nguyên liệu còn thiếu và định dạng danh sách mua sắm', () => {
  const mockIngredients = [
    { id: 'ing_001', name: 'Thịt ba chỉ', category: 'Thịt & Hải sản', default_unit: 'g' },
    { id: 'ing_002', name: 'Trứng gà', category: 'Trứng & Đậu', default_unit: 'quả' },
    { id: 'ing_003', name: 'Cà chua', category: 'Rau củ quả', default_unit: 'g' }
  ];

  const missingIds = ['ing_002', 'ing_003'];
  const resolved = resolveMissingIngredients(missingIds, mockIngredients);

  assert.equal(resolved.length, 2);
  assert.equal(resolved[0].name, 'Trứng gà');
  assert.equal(resolved[0].unit, 'quả');
  assert.equal(resolved[1].name, 'Cà chua');
  assert.equal(resolved[1].unit, 'g');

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

