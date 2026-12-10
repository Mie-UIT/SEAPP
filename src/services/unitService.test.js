import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import {
  FRACTION_DENOMINATORS,
  convertFromDefaultUnitApprox,
  convertToDefaultUnitApprox,
  formatAmount,
  formatForShopping,
  fromDefaultUnit,
  getSupportedUnits,
  roundForShoppingAmount,
  toDefaultUnit,
} from "./unitService.js";

// ---------------------------------------------------------------------------
// Dữ liệu mẫu
// ---------------------------------------------------------------------------

// default_unit = bó, conversions không trùng key default_unit -> hệ số quy đổi trực tiếp
const rauMuong = {
  id: "ing_012",
  name: "Rau muống",
  default_unit: "bó",
  conversions: { bó: 300, g: 1, kg: 1000 },
};

// default_unit = tép, conversions CÓ trùng key default_unit -> mọi giá trị tính theo cùng gốc (gram)
const toi = {
  id: "ing_004",
  name: "Tỏi",
  default_unit: "tép",
  conversions: { tép: 4, củ: 24, g: 1, kg: 1000 },
};

// default_unit = g, không có trong conversions ngoài kg (chỉ dựa vào GLOBAL_CONVERSIONS cho kg)
const gaoTe = {
  id: "ing_078",
  name: "Gạo tẻ",
  default_unit: "g",
  conversions: { kg: 1000 },
};

// default_unit = g, không khai báo conversions nào cả (chỉ default_unit + GLOBAL_CONVERSIONS)
const khongCoConversions = {
  id: "ing_999",
  name: "Nguyên liệu lạ",
  default_unit: "g",
};

// ---------------------------------------------------------------------------
// toDefaultUnit / fromDefaultUnit: đọc conversions từ data.json
// ---------------------------------------------------------------------------

test("toDefaultUnit: cùng đơn vị với default_unit thì giữ nguyên", () => {
  assert.equal(toDefaultUnit(rauMuong, 2, "bó"), 2);
});

test("toDefaultUnit: hệ số quy đổi trực tiếp (conversions không trùng default_unit)", () => {
  assert.equal(toDefaultUnit(rauMuong, 300, "g"), 1); // 300 g = 1 bó
  assert.equal(toDefaultUnit(rauMuong, 0.5, "kg"), 500 / 300); // 500 g / 300 g mỗi bó
});

test("toDefaultUnit: conversions có trùng key default_unit thì tỷ lệ tính qua gốc chung (gram)", () => {
  // Tỏi: default_unit=tép, conversions={tép:4, củ:24, ...} -> 1 củ = 24/4 = 6 tép
  assert.equal(toDefaultUnit(toi, 1, "củ"), 6);
  assert.equal(toDefaultUnit(toi, 2, "g"), 2 / 4); // 2 g = 0.5 tép (vì 1 tép = 4 g)
});

test("fromDefaultUnit: là chiều ngược chính xác của toDefaultUnit", () => {
  for (const [ing, amount, unit] of [
    [rauMuong, 2, "bó"],
    [rauMuong, 500, "g"],
    [toi, 1, "củ"],
    [toi, 10, "g"],
  ]) {
    const toDefault = toDefaultUnit(ing, amount, unit);
    const back = fromDefaultUnit(ing, toDefault, unit);
    assert.ok(
      Math.abs(back - amount) < 1e-9,
      `${ing.name} ${amount} ${unit} không khứ hồi đúng`,
    );
  }
});

test("toDefaultUnit: nguyên liệu không khai báo đơn vị ngoài kg vẫn quy đổi được kg qua GLOBAL_CONVERSIONS", () => {
  assert.equal(toDefaultUnit(gaoTe, 1, "kg"), 1000);
  assert.equal(toDefaultUnit(khongCoConversions, 2, "kg"), 2000);
});

// ---------------------------------------------------------------------------
// Đơn vị lạ: phải ném lỗi rõ ràng, KHÔNG âm thầm trả số cũ
// ---------------------------------------------------------------------------

