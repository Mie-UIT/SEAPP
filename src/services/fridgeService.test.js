import test from "node:test";
import assert from "node:assert/strict";

import {
  formatDate,
  calculateExpiryDate,
  getRemainingDays,
  evaluateExpiryByDate,
} from "../utils/dateUtils.js";
import {
  loadStaticData,
  getFridgeItems,
  saveFridgeItems,
} from "./storageService.js";
import {
  addFridgeItem,
  updateFridgeItem,
  deleteFridgeItem,
  clearFridge,
  listFridgeItems,
  getLeftoverItems,
  getRawIngredientItems,
  getFridgeGroupedByStatus,
  toUserFridgeMap,
  calculateItemNutrition,
  inferDefaultUnit,
  getAllowedUnitsForIngredient,
  normalizeAmountByUnit,
  deductFridgeIngredients,
} from "./fridgeService.js";
import { getSupportedUnits } from "./unitService.js";

test("1. Cấu hình lưu trữ LocalStorage (storageService): đọc data.json và lưu/đọc kho thực phẩm", async () => {
  clearFridge();
  const data = await loadStaticData();
  assert.ok(Array.isArray(data.ingredients));
  assert.ok(data.ingredients.length > 0, "Danh sách nguyên liệu không được rỗng");
  const ids = data.ingredients.map((item) => item.id);
  assert.equal(new Set(ids).size, ids.length, "ID nguyên liệu không được trùng lặp");

  saveFridgeItems([{ item_id: "test_1", name: "Rau ngót", amount: 200 }]);
  const stored = getFridgeItems();
  assert.equal(stored.length, 1);
  assert.equal(stored[0].name, "Rau ngót");
  clearFridge();
});

test("2. Tự động so sánh ngày hết hạn (DD-MM-YYYY) và gán nhãn màu Đỏ / Vàng / Xanh", () => {
  assert.equal(formatDate("10-11-2026"), "10-11-2026");
  assert.equal(formatDate("2026-11-10"), "10-11-2026");
  assert.equal(calculateExpiryDate("10-11-2026", 7), "17-11-2026");
  assert.equal(calculateExpiryDate("28-11-2026", 7), "05-12-2026");
  assert.equal(getRemainingDays("05-12-2026", "28-11-2026"), 7);

  // Nhãn Đỏ (remaining_days <= 2)
  const redCheck = evaluateExpiryByDate("12-11-2026", "10-11-2026", false);
  assert.equal(redCheck.remaining_days, 2);
  assert.equal(redCheck.status, "danger");
  assert.equal(redCheck.color_label, "Đỏ");

  // Nhãn Vàng (3 <= remaining_days <= 5)
  const yellowCheck = evaluateExpiryByDate("14-11-2026", "10-11-2026", false);
  assert.equal(yellowCheck.remaining_days, 4);
  assert.equal(yellowCheck.status, "warning");
  assert.equal(yellowCheck.color_label, "Vàng");

  // Nhãn Xanh (remaining_days > 5)
  const greenCheck = evaluateExpiryByDate("20-11-2026", "10-11-2026", false);
  assert.equal(greenCheck.remaining_days, 10);
  assert.equal(greenCheck.status, "safe");
  assert.equal(greenCheck.color_label, "Xanh");
});

test("3. Logic Thêm / Sửa / Xóa thực phẩm vào kho dựa trên data.json", async () => {
  clearFridge();
  const { ingredients } = await loadStaticData();
  const refDate = "10-11-2026";

  // Thêm Rau ngót (ing_001: safe_days = 7 -> 17-11-2026, nhãn Xanh)
  const added = addFridgeItem(
    {
      ingredient_id: "ing_001",
      amount: 300,
      added_date: "10-11-2026",
    },
    ingredients,
    refDate,
  );

  assert.equal(added.name, "Rau ngót");
  assert.equal(added.category, "Rau củ");
  assert.equal(added.unit, "g");
  assert.equal(added.added_date, "10-11-2026");
  assert.equal(added.expiry_date, "17-11-2026");
  assert.equal(added.remaining_days, 7);
  assert.equal(added.color_label, "Xanh");
  assert.deepEqual(added.base_nutrition, {
    calories: 0.35,
    protein: 0.05,
    fat: 0,
    carbs: 0.06,
  });
  assert.deepEqual(added.total_nutrition, {
    calories: 105,
    protein: 15,
    fat: 0,
    carbs: 18,
  });

  // Sửa số lượng và cập nhật ngày hết hạn còn 2 ngày ('12-11-2026') -> tự động đổi sang nhãn Đỏ và cập nhật dinh dưỡng
  const updated = updateFridgeItem(
    added.item_id,
    {
      amount: 500,
      expiry_date: "12-11-2026",
    },
    ingredients,
    refDate,
  );

  assert.equal(updated.amount, 500);
  assert.equal(updated.expiry_date, "12-11-2026");
  assert.equal(updated.remaining_days, 2);
  assert.equal(updated.status, "danger");
  assert.equal(updated.color_label, "Đỏ");
  assert.deepEqual(updated.total_nutrition, {
    calories: 175,
    protein: 25,
    fat: 0,
    carbs: 30,
  });

  // Xóa thực phẩm
  const deleted = deleteFridgeItem(added.item_id);
  assert.equal(deleted, true);
  assert.equal(listFridgeItems(refDate).length, 0);
});

