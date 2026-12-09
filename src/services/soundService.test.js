import test from 'node:test';
import assert from 'node:assert/strict';

import { getBgmVolume, setBgmVolume } from './soundService.js';

function useMockStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  globalThis.localStorage = {
    getItem(key) {
      return values.has(key) ? values.get(key) : null;
    },
    setItem(key, value) {
      values.set(key, String(value));
    }
  };
  return values;
}

test('BGM volume uses 28 when no saved value exists', () => {
  useMockStorage();
  assert.equal(getBgmVolume(), 28);
});

test('BGM volume clamps and stores valid range values', () => {
  const values = useMockStorage();

  assert.equal(setBgmVolume(72), 72);
  assert.equal(values.get('miaucook_bgm_volume'), '72');
  assert.equal(getBgmVolume(), 72);

  assert.equal(setBgmVolume(140), 100);
  assert.equal(setBgmVolume(-5), 0);
  assert.equal(setBgmVolume('not-a-number'), 0);
});
