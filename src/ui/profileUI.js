import { calculateDailyTarget, MIN_AGE, MIN_ADULT_AGE, MAX_AGE } from '../services/nutritionService.js';
import { getUserSettings, updateUserSettings } from '../services/userSettingsService.js';
import { $, esc } from './domUtils.js';

const ACTIVITY_OPTIONS = [
  { value: 'sedentary', label: 'Ít vận động', desc: 'Ít vận động (ngồi nhiều)' },
  { value: 'light', label: 'Vận động nhẹ', desc: 'Vận động nhẹ (1–3 buổi/tuần)' },
  { value: 'moderate', label: 'Vận động vừa', desc: 'Vận động vừa (3–5 buổi/tuần)' },
  { value: 'active', label: 'Vận động nhiều', desc: 'Vận động nhiều (6–7 buổi/tuần)' },
  { value: 'very_active', label: 'Rất năng động', desc: 'Lao động nặng hoặc tập 2 lần/ngày' }
];

const GOAL_LABELS = {
  lose: 'Giảm cân',
  maintain: 'Giữ cân',
  gain: 'Tăng cân'
};

let returnScreenId = 'dashboard-screen';
let hasUserEdited = false;

function formatKcal(num) {
  return Math.round(Number(num || 0)).toLocaleString('vi-VN');
}

function formatBmiVi(bmi) {
  return bmi.toFixed(1).replace('.', ',');
}

function getSelectedGoal() {
  const activeBtn = document.querySelector('#prof-goal-pills .goal-pill.active');
  return activeBtn?.dataset.goal || 'maintain';
}

function setSelectedGoal(goal) {
  const btns = document.querySelectorAll('#prof-goal-pills .goal-pill');
  btns.forEach(btn => {
    btn.classList.toggle('active', btn.dataset.goal === goal);
  });
}

function updateActivityDesc() {
  const sel = $('prof-activity');
  const descEl = $('prof-activity-desc');
  if (!sel || !descEl) return;
  const found = ACTIVITY_OPTIONS.find(opt => opt.value === sel.value) || ACTIVITY_OPTIONS[1];
  descEl.textContent = found.desc;
}

function clearFieldStates() {
  ['prof-age', 'prof-sex', 'prof-height', 'prof-weight'].forEach(id => {
    const el = $(id);
    if (!el) return;
    el.classList.remove('input-error', 'input-updated');
  });
}

function showInlineAlert(elId, message) {
  const box = $(elId);
  if (!box) return;
  if (!message) {
    box.style.display = 'none';
    box.innerHTML = '';
    return;
  }
  box.style.display = 'flex';
  box.innerHTML = `
    <span class="profile-alert-icon" aria-hidden="true">!</span>
    <span class="profile-alert-text">${esc(message)}</span>
  `;
}