test("4. Phân loại Đồ ăn thừa (Leftovers) chỉ cảnh báo hạn dùng", async () => {
  clearFridge();
  const { ingredients } = await loadStaticData();
  const refDate = "10-11-2026";

  // Thêm 2 nguyên liệu thô
  addFridgeItem(
    { ingredient_id: "ing_001", amount: 300, added_date: "10-11-2026" },
    ingredients,
    refDate,
  );
  addFridgeItem(
    { ingredient_id: "ing_002", amount: 150, added_date: "10-11-2026" },
    ingredients,
    refDate,
  );

  // Thêm 1 món Đồ ăn thừa (Leftover)
  const leftover = addFridgeItem(
    {
      name: "Thịt kho tàu còn dư",
      amount: 1,
      unit: "hộp",
      added_date: "10-11-2026",
      is_leftover: true,
    },
    ingredients,
    refDate,
  );

  assert.equal(leftover.category, "Đồ ăn thừa");
  assert.equal(leftover.is_leftover, true);
  assert.equal(leftover.warning_only, true);
  assert.equal(leftover.status, "danger");
  assert.equal(leftover.color_label, "Đỏ");

  // Tách riêng Đồ ăn thừa và Nguyên liệu thô
  assert.equal(getLeftoverItems(refDate).length, 1);
  assert.equal(getRawIngredientItems(refDate).length, 2);

  // Phân nhóm theo trạng thái
  const grouped = getFridgeGroupedByStatus(refDate);
  assert.equal(grouped.total, 3);
  assert.equal(grouped.leftovers.length, 1);
  assert.equal(grouped.danger.length, 1);
  assert.equal(grouped.warning.length, 1);
  assert.equal(grouped.safe.length, 1);

  // toUserFridgeMap chỉ xuất nguyên liệu thô, loại bỏ Đồ ăn thừa (vì Đồ ăn thừa chỉ cảnh báo hạn dùng)
  const rawMap = toUserFridgeMap(undefined, refDate);
  assert.deepEqual(Object.keys(rawMap).sort(), ["ing_001", "ing_002"]);
});


test('5. Chuyển Nguyên liệu thô -> Đồ ăn thừa: đồng bộ category và ép hạn dùng tối đa 2 ngày', async () => {
  clearFridge();
  const { ingredients } = await loadStaticData();
  const refDate = '10-11-2026';

  // Rau ngót (safe_days = 7) -> hạn 17-11-2026
  const raw = addFridgeItem({ ingredient_id: 'ing_001', amount: 300, added_date: '10-11-2026' }, ingredients, refDate);
  assert.equal(raw.expiry_date, '17-11-2026');

  const leftover = updateFridgeItem(raw.item_id, { is_leftover: true }, ingredients, refDate);

  assert.equal(leftover.is_leftover, true);
  assert.equal(leftover.warning_only, true);
  assert.equal(leftover.category, 'Đồ ăn thừa');
  assert.equal(leftover.ingredient_id, 'ing_001');
  assert.equal(leftover.expiry_date, '12-11-2026'); // refDate + min(2, 7)
  assert.equal(leftover.remaining_days, 2);
  assert.equal(leftover.color_label, 'Đỏ');

  // Đồ ăn thừa không còn nằm trong map nguyên liệu thô
  assert.deepEqual(toUserFridgeMap(undefined, refDate), {});

  // Nếu hạn hiện tại đã sớm hơn 2 ngày thì giữ nguyên (không kéo dài hạn dùng)
  const raw2 = addFridgeItem(
    { ingredient_id: 'ing_001', amount: 100, added_date: '10-11-2026', expiry_date: '11-11-2026' },
    ingredients,
    refDate
  );
  const leftover2 = updateFridgeItem(raw2.item_id, { is_leftover: true }, ingredients, refDate);
  assert.equal(leftover2.expiry_date, '11-11-2026');

  // Nếu người dùng chỉ định expiry_date riêng thì tôn trọng giá trị đó
  const raw3 = addFridgeItem({ ingredient_id: 'ing_001', amount: 100, added_date: '10-11-2026' }, ingredients, refDate);
  const leftover3 = updateFridgeItem(raw3.item_id, { is_leftover: true, expiry_date: '13-11-2026' }, ingredients, refDate);
  assert.equal(leftover3.expiry_date, '13-11-2026');
  clearFridge();
});

