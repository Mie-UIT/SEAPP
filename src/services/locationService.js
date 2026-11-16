/**
 * Service Quản lý Vị trí (GPS) & Liên kết Google Maps
 * Hỗ trợ tìm kiếm Bách Hóa Xanh, chợ dân sinh, siêu thị gần nhất để mua nguyên liệu còn thiếu.
 * Hoạt động 100% Client-side, không cần backend hay Firebase, tối ưu cho PWA di động.
 */

export const STORE_PRESETS = {
  BACH_HOA_XANH: {
    id: 'bach_hoa_xanh',
    name: 'Bách Hóa Xanh',
    query: 'Bách Hóa Xanh',
    icon: '🥬'
  },
  MARKET: {
    id: 'market',
    name: 'Chợ dân sinh',
    query: 'Chợ',
    icon: '🧺'
  },
  SUPERMARKET: {
    id: 'supermarket',
    name: 'Siêu thị tổng hợp',
    query: 'Siêu thị',
    icon: '🛒'
  },
  WINMART: {
    id: 'winmart',
    name: 'WinMart / WinMart+',
    query: 'WinMart',
    icon: '🏪'
  },
  GENERAL: {
    id: 'general',
    name: 'Bách Hóa Xanh, Chợ & Siêu thị',
    query: 'Bách Hóa Xanh, Chợ, Siêu thị',
    icon: '📍'
  }
};

/**
 * Kiểm tra xem trình duyệt / thiết bị có hỗ trợ Geolocation không
 * @returns {boolean}
 */
export function isGeolocationSupported() {
  return typeof navigator !== 'undefined' && Boolean(navigator?.geolocation);
}

/**
 * Xin quyền truy cập vị trí hiện tại của thiết bị (HTML5 Geolocation API)
 * @param {Object} options - Tùy chọn Geolocation (enableHighAccuracy, timeout, maximumAge)
 * @returns {Promise<{latitude: number, longitude: number, accuracy: number}>}
 */
export function requestUserLocation(options = { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }) {
  return new Promise((resolve, reject) => {
    if (!isGeolocationSupported()) {
      return reject({
        code: 'UNSUPPORTED',
        message: 'Trình duyệt hoặc thiết bị của bạn không hỗ trợ định vị GPS.'
      });
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        resolve({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracy: position.coords.accuracy
        });
      },
      (error) => {
        let message = 'Không thể lấy được vị trí của bạn.';
        let code = 'UNKNOWN_ERROR';

        if (error.code === 1) { // PERMISSION_DENIED
          code = 'PERMISSION_DENIED';
          message = 'Bạn đã từ chối cấp quyền truy cập vị trí. Vui lòng cho phép quyền vị trí trên trình duyệt.';
        } else if (error.code === 2) { // POSITION_UNAVAILABLE
          code = 'POSITION_UNAVAILABLE';
          message = 'Thông tin vị trí hiện tại không khả dụng. Hãy bật GPS trên máy.';
        } else if (error.code === 3) { // TIMEOUT
          code = 'TIMEOUT';
          message = 'Yêu cầu định vị đã quá thời gian chờ (timeout). Vui lòng thử lại.';
        }

        reject({ code, message, originalError: error });
      },
      options
    );
  });
}

/**
 * Tạo URL chuẩn Google Maps Universal Search
 * Mở trực tiếp ứng dụng Google Maps trên điện thoại hoặc trình duyệt
 * @param {string} query - Từ khóa tìm kiếm (ví dụ: 'Bách Hóa Xanh', 'Chợ')
 * @param {{latitude: number, longitude: number}|null} coords - Tọa độ vị trí người dùng (nếu có)
 * @param {number} zoom - Mức phóng to bản đồ (mặc định 15)
 * @returns {string} URL Google Maps
 */
export function buildGoogleMapsSearchUrl(query, coords = null, zoom = 15) {
  const safeQuery = (query || '').trim();
  const encodedQuery = encodeURIComponent(safeQuery);

  if (coords && Number.isFinite(coords.latitude) && Number.isFinite(coords.longitude)) {
    const lat = Number(coords.latitude.toFixed(6));
    const lng = Number(coords.longitude.toFixed(6));
    return `https://www.google.com/maps/search/${encodedQuery}/@${lat},${lng},${zoom}z`;
  }

  return `https://www.google.com/maps/search/?api=1&query=${encodedQuery}`;
}

/**
 * Lấy URL tìm kiếm cửa hàng / chợ theo Preset
 * @param {string} storeType - 'bach_hoa_xanh' | 'market' | 'supermarket' | 'winmart' | 'general'
 * @param {{latitude: number, longitude: number}|null} coords - Tọa độ hiện tại
 * @returns {string} URL Google Maps
 */
export function getStoreSearchUrl(storeType = 'bach_hoa_xanh', coords = null) {
  const typeKey = String(storeType || '').toUpperCase();
  const preset = STORE_PRESETS[typeKey] || STORE_PRESETS.BACH_HOA_XANH;
  return buildGoogleMapsSearchUrl(preset.query, coords);
}

/**
 * Tra cứu thông tin chi tiết các nguyên liệu còn thiếu từ danh sách ID
 * @param {Array<string>} missingIds - Mảng các ID nguyên liệu thiếu (từ algorithm.js)
 * @param {Array<Object>} allIngredients - Mảng nguyên liệu từ data.json
 * @returns {Array<{id: string, name: string, category: string, unit: string}>}
 */
export function resolveMissingIngredients(missingIds = [], allIngredients = []) {
  if (!Array.isArray(missingIds) || !Array.isArray(allIngredients)) {
    return [];
  }

  const ingMap = new Map();
  allIngredients.forEach(item => {
    if (item && item.id) {
      ingMap.set(item.id, item);
    }
  });

  return missingIds.map(id => {
    const found = ingMap.get(id);
    if (found) {
      return {
        id: found.id,
        name: found.name,
        category: found.category || 'Khác',
        unit: found.default_unit || 'g'
      };
    }
    return {
      id: id,
      name: id,
      category: 'Khác',
      unit: 'đơn vị'
    };
  });
}

/**
 * Định dạng danh sách nguyên liệu thiếu thành chuỗi văn bản dễ đọc để người dùng đi chợ
 * @param {Array<{name: string, unit?: string}>} resolvedList
 * @returns {string} Ví dụ: "Trứng gà, Cà chua, Hành lá"
 */
export function formatShoppingListText(resolvedList = []) {
  if (!Array.isArray(resolvedList) || resolvedList.length === 0) {
    return 'Không có nguyên liệu nào cần mua thêm.';
  }
  return resolvedList.map(item => item.name).join(', ');
}

/**
 * Mở URL trên tab mới hoặc kích hoạt Google Maps app trên thiết bị
 * @param {string} url - Đường dẫn URL cần mở
 * @returns {string} Trả về URL đã kích hoạt
 */
export function openMapsUrl(url) {
  if (typeof window !== 'undefined' && typeof window.open === 'function') {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
  return url;
}

