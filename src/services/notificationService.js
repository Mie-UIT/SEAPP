/**
 * Service Quản lý Thông báo & Popup trên Điện thoại / Trình duyệt (Notification Service)
 * - Xin quyền Notification API
 * - Hiện popup nhắc hạn sử dụng qua ServiceWorkerRegistration.showNotification (ưu tiên cho PWA trên mobile)
 *   hoặc fallback về Web Notification API
 * - Đồng bộ lịch nhắc { fire_at, title, body } với Push Server ẩn danh (nếu có cấu hình)
 */

import { buildReminderSchedule } from './reminderSchedule.js';
import { toDisplayText } from './i18nService.js';

export const ANON_DEVICE_ID_KEY = 'smartbep_anon_device_id';
export const SHOWN_TAGS_KEY = 'smartbep_shown_notification_tags';

let inMemoryDeviceId = null;
let inMemoryShownTags = {};

function getStorage() {
  if (typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
    return window.localStorage;
  }
  return null;
}

/**
 * Lấy hoặc tạo mã thiết bị ẩn danh (không chứa thông tin cá nhân).
 * @returns {string}
 */
export function getOrCreateDeviceId() {
  const storage = getStorage();
  if (storage) {
    const existing = storage.getItem(ANON_DEVICE_ID_KEY);
    if (existing) return existing;
    const generated = `dev_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    storage.setItem(ANON_DEVICE_ID_KEY, generated);
    return generated;
  }
  if (!inMemoryDeviceId) {
    inMemoryDeviceId = `dev_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  }
  return inMemoryDeviceId;
}

function getShownTags() {
  const storage = getStorage();
  if (storage) {
    try {
      const raw = storage.getItem(SHOWN_TAGS_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }
  return inMemoryShownTags;
}

function markTagShown(tag, nowMs = Date.now()) {
  if (!tag) return;
  const tags = getShownTags();
  tags[tag] = nowMs;
  const storage = getStorage();
  if (storage) {
    try {
      storage.setItem(SHOWN_TAGS_KEY, JSON.stringify(tags));
      return;
    } catch {
      // Fallback sang bộ nhớ tạm
    }
  }
  inMemoryShownTags = tags;
}

export function clearShownNotificationTags() {
  inMemoryShownTags = {};
  const storage = getStorage();
  if (storage) {
    storage.removeItem(SHOWN_TAGS_KEY);
  }
}

let inAppNotifier = null;
const activeInAppTimers = [];

export function setInAppNotifier(fn) {
  inAppNotifier = typeof fn === 'function' ? fn : null;
}

export function clearInAppReminderTimers() {
  while (activeInAppTimers.length > 0) {
    clearTimeout(activeInAppTimers.pop());
  }
}

export function getNotificationStatusInfo() {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return { permission: 'unsupported', isIOSNeedsInstall: false };
  }
  const ua = navigator.userAgent || '';
  const isIOS = /iPad|iPhone|iPod/.test(ua);
  const isStandalone = window.matchMedia?.('(display-mode: standalone)')?.matches || navigator.standalone === true;
  if (isIOS && !isStandalone) {
    return { permission: 'unsupported', isIOSNeedsInstall: true };
  }
  const perm = typeof Notification !== 'undefined' ? Notification.permission : 'unsupported';
  return { permission: perm, isIOSNeedsInstall: false };
}

/**
 * Xin quyền hiển thị thông báo trên điện thoại / trình duyệt.
 * @returns {Promise<'granted'|'denied'|'default'|'unsupported'>}
 */
export async function requestExpiryNotificationPermission() {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return 'unsupported';
  }
  if (Notification.permission === 'granted' || Notification.permission === 'denied') {
    return Notification.permission;
  }
  return await Notification.requestPermission();
}

/**
 * Hiện popup thông báo hệ thống (ưu tiên Service Worker để hiện chuẩn trên PWA mobile).
 * @param {Object} payload
 * @param {string} payload.title
 * @param {string} payload.body
 * @param {string} [payload.tag]
 * @param {boolean} [payload.dedupe=true]
 * @param {boolean} [payload.requireInteraction=false]
 * @param {Array<number>} [payload.vibrate]
 * @returns {Promise<boolean>}
 */
