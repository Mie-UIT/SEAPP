import test from 'node:test';
import assert from 'node:assert/strict';
import {
  registerSubscription,
  updateSchedules,
  unregisterSubscription,
  listAllSubscriptions,
  clearMemorySubscriptions
} from './push/subscriptions.js';
import { processDueReminders } from './push/sendReminders.js';

test('1. Đăng ký thiết bị ẩn danh, cập nhật lịch và hủy (không lưu hồ sơ cá nhân)', () => {
  clearMemorySubscriptions();

  const record = registerSubscription({
    device_id: 'anon-dev-123',
    subscription: { endpoint: 'https://push.example/123', keys: { p256dh: 'k1', auth: 'k2' } },
    schedules: [
      { fire_at: '2026-11-26T09:00:00.000Z', title: 'Nhắc hạn dùng', body: 'Rau ngót sắp hết hạn' }
    ]
  }, 'server/data/test_subscriptions.json');

  assert.equal(record.device_id, 'anon-dev-123');
  assert.equal(record.schedules.length, 1);
  assert.equal(record.profile, undefined);

  const updated = updateSchedules({
    device_id: 'anon-dev-123',
    schedules: [
      { fire_at: '2026-11-25T08:00:00.000Z', title: 'Nhắc sớm', body: 'Thịt bò còn 1 ngày' },
      { fire_at: '2026-11-28T08:00:00.000Z', title: 'Nhắc sau', body: 'Cà chua còn 2 ngày' }
    ]
  }, 'server/data/test_subscriptions.json');

  assert.equal(updated.schedules.length, 2);
  assert.equal(listAllSubscriptions().length, 1);
});

test('2. Quét và gửi các lịch nhắc đến hạn (processDueReminders)', async () => {
  const sentPayloads = [];
  const result = await processDueReminders({
    now: new Date('2026-11-26T10:00:00.000Z'),
    sendFn: async (_sub, payload) => {
      sentPayloads.push(payload);
    }
  });

  assert.equal(result.checked, 2);
  assert.equal(result.sent, 1);
  assert.equal(sentPayloads.length, 1);
  assert.equal(sentPayloads[0].title, 'Nhắc sớm');

  const removed = unregisterSubscription('anon-dev-123', 'server/data/test_subscriptions.json');
  assert.equal(removed, true);
  clearMemorySubscriptions();
});
