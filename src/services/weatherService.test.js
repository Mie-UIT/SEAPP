import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getCurrentWeather,
  clearWeatherCache,
  classifyWeather,
  WEATHER_SOURCE
} from './weatherService.js';

test('1. Gọi Open-Meteo, trả về { temp_c, precip_mm }, ghi nguồn và lưu cache', async () => {
  clearWeatherCache();
  let fetchCalls = 0;

  const mockFetch = async (url) => {
    fetchCalls += 1;
    assert.ok(url.startsWith('https://api.open-meteo.com/v1/forecast'));
    return {
      ok: true,
      json: async () => ({
        current: {
          temperature_2m: 33.5,
          precipitation: 0.0
        }
      })
    };
  };

  const first = await getCurrentWeather(10.7769, 106.7009, {
    fetchFn: mockFetch,
    nowMs: 1000000
  });

  assert.equal(fetchCalls, 1);
  assert.equal(first.temp_c, 33.5);
  assert.equal(first.precip_mm, 0);
  assert.equal(first.weatherCategory, 'hot');
  assert.equal(first.source, WEATHER_SOURCE);
  assert.equal(first.cached, false);

  // Lần 2 trong TTL -> lấy từ cache, không gọi API lại
  const second = await getCurrentWeather(10.7769, 106.7009, {
    fetchFn: mockFetch,
    nowMs: 1005000
  });
  assert.equal(fetchCalls, 1);
  assert.equal(second.cached, true);
  assert.equal(second.temp_c, 33.5);
});

test('2. Phân loại thời tiết chính xác', () => {
  assert.equal(classifyWeather(28, 3.2), 'rainy');
  assert.equal(classifyWeather(34, 0), 'hot');
  assert.equal(classifyWeather(18, 0), 'cold');
  assert.equal(classifyWeather(26, 0), 'mild');
});
