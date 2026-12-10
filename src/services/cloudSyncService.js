/**
 * cloudSyncService.js - Đồng bộ dữ liệu MiauCook giữa LocalStorage và Cloud Firestore (users/{uid}).
 * Cho phép dùng thử offline trên máy (Khách) và đồng bộ khi đăng nhập ở thiết bị khác.
 */

import { STORAGE_KEYS, getStorageAdapter } from './storageService.js';
import { getFirebaseContext, getCurrentAuthUser } from './authService.js';

export const SYNC_FIELDS = [
  { key: STORAGE_KEYS.FRIDGE_ITEMS, field: 'fridge_items', fallback: [] },
  { key: STORAGE_KEYS.USER_SETTINGS, field: 'user_settings', fallback: null },
  { key: STORAGE_KEYS.ACTIVITY_LOG, field: 'activity_log', fallback: [] },
  { key: STORAGE_KEYS.WEEKLY_REPORTS, field: 'weekly_reports', fallback: [] },
  { key: STORAGE_KEYS.SHOPPING_LIST, field: 'shopping_list', fallback: [] },
  { key: 'smartbep_meal_plan', field: 'meal_plan', fallback: null }
];

let syncTimer = null;
const inFlightSyncByUid = new Map();

function safeJsonParse(raw, fallback) {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function getArrayItemKey(field, item) {
  if (!item || typeof item !== 'object') return JSON.stringify(item);
  if (field === 'fridge_items') {
    return item.item_id || `${item.name || ''}::${item.unit || ''}::${item.expiry_date || ''}`;
  }
  if (field === 'shopping_list') {
    return item.id || item.name || JSON.stringify(item);
  }
  if (field === 'activity_log') {
    return item.id || `${item.timestamp || ''}::${item.action || ''}::${item.item_name || ''}`;
  }
  if (field === 'weekly_reports') {
    return item.week_start || item.id || JSON.stringify(item);
  }
  return JSON.stringify(item);
}

function mergeArrayItems(field, cloudArr, localArr) {
  const merged = [];
  const seen = new Set();
  for (const item of [...localArr, ...cloudArr]) {
    const key = getArrayItemKey(field, item);
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(item);
  }
  return merged;
}

/**
 * Thu thập toàn bộ dữ liệu hiện tại từ LocalStorage để chuẩn bị đẩy lên Cloud.
 * @param {Object} [storage=getStorageAdapter()]
 * @returns {Object}
 */
export function collectLocalSyncPayload(storage = getStorageAdapter()) {
  const payload = {
    updated_at: new Date().toISOString()
  };
  SYNC_FIELDS.forEach(({ key, field, fallback }) => {
    const val = safeJsonParse(storage.getItem(key), fallback);
    if (val !== null && val !== undefined) {
      payload[field] = val;
    }
  });
  return payload;
}

/**
 * Áp dụng dữ liệu tải từ Cloud Firestore vào LocalStorage.
 * Gộp dữ liệu mảng (như fridge_items) để không làm mất nguyên liệu đang có trên máy trước khi đăng nhập.
 *
 * @param {Object} cloudData
 * @param {Object} [storage=getStorageAdapter()]
 * @returns {{ restoredFields: Array<string> }}
 */
export function applyCloudPayloadToLocal(cloudData, storage = getStorageAdapter()) {
  if (!cloudData || typeof cloudData !== 'object') {
    return { restoredFields: [] };
  }

  const restoredFields = [];
  SYNC_FIELDS.forEach(({ key, field, fallback }) => {
    const cloudVal = cloudData[field];
    if (cloudVal === undefined || cloudVal === null) return;

    if (Array.isArray(cloudVal)) {
      const localVal = safeJsonParse(storage.getItem(key), fallback);
      if (Array.isArray(localVal) && localVal.length > 0) {
        if (cloudVal.length === 0) return;
        const merged = mergeArrayItems(field, cloudVal, localVal);
        storage.setItem(key, JSON.stringify(merged));
        restoredFields.push(field);
        return;
      }
    }

    storage.setItem(key, JSON.stringify(cloudVal));
    restoredFields.push(field);
  });

  return { restoredFields };
}

/**
 * Đẩy dữ liệu hiện tại từ LocalStorage lên Firestore document `users/{uid}`.
 * @param {string} [uid]
 * @param {Object} [options]
 * @returns {Promise<{ ok: boolean, updated_at?: string }>}
 */
export async function pushLocalToCloud(uid = getCurrentAuthUser()?.uid, options = {}) {
  const ctx = options.firebaseContext || getFirebaseContext();
  if (!uid || !ctx?.db || !ctx?.firestoreMod) {
    return { ok: false };
  }

  const { db, firestoreMod } = ctx;
  const storage = options.storage || getStorageAdapter();
  const payload = collectLocalSyncPayload(storage);
  const docRef = firestoreMod.doc(db, 'users', uid);
  await firestoreMod.setDoc(docRef, payload, { merge: true });
  return { ok: true, updated_at: payload.updated_at };
}

/**
 * Tải dữ liệu từ Firestore `users/{uid}` về LocalStorage.
 * Nếu tài khoản trên Cloud chưa có dữ liệu (lần đầu đăng nhập), tự động đẩy dữ liệu dùng thử hiện tại lên Cloud.
 *
 * @param {string} [uid]
 * @param {Object} [options]
 * @returns {Promise<{ ok: boolean, source: 'cloud'|'local_pushed'|'none', restoredFields: Array<string> }>}
 */
export async function syncOnSignIn(uid = getCurrentAuthUser()?.uid, options = {}) {
  const ctx = options.firebaseContext || getFirebaseContext();
  if (!uid || !ctx?.db || !ctx?.firestoreMod) {
    return { ok: false, source: 'none', restoredFields: [] };
  }

  const useLock = !options.firebaseContext && !options.storage;
  if (useLock && inFlightSyncByUid.has(uid)) {
    return inFlightSyncByUid.get(uid);
  }

  const runSync = async () => {
    const { db, firestoreMod } = ctx;
    const storage = options.storage || getStorageAdapter();
    const docRef = firestoreMod.doc(db, 'users', uid);
    const snap = await firestoreMod.getDoc(docRef);

    if (!snap || !snap.exists || !snap.exists()) {
      await pushLocalToCloud(uid, { firebaseContext: ctx, storage });
      return { ok: true, source: 'local_pushed', restoredFields: [] };
    }

    const cloudData = snap.data();
    const { restoredFields } = applyCloudPayloadToLocal(cloudData, storage);

    // Đẩy lại nếu local có dữ liệu dùng thử mà cloud chưa có
    await pushLocalToCloud(uid, { firebaseContext: ctx, storage });
    return { ok: true, source: 'cloud', restoredFields };
  };

  if (!useLock) {
    return runSync();
  }

  const promise = runSync().finally(() => {
    inFlightSyncByUid.delete(uid);
  });
  inFlightSyncByUid.set(uid, promise);
  return promise;
}

/**
 * Lên lịch tự động đồng bộ lên Cloud sau khi dữ liệu thay đổi (debounce 1.2 giây).
 * @param {number} [delayMs=1200]
 */
export function scheduleCloudSync(delayMs = 1200) {
  const user = getCurrentAuthUser();
  if (!user?.uid || !getFirebaseContext()) return;

  if (syncTimer) clearTimeout(syncTimer);
  syncTimer = setTimeout(() => {
    pushLocalToCloud(user.uid).catch(err => {
      console.warn('Cloud sync failed:', err);
    });
  }, delayMs);
}
