/**
 * Service Thời tiết (Weather Service)
 * Gọi API Open-Meteo (miễn phí, không cần API key), lưu cache LocalStorage,
 * trả về { temp_c, precip_mm, weatherCategory, source } và ghi rõ nguồn dữ liệu.
 */

export const WEATHER_CACHE_KEY = 'smartbep_weather_cache';
export const WEATHER_SOURCE = 'Open-Meteo (https://open-meteo.com/)';
export const DEFAULT_CACHE_TTL_MS = 30 * 60 * 1000; // 30 phút

let inMemoryWeatherCache = {};

function getStorage() {
  if (typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
    return window.localStorage;
  }
  return null;
}

function readWeatherCache() {
  const storage = getStorage();
  if (storage) {
    try {
      const raw = storage.getItem(WEATHER_CACHE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }
  return inMemoryWeatherCache;
}

function writeWeatherCache(cacheObj) {
  const storage = getStorage();
  if (storage) {
    try {
      storage.setItem(WEATHER_CACHE_KEY, JSON.stringify(cacheObj));
      return;
    } catch {
      // Fallback sang bộ nhớ tạm
    }
  }
  inMemoryWeatherCache = cacheObj;
}

function buildCoordKey(latitude, longitude) {
  return `${Number(latitude).toFixed(2)},${Number(longitude).toFixed(2)}`;
}

/**
 * Phân loại trạng thái thời tiết đơn giản phục vụ gợi ý món ăn theo thói quen
 * @param {number} temp_c
 * @param {number} precip_mm
 * @returns {'rainy'|'hot'|'cold'|'mild'}
 */
export function classifyWeather(temp_c, precip_mm) {
  if (Number(precip_mm) >= 1) return 'rainy';
  if (Number(temp_c) >= 32) return 'hot';
  if (Number(temp_c) <= 20) return 'cold';
  return 'mild';
}

/**
 * Xóa cache thời tiết (phục vụ kiểm thử hoặc làm mới thủ công)
 */
export function clearWeatherCache() {
  inMemoryWeatherCache = {};
  const storage = getStorage();
  if (storage) {
    storage.removeItem(WEATHER_CACHE_KEY);
  }
}

/**
 * Lấy thông tin thời tiết hiện tại từ Open-Meteo (có cache).
 *
 * @param {number} latitude - Vĩ độ (mặc định TP.HCM: 10.7769)
 * @param {number} longitude - Kinh độ (mặc định TP.HCM: 106.7009)
 * @param {Object} [options]
 * @param {number} [options.ttlMs=DEFAULT_CACHE_TTL_MS]
 * @param {boolean} [options.forceRefresh=false]
 * @param {Function} [options.fetchFn=globalThis.fetch]
 * @param {number} [options.nowMs=Date.now()]
 * @returns {Promise<{ temp_c: number, precip_mm: number, weatherCategory: string, source: string, fetched_at: string, cached: boolean }>}
 */
export async function getCurrentWeather(
  latitude = 10.7769,
  longitude = 106.7009,
  options = {}
) {
  const lat = Number(latitude);
  const lon = Number(longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    throw new Error('Tọa độ thời tiết không hợp lệ.');
  }

  const {
    ttlMs = DEFAULT_CACHE_TTL_MS,
    forceRefresh = false,
    fetchFn = globalThis.fetch,
    nowMs = Date.now()
  } = options;

  const coordKey = buildCoordKey(lat, lon);
  const cache = readWeatherCache();
  const cachedEntry = cache[coordKey];

  if (!forceRefresh && cachedEntry && (nowMs - cachedEntry.cached_at_ms) < ttlMs) {
    return {
      ...cachedEntry.data,
      cached: true
    };
  }

  if (typeof fetchFn !== 'function') {
    throw new Error('Môi trường hiện tại không hỗ trợ fetch để gọi Open-Meteo.');
  }

  const endpoint = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lon)}&current=temperature_2m,precipitation`;
  const response = await fetchFn(endpoint);
  if (!response || !response.ok) {
    throw new Error(`Lỗi gọi Open-Meteo API (${response?.status || 'unknown'})`);
  }

  const payload = await response.json();
  const current = payload?.current || payload?.current_weather || {};
  const temp_c = Number(current.temperature_2m ?? current.temperature);
  const precip_mm = Number(current.precipitation ?? 0);

  if (!Number.isFinite(temp_c)) {
    throw new Error('Dữ liệu Open-Meteo không chứa nhiệt độ hợp lệ.');
  }

  const result = {
    temp_c,
    precip_mm: Number.isFinite(precip_mm) ? precip_mm : 0,
    weatherCategory: classifyWeather(temp_c, precip_mm),
    source: WEATHER_SOURCE,
    fetched_at: new Date(nowMs).toISOString(),
    cached: false
  };

  cache[coordKey] = {
    cached_at_ms: nowMs,
    data: result
  };
  writeWeatherCache(cache);

  return result;
}