test("toDefaultUnit/fromDefaultUnit: đơn vị không được hỗ trợ thì ném lỗi, không trả về số đoán mò", () => {
  assert.throws(() => toDefaultUnit(rauMuong, 1, "thìa"), {
    name: "TypeError",
    message: /thìa/,
  });
  assert.throws(() => fromDefaultUnit(rauMuong, 1, "thìa"), TypeError);
  assert.throws(() => toDefaultUnit(gaoTe, 1, "bó"), TypeError); // Gạo tẻ không có "bó" trong conversions
});

test("convertToDefaultUnitApprox/convertFromDefaultUnitApprox: cũng ném lỗi cho đơn vị lạ, không trả nguyên amount", () => {
  assert.throws(() => convertToDefaultUnitApprox(gaoTe, 5, "bó"), TypeError);
  assert.throws(() => convertFromDefaultUnitApprox(gaoTe, 5, "bó"), TypeError);
});

test("các hàm quy đổi ném lỗi rõ khi thiếu nguyên liệu hoặc nguyên liệu không hợp lệ", () => {
  for (const fn of [
    toDefaultUnit,
    fromDefaultUnit,
    convertToDefaultUnitApprox,
    convertFromDefaultUnitApprox,
  ]) {
    assert.throws(() => fn(null, 1, "bó"), TypeError);
    assert.throws(() => fn(undefined, 1, "bó"), TypeError);
    assert.throws(() => fn({ name: "Thiếu default_unit" }, 1, "bó"), TypeError);
  }
});

test("các hàm quy đổi ném lỗi rõ khi amount hoặc unit không hợp lệ", () => {
  assert.throws(() => toDefaultUnit(rauMuong, NaN, "bó"), TypeError);
  assert.throws(() => toDefaultUnit(rauMuong, "hai", "bó"), TypeError);
  assert.throws(() => toDefaultUnit(rauMuong, undefined, "bó"), TypeError);
  assert.throws(() => toDefaultUnit(rauMuong, 1, ""), TypeError);
  assert.throws(() => toDefaultUnit(rauMuong, 1, null), TypeError);
  assert.throws(() => toDefaultUnit(rauMuong, 1, 123), TypeError);
});

// ---------------------------------------------------------------------------
// convertToDefaultUnitApprox / convertFromDefaultUnitApprox: nay chính xác, chỉ làm tròn hiển thị
// ---------------------------------------------------------------------------

test("convertToDefaultUnitApprox: bằng toDefaultUnit đã làm tròn 2 chữ số, không còn đoán xấp xỉ", () => {
  assert.equal(
    convertToDefaultUnitApprox(rauMuong, 500, "g"),
    Math.round(toDefaultUnit(rauMuong, 500, "g") * 100) / 100,
  );
  assert.equal(convertToDefaultUnitApprox(toi, 1, "củ"), 6);
});

test("convertFromDefaultUnitApprox: bằng fromDefaultUnit đã làm tròn 2 chữ số", () => {
  assert.equal(convertFromDefaultUnitApprox(toi, 6, "củ"), 1);
});

// ---------------------------------------------------------------------------
// getSupportedUnits
// ---------------------------------------------------------------------------

test("getSupportedUnits: gồm default_unit, mọi key trong conversions, và đơn vị cùng hệ (kg)", () => {
  const units = getSupportedUnits(rauMuong);
  assert.deepEqual(new Set(units), new Set(["bó", "g", "kg"]));
});

test("getSupportedUnits: không có conversions vẫn trả về ít nhất default_unit và kg nếu default_unit=g", () => {
  assert.deepEqual(
    new Set(getSupportedUnits(khongCoConversions)),
    new Set(["g", "kg"]),
  );
});

// ---------------------------------------------------------------------------
// formatForShopping
// ---------------------------------------------------------------------------

test("formatForShopping: đơn vị đếm được làm tròn LÊN", () => {
  assert.equal(formatForShopping(toi, 7, "tép"), 7); // 7 tép nguyên
  assert.equal(formatForShopping(toi, 6, "củ"), 1); // 6 tép = 1 củ chẵn
  assert.equal(formatForShopping(toi, 7, "củ"), 2); // 7/6 củ -> làm tròn lên 2, không phải 1
});

