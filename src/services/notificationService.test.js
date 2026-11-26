import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getOrCreateDeviceId,
  syncExpiryReminders,
  clearShownNotificationTags
} from './notificationService.js';

test('1. Tạo mã thiết bị ẩn danh nhất quán', () => {
  const id1 = getOrCreateDeviceId();
  const id2 = getOrCreateDeviceId();
  assert.ok(id1.startsWith('dev_'));
  assert.equal(id1, id2);
});

test('2. syncExpiryReminders tính lịch nhắc và đồng bộ lên Push Server ẩn danh', async () => {
  clearShownNotificationTags();
  let capturedBody = null;

  const mockFetch = async (url, init) => {
    assert.equal(url, 'http://localhost:3001/api/push/schedule');
    capturedBody = JSON.parse(init.body);
    return { ok: true };
  };

  const result = await syncExpiryReminders({
    fridgeItems: [
      { ingredient_id: 'ing_001', name: 'Rau ngót', remaining_days: 1 },
      { ingredient_id: 'ing_002', name: 'Trứng gà', remaining_days: 5 }
    ],
    settings: { enabled: true, days_before: 2, hour: 8 },
    serverUrl: 'http://localhost:3001',
    now: new Date('2026-11-26T09:00:00'),
    fetchFn: mockFetch
  });

  assert.equal(result.scheduledCount, 2);
  assert.equal(result.syncedToServer, true);
  assert.ok(capturedBody.device_id);
  assert.equal(capturedBody.schedules.length, 2);
  assert.equal(capturedBody.profile, undefined);
});

