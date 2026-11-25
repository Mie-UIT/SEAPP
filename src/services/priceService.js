/**
 * Service Ước tính Giá trị Nguyên liệu (Price Service)
 * Đọc bảng giá tham chiếu từ src/data/prices.json và quy đổi theo default_unit.
 * Nếu nguyên liệu chưa có giá trong bảng, trả về null (không tự bịa giá).
 */

import { convertToDefaultUnitApprox } from './unitService.js';

let cachedPricesData = null;

/**
 * Nạp bảng giá đồng bộ trong môi trường Node.js (phục vụ kiểm thử & tính toán đồng bộ).
 * @returns {Object|null}
 */
function loadPricesSyncNode() {
  if (cachedPricesData) return cachedPricesData;
  if (typeof process === 'undefined' || !process.versions?.node) return null;

  try {
    // Dùng dynamic require qua createRequire để tương thích ESM trên Node.js mà không lỗi bundler trình duyệt
    const moduleBuiltin = process.getBuiltinModule?.('module');
    const fsBuiltin = process.getBuiltinModule?.('fs');
    const pathBuiltin = process.getBuiltinModule?.('path');
    if (fsBuiltin && pathBuiltin) {
      const pricesPath = pathBuiltin.resolve(process.cwd(), 'src/data/prices.json');
      if (fsBuiltin.existsSync(pricesPath)) {
        cachedPricesData = JSON.parse(fsBuiltin.readFileSync(pricesPath, 'utf8'));
        return cachedPricesData;
      }
    }
    if (moduleBuiltin) {
      const req = moduleBuiltin.createRequire(import.meta.url);
      cachedPricesData = req('../data/prices.json');
      return cachedPricesData;
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Nạp bảng giá bất đồng bộ (hoạt động trên cả trình duyệt và Node.js).
 * @param {string} [url='./src/data/prices.json']
 * @returns {Promise<Object|null>}
 */
export async function loadPrices(url = './src/data/prices.json') {
  if (cachedPricesData) return cachedPricesData;

  const nodeData = loadPricesSyncNode();
  if (nodeData) return nodeData;

  if (typeof fetch === 'function') {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Không thể tải dữ liệu giá (${response.status})`);
    }
    cachedPricesData = await response.json();
    return cachedPricesData;
  }

  return null;
}

/**
 * Gán trực tiếp dữ liệu bảng giá (hữu ích cho test hoặc preload trên UI).
 * @param {Object|null} pricesData
 */
export function setPricesCatalog(pricesData) {
  cachedPricesData = pricesData || null;
}

/**
 * Lấy thông tin giá của một nguyên liệu theo ingredient_id.
 * @param {string} ingredient_id
 * @returns {Object|null}
 */
export function getPriceEntry(ingredient_id) {
  if (!ingredient_id) return null;
  const data = cachedPricesData || loadPricesSyncNode();
  const items = data?.items || data;
  if (!items || typeof items !== 'object') return null;
  return items[ingredient_id] || null;
}

/**
 * Kiểm tra nguyên liệu có giá tham chiếu hay không.
 * @param {string} ingredient_id
 * @returns {boolean}
 */
export function hasPrice(ingredient_id) {
  const entry = getPriceEntry(ingredient_id);
  return Boolean(entry && Number.isFinite(Number(entry.price_per_unit)));
}

/**
 * Ước tính giá trị (VND) của một lượng nguyên liệu.
 * Thiếu giá trong prices.json trả về null.
 *
 * @param {string} ingredient_id
 * @param {number} amount
 * @param {string|null} [unit=null] - Đơn vị của amount (tự quy đổi về default_unit nếu khác)
 * @param {Array<Object>} [catalog=[]] - Danh mục nguyên liệu từ data.json để hỗ trợ quy đổi đơn vị
 * @returns {number|null} Giá trị ước tính (VND) hoặc null nếu thiếu giá
 */
export function estimateValue(ingredient_id, amount, unit = null, catalog = []) {
  const numericAmount = Number(amount);
  if (!ingredient_id || !Number.isFinite(numericAmount) || numericAmount < 0) {
    return null;
  }

  const entry = getPriceEntry(ingredient_id);
  if (!entry || !Number.isFinite(Number(entry.price_per_unit))) {
    return null;
  }

  const catalogItem = Array.isArray(catalog)
    ? catalog.find(item => item && item.id === ingredient_id)
    : null;
  const defaultUnit = catalogItem?.default_unit || entry.unit;

  const amountInDefault = unit && defaultUnit && unit !== defaultUnit
    ? convertToDefaultUnitApprox(
        catalogItem || { id: ingredient_id, name: entry.name, default_unit: defaultUnit },
        numericAmount,
        unit
      )
    : numericAmount;

  return Math.round(amountInDefault * Number(entry.price_per_unit) * 100) / 100;
}