test("formatForShopping: đơn vị không đếm được làm tròn GẦN NHẤT", () => {
  // gaoTe có default_unit = g, nên amountInDefault=250 nghĩa là 250 g — hiển thị lại đúng bằng "g"
  assert.equal(formatForShopping(gaoTe, 250, "g"), 250);
  assert.equal(formatForShopping(gaoTe, 150.4, "g"), 150); // làm tròn gần nhất, không làm tròn lên
  assert.equal(formatForShopping(gaoTe, 150.6, "g"), 151);
});

test("roundForShoppingAmount: làm tròn lượng mua lên cho đơn vị đếm được", () => {
  assert.equal(roundForShoppingAmount(2.5, "quả"), 3);
  assert.equal(roundForShoppingAmount(0.25, "quả"), 1);
  assert.equal(roundForShoppingAmount(150.6, "g"), 151);
});

test("roundForShoppingAmount: sai số dấu phẩy động không biến đơn vị đếm thành số kế tiếp", () => {
  assert.equal(roundForShoppingAmount(2.0000000001, "quả"), 2);
  assert.equal(roundForShoppingAmount(150.49999999999997, "g"), 150);
});

test("roundForShoppingAmount: xác định đúng lượng làm tròn về 0 để giao diện loại khỏi danh sách", () => {
  assert.equal(roundForShoppingAmount(0.33, "g"), 0);
  assert.equal(roundForShoppingAmount(0.49, "kg"), 0);
});

// ---------------------------------------------------------------------------
// formatAmount
// ---------------------------------------------------------------------------

test("formatAmount: số nguyên hiển thị nguyên, không thêm phân số thừa", () => {
  assert.equal(formatAmount(2, "bó"), "2 bó");
  assert.equal(formatAmount(0, "quả"), "0 quả");
});

test("formatAmount: khớp các phân số đẹp thường gặp (1/2, 1/3, 2/3, 1/4, 3/4)", () => {
  assert.equal(formatAmount(0.5, "quả"), "1/2 quả");
  assert.equal(formatAmount(1 / 3, "củ"), "1/3 củ");
  assert.equal(formatAmount(2 / 3, "củ"), "2/3 củ");
  assert.equal(formatAmount(0.25, "bó"), "1/4 bó");
  assert.equal(formatAmount(0.75, "bó"), "3/4 bó");
});

test("formatAmount: có phần nguyên lẫn phân số thì hiện cả hai, cách nhau một dấu cách", () => {
  assert.equal(formatAmount(1.5, "bó"), "1 1/2 bó");
  assert.equal(formatAmount(2.25, "quả"), "2 1/4 quả");
});

test('formatAmount: luôn trả phân số dạng tối giản, không bao giờ ra "2/4" dù khớp cả 1/2', () => {
  const gcd = (a, b) => (b === 0 ? a : gcd(b, a % b));

  // FRACTION_DENOMINATORS tăng dần nên 0.5 khớp 1/2 (mẫu số 2) trước khi kịp thử mẫu số 4
  assert.equal(formatAmount(0.5, "bó"), "1/2 bó");

  for (const value of [0.5, 1.5, 0.25, 2.75]) {
    const [, num, den] = /(\d+)\/(\d+)/.exec(formatAmount(value, "quả"));
    assert.equal(
      gcd(Number(num), Number(den)),
      1,
      `${num}/${den} chưa tối giản`,
    );
  }
});

test("formatAmount: rất gần số nguyên thì làm tròn thành số nguyên thay vì phân số lẻ", () => {
  assert.equal(formatAmount(0.99, "quả"), "1 quả");
  assert.equal(formatAmount(2.01, "quả"), "2 quả");
  assert.equal(formatAmount(0.01, "quả"), "0 quả");
});

test("formatAmount: không khớp phân số đẹp nào thì hiện số thập phân", () => {
  assert.equal(formatAmount(0.6, "quả"), "0.6 quả");
  assert.equal(formatAmount(1.6, "bó"), "1.6 bó");
});

