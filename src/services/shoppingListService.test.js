import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getShoppingList,
  addShoppingItem,
  addMissingIngredientsFromRecipe,
  replaceWeeklyItems,
  togglePurchased,
  removeShoppingItem,
  clearPurchasedItems,
  clearAllShoppingItems,
  getShoppingSummaryText,
  getStoreUrlForShopping
} from './shoppingListService.js';
import { clearFridge } from './fridgeService.js';
import { getFridgeItems } from './storageService.js';

test('1. Thêm mặt hàng vào danh sách đi chợ và tự động gộp số lượng', () => {
  clearAllShoppingItems();

  const item1 = addShoppingItem({
    ingredient_id: 'ing_025',
    name: 'Trứng gà',
    amount: 2,
    unit: 'quả',
    category: 'Trứng & Đậu',
    recipe_source: 'Canh cà chua trứng'
  });

  assert.ok(item1.id);
  assert.equal(item1.amount, 2);
  assert.equal(getShoppingList().length, 1);

  // Thêm tiếp cùng loại trứng gà -> Gộp số lượng thành 2 + 3 = 5
  const item2 = addShoppingItem({
    ingredient_id: 'ing_025',
    name: 'Trứng gà',
    amount: 3,
    unit: 'quả',
    recipe_source: 'Trứng chiên'
  });

  const list = getShoppingList();
  assert.equal(list.length, 1, 'Cùng 1 nguyên liệu chưa mua phải gộp lại thành 1 dòng');
  assert.equal(list[0].amount, 5);
  assert.ok(list[0].recipe_source.includes('Canh cà chua trứng'));
  assert.ok(list[0].recipe_source.includes('Trứng chiên'));
});

test('2. Tự động thêm nguyên liệu thiếu từ Recipe (addMissingIngredientsFromRecipe)', () => {
  clearAllShoppingItems();

  const mockRecipe = {
    id: 'rec_047',
    name: 'Canh cà chua trứng mây',
    missing_ingredients: ['ing_012', 'ing_003'],
    ingredients_required: [
      { ingredient_id: 'ing_025', amount: 2 },
      { ingredient_id: 'ing_012', amount: 150 },
      { ingredient_id: 'ing_003', amount: 1 }
    ]
  };

  const mockCatalog = [
    { id: 'ing_012', name: 'Cà chua', default_unit: 'g', category: 'Rau củ' },
    { id: 'ing_003', name: 'Hành tím', default_unit: 'củ', category: 'Rau củ' }
  ];

  const added = addMissingIngredientsFromRecipe(mockRecipe, mockCatalog);
  assert.equal(added.length, 2);

  const list = getShoppingList();
  assert.equal(list.length, 2);

  const tomato = list.find(it => it.ingredient_id === 'ing_012');
  assert.ok(tomato);
  assert.equal(tomato.name, 'Cà chua');
  assert.equal(tomato.amount, 150);
  assert.equal(tomato.unit, 'g');

  const onion = list.find(it => it.ingredient_id === 'ing_003');
  assert.ok(onion);
  assert.equal(onion.name, 'Hành tím');
  assert.equal(onion.amount, 1);
});

test('3. Đánh dấu đã mua (togglePurchased) và dọn dẹp các món đã mua (clearPurchasedItems)', () => {
  const list = getShoppingList();
  assert.ok(list.length >= 2);

  const targetId = list[0].id;
  assert.equal(list[0].purchased, false);

  // Đánh dấu đã mua
  const isBought = togglePurchased(targetId);
  assert.equal(isBought, true);
  assert.equal(getShoppingList().find(it => it.id === targetId).purchased, true);

  // Dọn dẹp các món đã mua
  const removedCount = clearPurchasedItems();
  assert.equal(removedCount, 1);
  assert.equal(getShoppingList().some(it => it.id === targetId), false);
});

test('4. Tạo chuỗi tóm tắt đi chợ và liên kết vị trí Google Maps', () => {
  clearAllShoppingItems();
  addShoppingItem({ name: 'Thịt bò', amount: 200, unit: 'g' });
  addShoppingItem({ name: 'Giá đỗ', amount: 250, unit: 'g' });

  const summary = getShoppingSummaryText();
  assert.ok(summary.includes('Cần mua 2 nguyên liệu'));
  assert.ok(summary.includes('Thịt bò (200 g)'));
  assert.ok(summary.includes('Giá đỗ (250 g)'));

  // Kiểm tra tích hợp Google Maps với vị trí GPS
  const coords = { latitude: 10.7626, longitude: 106.6602 };
  const bhxUrl = getStoreUrlForShopping('BACH_HOA_XANH', coords);
  assert.ok(bhxUrl.includes('google.com/maps/search/'));
  assert.ok(bhxUrl.includes(encodeURIComponent('Bách Hóa Xanh')));
  assert.ok(bhxUrl.includes('@10.7626,106.6602,15z'));

  clearAllShoppingItems();
  assert.equal(getShoppingSummaryText(), 'Giỏ đi chợ trống. Bạn đã có đủ nguyên liệu!');
});