test('6. Chuyển Đồ ăn thừa -> Nguyên liệu thô hợp lệ: khôi phục category, unit, dinh dưỡng từ data.json', async () => {
  clearFridge();
  const { ingredients } = await loadStaticData();
  const refDate = '10-11-2026';

  // Đồ ăn thừa có ingredient_id chuẩn (Thịt nạc)
  const leftover = addFridgeItem(
    { ingredient_id: 'ing_002', name: 'Thịt nạc luộc dư', amount: 200, unit: 'hộp', added_date: '10-11-2026', is_leftover: true },
    ingredients,
    refDate
  );
  assert.equal(leftover.category, 'Đồ ăn thừa');

  const raw = updateFridgeItem(leftover.item_id, { is_leftover: false }, ingredients, refDate);
  assert.equal(raw.is_leftover, false);
  assert.equal(raw.warning_only, false);
  assert.equal(raw.ingredient_id, 'ing_002');
  assert.equal(raw.category, 'Thịt');
  assert.equal(raw.name, 'Thịt nạc');
  assert.equal(raw.unit, 'g');
  assert.equal(raw.expiry_date, leftover.expiry_date); // Giữ nguyên hạn, không tự kéo dài
  assert.deepEqual(raw.total_nutrition, { calories: 286, protein: 42, fat: 12, carbs: 0 });
  assert.deepEqual(Object.keys(toUserFridgeMap(undefined, refDate)), ['ing_002']);

  // Đồ ăn thừa tự nhập (mã tạm) -> chuyển sang thô kèm ingredient_id chuẩn
  const custom = addFridgeItem(
    { name: 'Rau xào dư', amount: 150, added_date: '10-11-2026', is_leftover: true },
    ingredients,
    refDate
  );
  assert.ok(custom.ingredient_id.startsWith('leftover_'));
  const fixed = updateFridgeItem(custom.item_id, { is_leftover: false, ingredient_id: 'ing_001' }, ingredients, refDate);
  assert.equal(fixed.ingredient_id, 'ing_001');
  assert.equal(fixed.category, 'Rau củ');
  assert.equal(fixed.name, 'Rau ngót');
  clearFridge();
});

test('7. Chuyển Đồ ăn thừa -> Nguyên liệu thô không hợp lệ: chặn mã tạm / mã không tồn tại, kho không đổi', async () => {
  clearFridge();
  const { ingredients } = await loadStaticData();
  const refDate = '10-11-2026';

  const custom = addFridgeItem(
    { name: 'Canh chua dư', amount: 1, added_date: '10-11-2026', is_leftover: true },
    ingredients,
    refDate
  );
  const snapshot = JSON.stringify(getFridgeItems());

  // Không truyền ingredient_id -> vẫn giữ mã tạm leftover_xxx -> phải bị chặn
  assert.throws(
    () => updateFridgeItem(custom.item_id, { is_leftover: false }, ingredients, refDate),
    /ingredient_id/
  );

  // Truyền ingredient_id không tồn tại trong data.json -> phải bị chặn
  assert.throws(
    () => updateFridgeItem(custom.item_id, { is_leftover: false, ingredient_id: 'ing_999' }, ingredients, refDate),
    /không tồn tại/
  );

  // Kho không bị thay đổi sau các lần cập nhật thất bại
  assert.equal(JSON.stringify(getFridgeItems()), snapshot);
  assert.equal(getLeftoverItems(refDate)[0].category, 'Đồ ăn thừa');
  clearFridge();
});

