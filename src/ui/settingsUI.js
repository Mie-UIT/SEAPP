import { getUserSettings, updateUserSettings } from '../services/userSettingsService.js';
import { calculateDailyTarget, MIN_ADULT_AGE } from '../services/nutritionService.js';
import { $ } from './domUtils.js';

function readFormProfile() {
  return {
    sex: $('set-sex')?.value === 'male' ? 'male' : 'female',
    age: Number($('set-age')?.value) || 25,
    height_cm: Number($('set-height')?.value) || 160,
    weight_kg: Number($('set-weight')?.value) || 55,
    activity: $('set-activity')?.value || 'moderate',
    goal: $('set-goal')?.value || 'maintain'
  };
}

function updateGoalAvailability() {
  const ageVal = Number($('set-age')?.value) || 25;
  const goalSel = $('set-goal');
  const noteEl = $('set-minor-note');
  if (!goalSel) return;

  const isMinor = ageVal < MIN_ADULT_AGE;
  Array.from(goalSel.options).forEach(opt => {
    if (opt.value !== 'maintain') {
      opt.disabled = isMinor;
    }
  });
  if (isMinor) {
    goalSel.value = 'maintain';
  }
  if (noteEl) {
    noteEl.style.display = isMinor ? 'block' : 'none';
  }
}

function updateNutritionPreview() {
  const previewEl = $('set-nutrition-preview');
  if (!previewEl) return;
  updateGoalAvailability();

  try {
    const profile = readFormProfile();
    const target = calculateDailyTarget(profile);
    previewEl.className = 'settings-preview-box';
    previewEl.innerHTML = `
      <div><strong>Mục tiêu: ${target.calories.toLocaleString('vi-VN')} kcal/ngày</strong> (TDEE: ${target.tdee.toLocaleString('vi-VN')} kcal)</div>
      <div class="settings-macros">Đạm ${target.protein_g}g · Béo ${target.fat_g}g · Tinh bột ${target.carbs_g}g</div>
    `;
  } catch (err) {
    previewEl.className = 'settings-preview-box error';
    previewEl.textContent = err?.message || 'Thông số hồ sơ chưa hợp lệ.';
  }
}

export function openSettingsModal(pushStatusText = '') {
  const modal = $('settings-modal');
  if (!modal) return;

  const settings = getUserSettings();
  if ($('set-sex')) $('set-sex').value = settings.profile.sex;
  if ($('set-age')) $('set-age').value = String(settings.profile.age);
  if ($('set-height')) $('set-height').value = String(settings.profile.height_cm);
  if ($('set-weight')) $('set-weight').value = String(settings.profile.weight_kg);
  if ($('set-activity')) $('set-activity').value = settings.profile.activity;
  if ($('set-goal')) $('set-goal').value = settings.profile.goal;
  if ($('set-servings')) $('set-servings').value = String(settings.default_servings);
  if ($('set-rem-enabled')) $('set-rem-enabled').checked = Boolean(settings.reminders.enabled);
  if ($('set-rem-days')) $('set-rem-days').value = String(settings.reminders.days_before);
  if ($('set-rem-hour')) $('set-rem-hour').value = String(settings.reminders.hour);
  if ($('set-push-status') && pushStatusText) {
    $('set-push-status').textContent = pushStatusText;
  }

  updateNutritionPreview();
  modal.classList.add('open');
  modal.setAttribute('aria-hidden', 'false');
}

export function closeSettingsModal() {
  const modal = $('settings-modal');
  if (!modal) return;
  modal.classList.remove('open');
  modal.setAttribute('aria-hidden', 'true');
}

export function bindSettingsEvents(onSaved) {
  $('btn-open-settings')?.addEventListener('click', () => openSettingsModal());
  $('settings-modal-close')?.addEventListener('click', closeSettingsModal);
  $('settings-modal')?.addEventListener('click', e => {
    if (e.target.id === 'settings-modal') closeSettingsModal();
  });

  ['set-sex', 'set-age', 'set-height', 'set-weight', 'set-activity', 'set-goal'].forEach(id => {
    $(id)?.addEventListener('input', updateNutritionPreview);
    $(id)?.addEventListener('change', updateNutritionPreview);
  });

  $('settings-form')?.addEventListener('submit', async e => {
    e.preventDefault();
    const profile = readFormProfile();
    try {
      calculateDailyTarget(profile);
    } catch (err) {
      updateNutritionPreview();
      alert(err?.message || 'Vui lòng kiểm tra lại thông tin hồ sơ dinh dưỡng.');
      return;
    }

    const updated = updateUserSettings({
      profile,
      default_servings: Number($('set-servings')?.value) || 2,
      reminders: {
        enabled: Boolean($('set-rem-enabled')?.checked),
        days_before: Number($('set-rem-days')?.value ?? 2),
        hour: Number($('set-rem-hour')?.value ?? 8)
      }
    });

    closeSettingsModal();
    if (typeof onSaved === 'function') {
      await onSaved(updated);
    }
  });
}