export function evaluateAndRenderProfile() {
  const ageRaw = $('prof-age')?.value.trim() ?? '';
  const sexRaw = $('prof-sex')?.value ?? '';
  const heightRaw = $('prof-height')?.value.trim() ?? '';
  const weightRaw = $('prof-weight')?.value.trim() ?? '';
  const activity = $('prof-activity')?.value || 'light';

  updateActivityDesc();
  clearFieldStates();
  showInlineAlert('prof-age-alert', '');
  showInlineAlert('prof-bmi-alert', '');

  const previewCard = $('prof-preview-card');
  const previewBadge = $('prof-updated-badge');
  const previewValue = $('prof-preview-kcal');
  const previewSub = $('prof-preview-sub');
  const previewTdee = $('prof-preview-tdee');
  const saveBtn = $('prof-save-btn');

  if (previewBadge) {
    previewBadge.style.display = hasUserEdited ? 'inline-flex' : 'none';
  }

  const age = Number(ageRaw);
  const height = Number(heightRaw);
  const weight = Number(weightRaw);

  // Kiểm tra trường hợp dưới 17 tuổi theo đúng Figma Screen 3
  if (ageRaw !== '' && Number.isFinite(age) && age < MIN_AGE) {
    $('prof-age')?.classList.add('input-error');
    showInlineAlert(
      'prof-age-alert',
      `SmartBếp hiện chỉ phục vụ người từ ${MIN_AGE} tuổi trở lên. Bạn hãy nhờ người lớn hỗ trợ nhé.`
    );
    if (previewCard) previewCard.style.display = 'none';
    if (saveBtn) {
      saveBtn.disabled = true;
      saveBtn.textContent = 'Tắt';
    }
    return { valid: false };
  }

  // Tuổi 17 (vị thành niên): chỉ hỗ trợ Giữ cân theo nutritionService
  const isMinor = ageRaw !== '' && Number.isFinite(age) && age >= MIN_AGE && age < MIN_ADULT_AGE;
  document.querySelectorAll('#prof-goal-pills .goal-pill').forEach(btn => {
    if (btn.dataset.goal !== 'maintain') {
      btn.disabled = isMinor;
    }
  });
  if (isMinor && getSelectedGoal() !== 'maintain') {
    setSelectedGoal('maintain');
  }

  const goal = getSelectedGoal();
  if (previewCard) previewCard.style.display = 'block';

  const setInvalidPreview = (msg = '') => {
    if (msg) showInlineAlert('prof-bmi-alert', msg);
    if (previewValue) previewValue.textContent = '- kcal/ngày';
    if (previewSub) previewSub.style.display = 'none';
    if (previewTdee) previewTdee.style.display = 'none';
    if (previewBadge) previewBadge.style.display = 'none';
    if (saveBtn) {
      saveBtn.disabled = true;
      saveBtn.textContent = 'Tắt';
    }
  };

  if (!ageRaw || !sexRaw || !heightRaw || !weightRaw) {
    setInvalidPreview('');
    return { valid: false };
  }

  if (!Number.isFinite(age) || age > MAX_AGE) {
    $('prof-age')?.classList.add('input-error');
    setInvalidPreview(`Tuổi cần nằm trong khoảng ${MIN_AGE} đến ${MAX_AGE}.`);
    return { valid: false };
  }

  if (!Number.isFinite(height) || height < 100 || height > 250) {
    $('prof-height')?.classList.add('input-error');
    setInvalidPreview('Chiều cao cần nằm trong khoảng 100 đến 250 cm.');
    return { valid: false };
  }

  if (!Number.isFinite(weight) || weight < 30 || weight > 300) {
    $('prof-weight')?.classList.add('input-error');
    setInvalidPreview('Cân nặng cần nằm trong khoảng 30 đến 300 kg.');
    return { valid: false };
  }

  const profile = {
    sex: sexRaw === 'male' ? 'male' : 'female',
    age,
    height_cm: height,
    weight_kg: weight,
    activity,
    goal
  };

  try {
    const target = calculateDailyTarget(profile);
    if (previewValue) previewValue.textContent = `${formatKcal(target.calories)} kcal/ngày`;
    if (previewSub) previewSub.style.display = 'block';
    if (previewTdee) {
      previewTdee.style.display = 'block';
      previewTdee.textContent = `TDEE: ${formatKcal(target.tdee)} kcal · ${GOAL_LABELS[goal] || 'Giữ cân'}`;
    }
    if (saveBtn) {
      saveBtn.disabled = false;
      saveBtn.textContent = 'Lưu hồ sơ';
    }
    return { valid: true, profile, target };
  } catch (err) {
    if (err?.code === 'UNDERWEIGHT_LOSE_GOAL') {
      const bmi = weight / (height / 100) ** 2;
      $('prof-weight')?.classList.add('input-error');
      setInvalidPreview(
        `BMI của bạn đang thấp (${formatBmiVi(bmi)}). Giảm cân lúc này có thể không tốt cho sức khỏe, bạn hãy chọn "Giữ cân" hoặc "Tăng cân".`
      );
      return { valid: false };
    }
    setInvalidPreview(err?.message || 'Thông tin hồ sơ chưa hợp lệ.');
    return { valid: false };
  }
}

export function openProfileScreen(fromScreen = 'dashboard-screen') {
  returnScreenId = fromScreen || 'dashboard-screen';
  hasUserEdited = false;

  const settings = getUserSettings();
  const p = settings.profile || {};

  if ($('prof-age')) $('prof-age').value = p.age ? String(p.age) : '';
  if ($('prof-sex')) $('prof-sex').value = p.sex || 'female';
  if ($('prof-height')) $('prof-height').value = p.height_cm ? String(p.height_cm) : '';
  if ($('prof-weight')) $('prof-weight').value = p.weight_kg ? String(p.weight_kg) : '';
  if ($('prof-activity')) $('prof-activity').value = p.activity || 'light';
  setSelectedGoal(p.goal || 'maintain');

  evaluateAndRenderProfile();
  window.showScreen('profile-screen');
}

export function bindProfileEvents(onSaved) {
  $('prof-back-btn')?.addEventListener('click', () => {
    window.showScreen(returnScreenId || 'dashboard-screen');
  });

  ['prof-age', 'prof-sex', 'prof-height', 'prof-weight', 'prof-activity'].forEach(id => {
    const el = $(id);
    if (!el) return;
    const handleEdit = () => {
      hasUserEdited = true;
      evaluateAndRenderProfile();
      if (!el.classList.contains('input-error') && el.tagName === 'INPUT') {
        el.classList.add('input-updated');
      }
    };
    el.addEventListener('input', handleEdit);
    el.addEventListener('change', handleEdit);
  });

  $('prof-goal-pills')?.addEventListener('click', e => {
    const btn = e.target.closest('.goal-pill');
    if (!btn || btn.disabled) return;
    hasUserEdited = true;
    setSelectedGoal(btn.dataset.goal);
    evaluateAndRenderProfile();
  });

  $('profile-form')?.addEventListener('submit', async e => {
    e.preventDefault();
    const res = evaluateAndRenderProfile();
    if (!res.valid) return;

    const currentSettings = getUserSettings();
    const updated = updateUserSettings({
      profile: res.profile,
      default_servings: currentSettings.default_servings || 2,
      reminders: currentSettings.reminders || {
        enabled: true,
        days_before: 1,
        hour: 8
      }
    });

    hasUserEdited = false;

    if (typeof onSaved === 'function') {
      await onSaved(updated);
    }
    window.showScreen(returnScreenId || 'dashboard-screen');
  });
}