export async function showLocalPopupNotification({
  title,
  body,
  tag = '',
  dedupe = true,
  requireInteraction = false,
  vibrate = null
} = {}) {
  if (!title && !body) return false;
  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return false;
  }
  if (Notification.permission !== 'granted') {
    return false;
  }

  if (dedupe && tag) {
    const shown = getShownTags();
    if (shown[tag]) return false;
  }

  const displayTitle = toDisplayText(title || 'MiauCook') || 'MiauCook';
  const displayBody = toDisplayText(body || '');

  const options = {
    body: displayBody,
    tag: tag || undefined,
    icon: './public/icon/icon-192.png',
    badge: './public/icon/badge-cat.png',
    requireInteraction: Boolean(requireInteraction),
    ...(Array.isArray(vibrate) ? { vibrate } : {})
  };

  let displayed = false;
  if (typeof navigator !== 'undefined' && navigator.serviceWorker?.getRegistration) {
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && reg.active && typeof reg.showNotification === 'function') {
        await reg.showNotification(displayTitle, options);
        displayed = true;
      }
    } catch {
      // Fallback sang Notification trực tiếp bên dưới
    }
  }

  if (!displayed) {
    new Notification(displayTitle, options);
    displayed = true;
  }

  if (displayed && tag) {
    markTagShown(tag);
  }
  if (inAppNotifier) {
    try {
      inAppNotifier({ title: displayTitle, body: displayBody });
    } catch {}
  }
  return displayed;
}

/**
 * Tính lịch nhắc hạn dùng và hiện popup cho các nhắc nhở đến hạn ngay lập tức;
 * nếu có serverUrl thì đồng bộ lịch { fire_at, title, body } lên Push Server ẩn danh.
 *
 * @param {Object} params
 * @param {Array<Object>} params.fridgeItems
 * @param {Object} params.settings - { enabled, days_before, hour }
 * @param {string} [params.serverUrl=''] - Ví dụ 'http://localhost:3001'
 * @param {Date|number} [params.now=new Date()]
 * @param {Function} [params.fetchFn=globalThis.fetch]
 * @returns {Promise<{ scheduledCount: number, shownCount: number, syncedToServer: boolean, schedule: Array }>}
 */
export async function syncExpiryReminders({
  fridgeItems = [],
  settings,
  serverUrl = '',
  now = new Date(),
  fetchFn = globalThis.fetch
} = {}) {
  const nowDate = now instanceof Date ? now : new Date(now);
  if (!settings || !settings.enabled) {
    return { scheduledCount: 0, shownCount: 0, syncedToServer: false, schedule: [] };
  }

  const normalizedItems = fridgeItems.filter(it => it && (it.ingredient_id || it.item_id)).map(it => ({
    ingredient_id: it.ingredient_id || it.item_id,
    name: it.name || 'Nguyên liệu',
    remaining_days: Number(it.remaining_days)
  }));

  const rawSchedule = buildReminderSchedule(normalizedItems, settings, nowDate);
  const customMinute = Number.isFinite(Number(settings.minute)) ? Math.min(59, Math.max(0, Math.round(Number(settings.minute)))) : null;
  const customTitleTpl = String(settings.custom_title || '').trim();
  const customBodyTpl = String(settings.custom_message || '').trim();

  const schedule = rawSchedule.map(item => {
    const fireAt = new Date(item.fire_at);
    if (customMinute !== null && fireAt.getTime() > nowDate.getTime() + 5000) {
      fireAt.setMinutes(customMinute, 0, 0);
    }
    const ingName = item.name || 'Nguyên liệu';
    const title = customTitleTpl ? customTitleTpl.replace(/\{name\}/gi, ingName) : item.title;
    const body = customBodyTpl ? customBodyTpl.replace(/\{name\}/gi, ingName) : item.body;
    return {
      ...item,
      fire_at: fireAt,
      title,
      body
    };
  });

  let shownCount = 0;
  clearInAppReminderTimers();

  for (const item of schedule) {
    const delayMs = item.fire_at.getTime() - nowDate.getTime();
    if (delayMs <= 5000) {
      const ok = await showLocalPopupNotification({
        title: item.title,
        body: item.body,
        tag: item.tag
      });
      if (ok) shownCount += 1;
    } else if (delayMs <= 86400000 && typeof window !== 'undefined') {
      const tId = setTimeout(() => {
        showLocalPopupNotification({
          title: item.title,
          body: item.body,
          tag: item.tag
        }).catch(() => {});
      }, delayMs);
      if (typeof tId?.unref === 'function') tId.unref();
      activeInAppTimers.push(tId);
    }
  }

  let syncedToServer = false;
  if (serverUrl && typeof fetchFn === 'function') {
    try {
      const deviceId = getOrCreateDeviceId();
      const payload = {
        device_id: deviceId,
        schedules: schedule.map(s => ({
          fire_at: s.fire_at.toISOString(),
          title: s.title,
          body: s.body
        }))
      };
      const res = await fetchFn(`${serverUrl.replace(/\/$/, '')}/api/push/schedule`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      syncedToServer = Boolean(res && res.ok);
    } catch {
      syncedToServer = false;
    }
  }

  return {
    scheduledCount: schedule.length,
    shownCount,
    syncedToServer,
    schedule
  };
}

