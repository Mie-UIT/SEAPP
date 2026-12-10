import test from 'node:test';
import assert from 'node:assert/strict';
import {
  collectLocalSyncPayload,
  applyCloudPayloadToLocal,
  pushLocalToCloud,
  syncOnSignIn
} from './cloudSyncService.js';
import { STORAGE_KEYS } from './storageService.js';

function createMemoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: k => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: k => map.delete(k)
  };
}

test('1. Thu thập và khôi phục dữ liệu LocalStorage từ Cloud payload', () => {
  const local = createMemoryStorage({
    [STORAGE_KEYS.FRIDGE_ITEMS]: JSON.stringify([{ item_id: 'i1', name: 'Cà chua' }])
  });

  const payload = collectLocalSyncPayload(local);
  assert.equal(payload.fridge_items.length, 1);
  assert.equal(payload.fridge_items[0].name, 'Cà chua');

  // Thiết bị mới (LocalStorage trống) -> khôi phục từ Cloud
  const newDeviceStorage = createMemoryStorage();
  const res = applyCloudPayloadToLocal(payload, newDeviceStorage);
  assert.ok(res.restoredFields.includes('fridge_items'));
  assert.equal(JSON.parse(newDeviceStorage.getItem(STORAGE_KEYS.FRIDGE_ITEMS))[0].name, 'Cà chua');
});

test('2. syncOnSignIn đẩy dữ liệu dùng thử lên Cloud nếu Cloud trống, và tải về nếu Cloud đã có', async () => {
  const store = new Map();
  const mockCtx = {
    db: {},
    firestoreMod: {
      doc: (_db, col, uid) => `${col}/${uid}`,
      getDoc: async path => ({
        exists: () => store.has(path),
        data: () => store.get(path)
      }),
      setDoc: async (path, data) => {
        store.set(path, data);
      }
    }
  };

  // Thiết bị A: dùng thử rồi đăng nhập lần đầu -> đẩy lên cloud
  const deviceA = createMemoryStorage({
    [STORAGE_KEYS.FRIDGE_ITEMS]: JSON.stringify([{ item_id: 'lot_1', name: 'Trứng gà' }])
  });
  const firstSync = await syncOnSignIn('uid_123', { firebaseContext: mockCtx, storage: deviceA });
  assert.equal(firstSync.ok, true);
  assert.equal(firstSync.source, 'local_pushed');
  assert.equal(store.get('users/uid_123').fridge_items[0].name, 'Trứng gà');

  // Thiết bị B: trống hoàn toàn, đăng nhập cùng uid_123 -> tải về máy mới
  const deviceB = createMemoryStorage();
  const secondSync = await syncOnSignIn('uid_123', { firebaseContext: mockCtx, storage: deviceB });
  assert.equal(secondSync.ok, true);
  assert.equal(secondSync.source, 'cloud');
  assert.equal(JSON.parse(deviceB.getItem(STORAGE_KEYS.FRIDGE_ITEMS))[0].name, 'Trứng gà');

  // Đẩy thủ công
  const pushed = await pushLocalToCloud('uid_123', { firebaseContext: mockCtx, storage: deviceB });
  assert.equal(pushed.ok, true);
});

test('3. syncOnSignIn gộp nguyên liệu trên máy từ trước với dữ liệu đã có trên Cloud, không ghi đè mất', async () => {
  const store = new Map([
    [
      'users/uid_merge',
      {
        fridge_items: [{ item_id: 'cloud_1', name: 'Thịt bò' }],
        updated_at: '2026-12-01T00:00:00.000Z'
      }
    ]
  ]);
  const mockCtx = {
    db: {},
    firestoreMod: {
      doc: (_db, col, uid) => `${col}/${uid}`,
      getDoc: async path => ({
        exists: () => store.has(path),
        data: () => store.get(path)
      }),
      setDoc: async (path, data) => {
        store.set(path, data);
      }
    }
  };

  const localBeforeLogin = createMemoryStorage({
    [STORAGE_KEYS.FRIDGE_ITEMS]: JSON.stringify([{ item_id: 'local_1', name: 'Trứng gà' }])
  });

  const res = await syncOnSignIn('uid_merge', { firebaseContext: mockCtx, storage: localBeforeLogin });
  assert.equal(res.ok, true);
  assert.equal(res.source, 'cloud');

  const mergedLocal = JSON.parse(localBeforeLogin.getItem(STORAGE_KEYS.FRIDGE_ITEMS));
  assert.deepEqual(
    mergedLocal.map(i => i.name),
    ['Trứng gà', 'Thịt bò']
  );

  const cloudDoc = store.get('users/uid_merge');
  assert.equal('user_settings' in cloudDoc, false);
  assert.deepEqual(
    cloudDoc.fridge_items.map(i => i.name),
    ['Trứng gà', 'Thịt bò']
  );
});
