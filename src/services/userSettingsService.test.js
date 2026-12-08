import test from 'node:test';
import assert from 'node:assert/strict';
import { getStorageAdapter } from './storageService.js';
import {
  getUserSettings,
  updateUserSettings,
  resetUserSettings,
  hasCompletedInitialProfile,
  getServingsForMealSlot
} from './userSettingsService.js';

test('userSettingsService: lưu và đọc meal_servings (sáng/trưa/tối) & profile_completed', () => {
  getStorageAdapter().clear();

  assert.equal(hasCompletedInitialProfile(), false);
  assert.equal(getServingsForMealSlot('sang'), 2);

  updateUserSettings({
    profile: { age: 22, sex: 'male', height_cm: 172, weight_kg: 65, activity: 'moderate', goal: 'maintain' },
    meal_servings: { sang: 1, trua: 3, toi: 4 },
    profile_completed: true
  });

  assert.equal(hasCompletedInitialProfile(), true);
  assert.equal(getServingsForMealSlot('sang'), 1);
  assert.equal(getServingsForMealSlot('trua'), 3);
  assert.equal(getServingsForMealSlot('toi'), 4);
  assert.deepEqual(getUserSettings().meal_servings, { sang: 1, trua: 3, toi: 4 });

  resetUserSettings();
  assert.equal(hasCompletedInitialProfile(), false);
});

