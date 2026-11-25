/**
 * Bộ quét và gửi thông báo nhắc nhở đến hạn (Web Push).
 * Chỉ đọc { fire_at, title, body } từ danh sách đăng ký ẩn danh.
 */

import { listAllSubscriptions, persistSubscriptions } from './subscriptions.js';

/**
 * Quét các lịch nhắc đã đến hạn (fire_at <= now) và gửi qua hàm sendFn.
 *
 * @param {Object} [options]
 * @param {Date|number} [options.now=Date.now()]
 * @param {Function} [options.sendFn] - Hàm async (subscription, payload) => void
 * @returns {Promise<{ checked: number, sent: number, failed: number }>}
 */
export async function processDueReminders(options = {}) {
  const nowMs = options.now instanceof Date
    ? options.now.getTime()
    : (Number.isFinite(Number(options.now)) ? Number(options.now) : Date.now());
  const sendFn = options.sendFn || defaultNoopSender;

  const records = listAllSubscriptions();
  let checked = 0;
  let sent = 0;
  let failed = 0;
  let dirty = false;

  for (const record of records) {
    if (!Array.isArray(record.schedules)) continue;
    for (const item of record.schedules) {
      if (item.sent) continue;
      checked += 1;
      const fireMs = Date.parse(item.fire_at);
      if (Number.isFinite(fireMs) && fireMs <= nowMs) {
        try {
          await sendFn(record.subscription, {
            title: item.title,
            body: item.body,
            fire_at: item.fire_at
          });
          item.sent = true;
          item.sent_at = new Date(nowMs).toISOString();
          sent += 1;
          dirty = true;
        } catch {
          failed += 1;
        }
      }
    }
  }

  if (dirty) {
    persistSubscriptions();
  }

  return { checked, sent, failed };
}

async function defaultNoopSender(_subscription, payload) {
  // Khi triển khai thực tế có thể kết hợp thư viện `web-push` với VAPID keys trong .env
  return payload;
}
