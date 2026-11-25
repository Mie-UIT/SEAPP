/**
 * Quản lý đăng ký thiết bị ẩn danh và lịch nhắc Web Push.
 * Tuyệt đối chỉ lưu: device_id (ẩn danh), subscription, và schedules: [{ fire_at, title, body }].
 * Không lưu hồ sơ cá nhân hay dữ liệu tủ lạnh.
 */

import fs from 'node:fs';
import path from 'node:path';

const DEFAULT_STORE_PATH = process.env.PUSH_DATA_FILE || path.resolve(process.cwd(), 'server/data/subscriptions.json');

let memoryStore = new Map();

function sanitizeScheduleItem(item) {
  if (!item || typeof item !== 'object') return null;
  const fireAt = Number.isFinite(Number(item.fire_at))
    ? Number(item.fire_at)
    : Date.parse(item.fire_at);
  if (!Number.isFinite(fireAt)) return null;

  const title = String(item.title || '').trim().slice(0, 120);
  const body = String(item.body || '').trim().slice(0, 300);
  if (!title && !body) return null;

  return {
    fire_at: new Date(fireAt).toISOString(),
    title: title || 'Nhắc nhở SmartBep',
    body,
    sent: Boolean(item.sent)
  };
}

export function sanitizeSchedules(schedules = []) {
  if (!Array.isArray(schedules)) return [];
  return schedules.map(sanitizeScheduleItem).filter(Boolean);
}

export function loadSubscriptions(storePath = DEFAULT_STORE_PATH) {
  try {
    if (fs.existsSync(storePath)) {
      const parsed = JSON.parse(fs.readFileSync(storePath, 'utf8'));
      if (parsed && typeof parsed === 'object') {
        memoryStore = new Map(Object.entries(parsed));
      }
    }
  } catch {
    // Giữ nguyên memoryStore nếu đọc file lỗi
  }
  return memoryStore;
}

export function persistSubscriptions(storePath = DEFAULT_STORE_PATH) {
  try {
    const dir = path.dirname(storePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const obj = Object.fromEntries(memoryStore.entries());
    fs.writeFileSync(storePath, JSON.stringify(obj, null, 2), 'utf8');
  } catch {
    // Bỏ qua lỗi ghi đĩa nếu chạy trong môi trường read-only
  }
}

export function registerSubscription({ device_id, subscription, schedules = [] }, storePath = DEFAULT_STORE_PATH) {
  const safeDeviceId = String(device_id || '').trim();
  if (!safeDeviceId) {
    throw new Error('Thiếu device_id ẩn danh.');
  }
  if (!subscription || typeof subscription !== 'object' || !subscription.endpoint) {
    throw new Error('Thiếu thông tin Web Push subscription hợp lệ.');
  }

  const record = {
    device_id: safeDeviceId,
    subscription: {
      endpoint: String(subscription.endpoint),
      keys: subscription.keys && typeof subscription.keys === 'object' ? { ...subscription.keys } : undefined
    },
    schedules: sanitizeSchedules(schedules),
    updated_at: new Date().toISOString()
  };

  memoryStore.set(safeDeviceId, record);
  persistSubscriptions(storePath);
  return record;
}

export function updateSchedules({ device_id, schedules = [] }, storePath = DEFAULT_STORE_PATH) {
  const safeDeviceId = String(device_id || '').trim();
  if (!safeDeviceId || !memoryStore.has(safeDeviceId)) {
    return null;
  }

  const existing = memoryStore.get(safeDeviceId);
  const updated = {
    ...existing,
    schedules: sanitizeSchedules(schedules),
    updated_at: new Date().toISOString()
  };

  memoryStore.set(safeDeviceId, updated);
  persistSubscriptions(storePath);
  return updated;
}

export function unregisterSubscription(device_id, storePath = DEFAULT_STORE_PATH) {
  const safeDeviceId = String(device_id || '').trim();
  if (!safeDeviceId) return false;
  const deleted = memoryStore.delete(safeDeviceId);
  if (deleted) {
    persistSubscriptions(storePath);
  }
  return deleted;
}

export function listAllSubscriptions() {
  return Array.from(memoryStore.values());
}

export function clearMemorySubscriptions() {
  memoryStore.clear();
}