test('5. Trừ lượng nguyên liệu đang có trong tủ lạnh khi thêm món thiếu (tránh mua dư)', () => {
  clearAllShoppingItems();

  // Case A: Truyền fridgeMap (Map) khi missing_ingredients là mảng ID chuỗi
  const recipe1 = {
    id: 'rec_002',
    name: 'Gà kho gừng',
    missing_ingredients: ['ing_010'],
    ingredients_required: [{ ingredient_id: 'ing_010', amount: 300 }]
  };
  const catalog = [{ id: 'ing_010', name: 'Thịt gà', default_unit: 'g', category: 'Thịt' }];
  const fridgeMap = new Map([['ing_010', { amount: 200 }]]);

  const added1 = addMissingIngredientsFromRecipe(recipe1, catalog, fridgeMap);
  assert.equal(added1.length, 1);
  assert.equal(added1[0].amount, 100); // 300 - 200 = 100g

  // Case B: Định dạng mới từ algorithm.js [{ ingredient_id, missing_amount }]
  clearAllShoppingItems();
  const recipe2 = {
    recipe_id: 'rec_003',
    recipe_name: 'Canh rau',
    missing_ingredients: [{ ingredient_id: 'ing_010', missing_amount: 120 }]
  };
  const added2 = addMissingIngredientsFromRecipe(recipe2, catalog);
  assert.equal(added2[0].amount, 120);
});

test('6. Không gộp khi khác đơn vị (unit) và mã hóa HTML chống XSS trong addShoppingItem', () => {
  clearAllShoppingItems();

  // Khác đơn vị -> tách thành 2 dòng riêng
  addShoppingItem({ name: 'Rau muống', amount: 2, unit: 'bó' });
  addShoppingItem({ name: 'Rau muống', amount: 500, unit: 'g' });

  const list = getShoppingList();
  assert.equal(list.length, 2);
  assert.equal(list[0].unit, 'bó');
  assert.equal(list[0].amount, 2);
  assert.equal(list[1].unit, 'g');
  assert.equal(list[1].amount, 500);

  // Tự động suy luận đơn vị khi không truyền unit (rau cải thìa -> bó, sữa tươi -> ml)
  const autoCaiThia = addShoppingItem({ name: 'Rau cải thìa', amount: 2 });
  assert.equal(autoCaiThia.unit, 'bó');
  const autoSua = addShoppingItem({ name: 'Sữa tươi', amount: 500 });
  assert.equal(autoSua.unit, 'ml');

  // Chống XSS khi nhập chuỗi chứa thẻ script
  const xssItem = addShoppingItem({ name: `<script>alert("hack")</script>`, amount: 1, unit: 'gói' });
  assert.equal(xssItem.name.includes('<script>'), false);
  assert.equal(xssItem.name, '&lt;script&gt;alert(&quot;hack&quot;)&lt;/script&gt;');
  clearAllShoppingItems();
});

test('7. replaceWeeklyItems tránh nhân đôi khi tính lại kế hoạch tuần và togglePurchased tự thêm vào tủ lạnh', () => {
  clearAllShoppingItems();
  clearFridge();

  replaceWeeklyItems('Kế hoạch tuần', [
    { ingredient_id: 'ing_001', name: 'Thịt ba chỉ', amount: 300, unit: 'g' }
  ]);
  // Tính lại lần 2 -> thay thế chứ không nhân đôi thành 600g
  replaceWeeklyItems('Kế hoạch tuần', [
    { ingredient_id: 'ing_001', name: 'Thịt ba chỉ', amount: 300, unit: 'g' },
    { ingredient_id: 'ing_002', name: 'Trứng gà', amount: 4, unit: 'quả' }
  ]);

  const list = getShoppingList();
  assert.equal(list.length, 2);
  assert.equal(list.find(it => it.ingredient_id === 'ing_001').amount, 300);

  // Đánh dấu đã mua -> tự động thêm vào tủ lạnh
  const bought = togglePurchased(list[0].id);
  assert.equal(bought, true);
  const fridgeItems = getFridgeItems();
  assert.equal(fridgeItems.length, 1);
  assert.equal(fridgeItems[0].ingredient_id, 'ing_001');

  clearFridge();
  clearAllShoppingItems();
});