test("formatAmount: đơn vị KHÔNG đếm được luôn hiện số thập phân, không bao giờ dùng phân số", () => {
  assert.equal(formatAmount(0.5, "g"), "0.5 g");
  assert.equal(formatAmount(0.5, "kg"), "0.5 kg");
  assert.equal(formatAmount(150, "ml"), "150 ml");
});

test("formatAmount: bỏ số 0 thừa khi hiển thị thập phân", () => {
  assert.equal(formatAmount(150.5, "g"), "150.5 g");
  assert.equal(formatAmount(150.0, "g"), "150 g");
});

test("formatAmount: không phân biệt hoa thường của đơn vị khi xét có phải đơn vị đếm được", () => {
  assert.equal(formatAmount(0.5, "Quả"), "1/2 Quả"); // vẫn giữ nguyên chữ hoa người dùng truyền vào
});

test("formatAmount: ném lỗi khi amount âm hoặc không hợp lệ, hoặc unit không hợp lệ", () => {
  assert.throws(() => formatAmount(-1, "quả"), RangeError);
  assert.throws(() => formatAmount(NaN, "quả"), TypeError);
  assert.throws(() => formatAmount("1", "quả"), TypeError);
  assert.throws(() => formatAmount(1, ""), TypeError);
  assert.throws(() => formatAmount(1, null), TypeError);
});

test("FRACTION_DENOMINATORS: có thể mở rộng thêm mẫu số mà không cần sửa formatAmount", () => {
  assert.ok(FRACTION_DENOMINATORS.includes(2));
  assert.ok(FRACTION_DENOMINATORS.includes(3));
  assert.ok(FRACTION_DENOMINATORS.includes(4));
});

// ---------------------------------------------------------------------------
// Dữ liệu thật (data.json của nhóm)
// ---------------------------------------------------------------------------

test("dữ liệu thật: mọi nguyên liệu có conversions đều quy đổi được 2 chiều khứ hồi đúng", () => {
  const data = JSON.parse(
    readFileSync(new URL("../data/data.json", import.meta.url), "utf8"),
  );
  let checked = 0;

  for (const ing of data.ingredients) {
    if (!ing.conversions) continue;
    for (const unit of Object.keys(ing.conversions)) {
      const toDefault = toDefaultUnit(ing, 3, unit);
      const back = fromDefaultUnit(ing, toDefault, unit);
      assert.ok(
        Math.abs(back - 3) < 1e-6,
        `${ing.name}: quy đổi "${unit}" khứ hồi sai`,
      );
      checked++;
    }
  }
  assert.ok(
    checked > 50,
    "phải kiểm tra được một lượng lớn nguyên liệu/đơn vị thật",
  );
});

test("dữ liệu thật: Khoai tây (ing_038) không còn trùng ingredient nào khác, Khoai lang (ing_056) là nguyên liệu riêng biệt", () => {
  const data = JSON.parse(
    readFileSync(new URL("../data/data.json", import.meta.url), "utf8"),
  );
  const khoaiTay = data.ingredients.filter((i) =>
    i.name.toLowerCase().includes("khoai tây"),
  );
  const ing056 = data.ingredients.find((i) => i.id === "ing_056");

  assert.equal(
    khoaiTay.length,
    1,
    'chỉ nên còn đúng một "Khoai tây" trong data.json',
  );
  assert.notEqual(ing056.name.toLowerCase(), "khoai tây");
});

test("dữ liệu thật: formatForShopping không ném lỗi cho bất kỳ nguyên liệu/đơn vị nào đã khai báo", () => {
  const data = JSON.parse(
    readFileSync(new URL("../data/data.json", import.meta.url), "utf8"),
  );

  for (const ing of data.ingredients) {
    for (const unit of getSupportedUnits(ing)) {
      assert.doesNotThrow(
        () => formatForShopping(ing, 10, unit),
        `${ing.name} / ${unit}`,
      );
    }
  }
});