test('8. Hàm inferDefaultUnit tự suy luận đơn vị mặc định phù hợp (ưu tiên bó cho rau lá)', () => {
  assert.equal(inferDefaultUnit('rau cải thìa'), 'bó');
  assert.equal(inferDefaultUnit('Rau mồng tơi'), 'bó');
  assert.equal(inferDefaultUnit('trứng gà'), 'quả');
  assert.equal(inferDefaultUnit('Cà rốt'), 'củ');
  assert.equal(inferDefaultUnit('Sữa tươi không đường'), 'ml');
  assert.equal(inferDefaultUnit('Thịt bò'), 'g');
  assert.equal(inferDefaultUnit('Đậu hũ'), 'miếng');
  assert.equal(inferDefaultUnit('Canh chua còn dư', '', { isLeftover: true }), 'phần');
});

test('9. Hàm getAllowedUnitsForIngredient chỉ trả về các đơn vị phù hợp với từng loại nguyên liệu', () => {
  assert.deepEqual(getAllowedUnitsForIngredient('Dưa leo', 'Rau củ', { catalogItem: { default_unit: 'g', conversions: { quả: 200 } } }), ['quả', 'g', 'kg']);
  assert.deepEqual(getAllowedUnitsForIngredient('Rau cải thìa', 'Rau củ', { catalogItem: { default_unit: 'g', conversions: { bó: 300 } } }), ['bó', 'g', 'kg']);
  assert.deepEqual(getAllowedUnitsForIngredient('Lá chanh', 'Rau củ', { catalogItem: { default_unit: 'g' } }), ['g', 'kg']);
  assert.deepEqual(getAllowedUnitsForIngredient('Bông cải xanh', 'Rau củ', { catalogItem: { default_unit: 'g', conversions: { bông: 500 } } }), ['bông', 'g', 'kg']);
  assert.deepEqual(getAllowedUnitsForIngredient('Thịt bò', 'Thịt'), ['g', 'kg']);
  assert.deepEqual(getAllowedUnitsForIngredient('Sữa tươi không đường', 'Sữa & Đồ uống'), ['ml', 'l']);
  assert.deepEqual(getAllowedUnitsForIngredient('Trứng gà', 'Trứng'), ['quả']);
  assert.deepEqual(getAllowedUnitsForIngredient('Cơm dư', '', { isLeftover: true }), ['phần', 'hộp', 'g']);
});

test("Đơn vị được chọn trong UI đều có quy đổi hợp lệ trong danh mục", async () => {
  const { ingredients } = await loadStaticData();
  for (const ingredient of ingredients) {
    const allowed = getAllowedUnitsForIngredient(
      ingredient.name,
      ingredient.category,
      { catalogItem: ingredient },
    );
    const supported = getSupportedUnits(ingredient);
    assert.ok(
      allowed.every(unit => supported.includes(unit)),
      `${ingredient.name} đang hiển thị đơn vị không hỗ trợ`,
    );
  }
});

test("Gộp hành tím theo củ và gram dùng conversions của danh mục", async () => {
  clearFridge();
  const { ingredients } = await loadStaticData();
  addFridgeItem(
    { ingredient_id: "ing_003", amount: 1, unit: "củ" },
    ingredients,
  );
  const merged = addFridgeItem(
    { ingredient_id: "ing_003", amount: 10, unit: "g", merge_if_exists: true },
    ingredients,
  );
  assert.equal(merged.unit, "củ");
  assert.equal(merged.amount, 2);
  clearFridge();
});

test("Tồn kho giữ riêng hạn dùng của từng lô cùng nguyên liệu", async () => {
  clearFridge();
  const { ingredients } = await loadStaticData();
  const referenceDate = "08-12-2026";
  addFridgeItem(
    { ingredient_id: "ing_051", amount: 300, unit: "g", expiry_date: "07-12-2026" },
    ingredients,
    referenceDate,
  );
  addFridgeItem(
    { ingredient_id: "ing_051", amount: 400, unit: "g", expiry_date: "10-12-2026" },
    ingredients,
    referenceDate,
  );

  const fish = toUserFridgeMap(undefined, ingredients, referenceDate).ing_051;
  assert.equal(fish.amount, 700);
  assert.equal(fish.lots.length, 2);
  assert.notEqual(fish.lots[0].remaining_days, fish.lots[1].remaining_days);
  clearFridge();
});

test("Món mua mới vẫn thêm được nếu lô cũ dùng đơn vị không thể quy đổi", async () => {
  clearFridge();
  const { ingredients } = await loadStaticData();
  addFridgeItem(
    { ingredient_id: "ing_051", name: "Cá nục", amount: 2, unit: "con" },
  );
  const added = addFridgeItem(
    { ingredient_id: "ing_051", amount: 500, unit: "g", merge_if_exists: true },
    ingredients,
  );
  assert.equal(added.unit, "g");
  assert.equal(listFridgeItems().filter(item => item.ingredient_id === "ing_051").length, 2);
  const warnings = [];
  const originalWarn = console.warn;
  console.warn = (...args) => warnings.push(args);
  try {
    const fridgeMap = toUserFridgeMap(undefined, ingredients);
    assert.equal(fridgeMap.ing_051.amount, 500);
    assert.equal(warnings.length, 1);
    assert.match(warnings[0][0], /không có quy đổi đơn vị/);
  } finally {
    console.warn = originalWarn;
  }
  clearFridge();
});

test('10. Chuẩn hóa số lượng: các đơn vị đếm (bó/quả/củ/nhánh...) ép nguyên >= 1', async () => {
  clearFridge();
  const { ingredients } = await loadStaticData();
  const refDate = '10-11-2026';

  assert.equal(normalizeAmountByUnit(1.6, 'bó', 'Rau muống'), 2);
  assert.equal(normalizeAmountByUnit(0.4, 'quả', 'Dưa leo'), 1);
  assert.equal(normalizeAmountByUnit(1.5, 'quả', 'Dưa leo'), 2);
  assert.equal(normalizeAmountByUnit(1.4, 'quả', 'Trứng gà'), 1);
  assert.equal(normalizeAmountByUnit(0.5, 'nhánh', 'Hành lá'), 1);
  assert.equal(normalizeAmountByUnit(1.5, 'kg', 'Thịt bò'), 1.5);

  const wholeCucumber = addFridgeItem(
    { ingredient_id: 'ing_013', amount: 0.5, unit: 'quả', added_date: refDate },
    ingredients,
    refDate
  );
  assert.equal(wholeCucumber.amount, 1);

  const added = addFridgeItem(
    { ingredient_id: 'ing_012', amount: 1.4, unit: 'bó', added_date: refDate },
    ingredients,
    refDate
  );
  assert.equal(added.amount, 1);

  const updated = updateFridgeItem(added.item_id, { amount: 2.7 }, ingredients, refDate);
  assert.equal(updated.amount, 3);
  clearFridge();
});

test('11. Quy đổi đơn vị khi tính dinh dưỡng, toUserFridgeMap và ghi log add/use/discard', async () => {
  const { getActivityLogs, clearActivityLogs } = await import('./activityLogService.js');
  clearFridge();
  clearActivityLogs();

  const mockCatalog = [
    {
      id: 'ing_test_bo',
      name: 'Thịt bò',
      category: 'Thịt',
      default_unit: 'g',
      default_shelf_life_days: 3,
      conversions: { g: 1, kg: 1000 },
      base_nutrition: { calories: 2.5, protein: 0.2, fat: 0.15, carbs: 0 }
    }
  ];

  // Thêm 0.5 kg -> phải quy đổi thành 500 g trước khi nhân base_nutrition (500 * 2.5 = 1250 kcal)
  const added = addFridgeItem(
    { ingredient_id: 'ing_test_bo', amount: 0.5, unit: 'kg', added_date: '10-11-2026' },
    mockCatalog,
    '10-11-2026'
  );
  assert.equal(added.total_nutrition.calories, 1250);

  // toUserFridgeMap có quy đổi về default_unit (500 g)
  const mapWithCatalog = toUserFridgeMap(undefined, mockCatalog, '10-11-2026');
  assert.equal(mapWithCatalog.ing_test_bo.amount, 500);

  // Trừ dùng 200 g -> ghi log use và giữ lại 0.3 kg
  deductFridgeIngredients([{ ingredient_id: 'ing_test_bo', amount: 200 }], mockCatalog, '10-11-2026');
  // Bỏ phần còn lại -> ghi log discard
  deleteFridgeItem(added.item_id);

  const logs = getActivityLogs();
  assert.equal(logs.filter(l => l.type === 'add').length, 1);
  assert.equal(logs.filter(l => l.type === 'use').length, 1);
  assert.equal(logs.filter(l => l.type === 'discard').length, 1);
  assert.equal(logs[0].lot_id, added.lot_id);

  clearFridge();
  clearActivityLogs();
});
