import { calculateDailyTarget, MIN_AGE, MIN_ADULT_AGE, MAX_AGE } from '../services/nutritionService.js';
import { getUserSettings, updateUserSettings, hasCompletedInitialProfile } from '../services/userSettingsService.js';
import { $, esc } from './domUtils.js';

const DEFAULT_PROFILE_AVATAR = './public/icon/cat_icon.png';
const PROFILE_AVATAR_STORAGE_KEY = 'miaucook_profile_avatar';

/**
 * Danh sách ảnh đại diện mặc định cho phép người dùng chọn.
 * Thêm các icon mặc định mới vào mảng này (cùng thư mục ./public/icon/).
 */
export const PROFILE_AVATAR_OPTIONS = [
  { id: 'cat_default', src: './public/icon/cat_icon.png', label: 'Miau' },
  { id: 'cat_chef', src: './public/icon/icon_01_meo.png', label: 'Mèo đầu bếp' },
  { id: 'avatar_dog', src: './public/icon/icon_02_cho.png', label: 'Cún' },
  { id: 'avatar_bird', src: './public/icon/icon_03_chim-con.png', label: 'Chim' },
  { id: 'avatar_panda', src: './public/icon/icon_04_gau-truc.png', label: 'Gấu trúc' },
  { id: 'avatar_bunny', src: './public/icon/icon_05_tho.png', label: 'Thỏ' },
  { id: 'avatar_dino', src: './public/icon/icon_07_khung-long.png', label: 'Khủng Long' },
  { id: 'avatar_cuu', src: './public/icon/icon_08_cuu.png', label: 'Cừu' },
  { id: 'avatar_shiba', src: './public/icon/icon_09_shiba.png', label: 'Shiba' },
  { id: 'avatar_hamster', src: './public/icon/icon_10_chuot-hamster.png', label: 'Hamster' },
  { id: 'avatar_cat_01', src: './public/icon/avatar_cat_01_fork-spoon.png', label: 'Mèo nĩa thìa' },
  { id: 'avatar_cat_02', src: './public/icon/avatar_cat_02_heart.png', label: 'Mèo thả tim' },
  { id: 'avatar_cat_03', src: './public/icon/avatar_cat_03_peek.png', label: 'Mèo ló đầu' },
  { id: 'avatar_cat_04', src: './public/icon/avatar_cat_04_sleep.png', label: 'Mèo ngủ gật' },
  { id: 'avatar_cat_05', src: './public/icon/avatar_cat_05_sunglasses.png', label: 'Mèo kính râm' },
  { id: 'avatar_cat_06', src: './public/icon/avatar_cat_06_frog-hood.png', label: 'Mèo mũ ếch' },
  { id: 'avatar_cat_07', src: './public/icon/avatar_cat_07_boba.png', label: 'Mèo trà sữa' },
  { id: 'avatar_cat_08', src: './public/icon/avatar_cat_08_witch.png', label: 'Mèo phù thủy' },
  { id: 'avatar_cat_09', src: './public/icon/avatar_cat_09_in-cup.png', label: 'Mèo trong cốc' },
  { id: 'avatar_cat_10', src: './public/icon/avatar_cat_10_fish.png', label: 'Mèo ôm cá' },
  { id: 'avatar_cat_11', src: './public/icon/avatar_cat_11_crown.png', label: 'Mèo vương miện' },
  { id: 'avatar_cat_12', src: './public/icon/avatar_cat_12_headphones.png', label: 'Mèo nghe nhạc' },
  { id: 'avatar_cat_13', src: './public/icon/avatar_cat_13_hoodie.png', label: 'Mèo áo hoodie' },
  { id: 'avatar_cat_14', src: './public/icon/avatar_cat_14_shy.png', label: 'Mèo ngại ngùng' },
  { id: 'avatar_cat_15', src: './public/icon/avatar_cat_15_carrot.png', label: 'Mèo cà rốt' },
  { id: 'avatar_cat_16', src: './public/icon/avatar_cat_16_chick.png', label: 'Mèo gà con' },
  { id: 'avatar_cat_17', src: './public/icon/avatar_cat_17_in-box.png', label: 'Mèo trong hộp' },
  { id: 'avatar_cat_18', src: './public/icon/avatar_cat_18_flowers.png', label: 'Mèo cài hoa' },
  { id: 'avatar_cat_19', src: './public/icon/avatar_cat_19_lying.png', label: 'Mèo nằm lười' },
  { id: 'avatar_cat_20', src: './public/icon/avatar_cat_20_happy-sprout.png', label: 'Mèo mầm cây' }
];

function isAllowedAvatarSrc(src) {
  return PROFILE_AVATAR_OPTIONS.some(opt => opt.src === src);
}

function getProfileAvatar() {
  try {
    const saved = localStorage.getItem(PROFILE_AVATAR_STORAGE_KEY) || '';
    return isAllowedAvatarSrc(saved) ? saved : '';
  } catch {
    return '';
  }
}

function setProfileAvatar(src) {
  try {
    if (!src || !isAllowedAvatarSrc(src) || src === DEFAULT_PROFILE_AVATAR) {
      localStorage.removeItem(PROFILE_AVATAR_STORAGE_KEY);
    } else {
      localStorage.setItem(PROFILE_AVATAR_STORAGE_KEY, src);
    }
  } catch {
    // Bỏ qua nếu trình duyệt chặn localStorage
  }
}

function renderProfileAvatar() {
  const custom = getProfileAvatar();
  const src = custom || DEFAULT_PROFILE_AVATAR;
  const headerImg = $('header-profile-avatar');
  const profImg = $('prof-avatar-img');
  const resetBtn = $('prof-avatar-reset-btn');
  if (headerImg) headerImg.src = src;
  if (profImg) profImg.src = src;
  if (resetBtn) resetBtn.style.display = custom && custom !== DEFAULT_PROFILE_AVATAR ? 'inline-block' : 'none';
}

function renderProfileAvatarModalGrid() {
  const grid = $('profile-avatar-grid');
  if (!grid) return;
  const activeSrc = getProfileAvatar() || DEFAULT_PROFILE_AVATAR;
  grid.innerHTML = PROFILE_AVATAR_OPTIONS.map(opt => {
    const isActive = opt.src === activeSrc;
    return `
      <button type="button" class="profile-avatar-option ${isActive ? 'active' : ''}" data-avatar-src="${esc(opt.src)}">
        <img src="${esc(opt.src)}" alt="${esc(opt.label)}" />
        <span>${esc(opt.label)}</span>
      </button>
    `;
  }).join('');
}

function openProfileAvatarModal() {
  const modal = $('profile-avatar-modal');
  if (!modal) return;
  renderProfileAvatarModalGrid();
  modal.classList.add('open');
  modal.setAttribute('aria-hidden', 'false');
}

function closeProfileAvatarModal() {
  const modal = $('profile-avatar-modal');
  if (!modal) return;
  modal.classList.remove('open');
  modal.setAttribute('aria-hidden', 'true');
}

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
  return activeBtn?.dataset.goal || '';
}

function setSelectedGoal(goal) {
  const btns = document.querySelectorAll('#prof-goal-pills .goal-pill');
  btns.forEach(btn => {
    btn.classList.toggle('active', Boolean(goal) && btn.dataset.goal === goal);
  });
}

function updateActivityDesc() {
  const sel = $('prof-activity');
  const descEl = $('prof-activity-desc');
  if (!sel || !descEl) return;
  if (!sel.value) {
    descEl.textContent = '';
    return;
  }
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
  const activity = $('prof-activity')?.value || '';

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
      `MiauCook hiện chỉ phục vụ người từ ${MIN_AGE} tuổi trở lên. Bạn hãy nhờ người lớn hỗ trợ nhé.`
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

  if (!ageRaw || !sexRaw || !heightRaw || !weightRaw || !activity || !goal) {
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

function setProfileMealServingValue(slot, value) {
  const n = Math.min(20, Math.max(1, Math.round(Number(value) || 2)));
  const input = $(`prof-servings-${slot}`);
  const valEl = $(`prof-servings-${slot}-val`);
  if (input) input.value = String(n);
  if (valEl) valEl.textContent = String(n);
  const box = document.querySelector(`.profile-meal-serving-box[data-meal-slot="${slot}"]`);
  const minusBtn = box?.querySelector('.prof-serving-btn[data-delta="-1"]');
  if (minusBtn) minusBtn.disabled = n <= 1;
}

function syncProfileCustomDropdown(hiddenId, displayId, listId, value, placeholder = '') {
  const val = String(value || '');
  const hidden = $(hiddenId);
  const display = $(displayId);
  const list = $(listId);
  if (hidden) hidden.value = val;
  if (list) {
    let matchedText = '';
    list.querySelectorAll('.autocomplete-item').forEach(item => {
      const isMatch = Boolean(val) && item.dataset.value === val;
      item.classList.toggle('active', isMatch);
      if (isMatch) {
        matchedText = item.querySelector('span')?.textContent || item.textContent || '';
      }
    });
    if (display) {
      if (matchedText) {
        display.textContent = matchedText;
        display.classList.remove('placeholder');
      } else if (placeholder) {
        display.textContent = placeholder;
        display.classList.add('placeholder');
      }
    }
  }
}

export function openProfileScreen(fromScreen = 'dashboard-screen', options = {}) {
  returnScreenId = fromScreen || 'dashboard-screen';
  hasUserEdited = false;
  const isOnboarding = Boolean(options.isOnboarding);
  const isFreshOnboarding = isOnboarding || !hasCompletedInitialProfile();

  const settings = getUserSettings();
  const p = settings.profile || {};
  const ms = settings.meal_servings || {};
  const displayName = String(settings.display_name || '').trim();

  if ($('prof-display-name')) $('prof-display-name').value = displayName;
  if ($('prof-screen-title')) {
    $('prof-screen-title').textContent = displayName ? `Hồ sơ của ${displayName}` : 'Hồ sơ của bạn';
  }

  if (isFreshOnboarding) {
    if ($('prof-age')) $('prof-age').value = '';
    syncProfileCustomDropdown('prof-sex', 'prof-sex-display', 'prof-sex-list', '', 'Chọn giới tính');
    if ($('prof-height')) $('prof-height').value = '';
    if ($('prof-weight')) $('prof-weight').value = '';
    syncProfileCustomDropdown('prof-activity', 'prof-activity-display', 'prof-activity-list', '', 'Chọn mức vận động');
    setSelectedGoal('');
  } else {
    if ($('prof-age')) $('prof-age').value = p.age ? String(p.age) : '';
    syncProfileCustomDropdown('prof-sex', 'prof-sex-display', 'prof-sex-list', p.sex || 'female', 'Chọn giới tính');
    if ($('prof-height')) $('prof-height').value = p.height_cm ? String(p.height_cm) : '';
    if ($('prof-weight')) $('prof-weight').value = p.weight_kg ? String(p.weight_kg) : '';
    syncProfileCustomDropdown('prof-activity', 'prof-activity-display', 'prof-activity-list', p.activity || 'light', 'Chọn mức vận động');
    setSelectedGoal(p.goal || 'maintain');
  }
  setProfileMealServingValue('sang', ms.sang || settings.default_servings || 2);
  setProfileMealServingValue('trua', ms.trua || settings.default_servings || 2);
  setProfileMealServingValue('toi', ms.toi || settings.default_servings || 2);

  const onboardingNote = $('prof-onboarding-note');
  const backBtn = $('prof-back-btn');
  if (onboardingNote) onboardingNote.style.display = isOnboarding ? 'block' : 'none';
  if (backBtn) backBtn.style.visibility = isOnboarding ? 'hidden' : 'visible';

  evaluateAndRenderProfile();
  renderProfileAvatar();
  window.showScreen('profile-screen');
}

export function bindProfileEvents(onSaved) {
  renderProfileAvatar();

  $('prof-avatar-btn')?.addEventListener('click', openProfileAvatarModal);
  $('prof-avatar-change-btn')?.addEventListener('click', openProfileAvatarModal);
  $('prof-avatar-reset-btn')?.addEventListener('click', () => {
    setProfileAvatar('');
    renderProfileAvatar();
  });
  $('profile-avatar-modal-close')?.addEventListener('click', closeProfileAvatarModal);
  $('profile-avatar-modal')?.addEventListener('click', e => {
    if (e.target === $('profile-avatar-modal')) closeProfileAvatarModal();
  });
  $('profile-avatar-grid')?.addEventListener('click', e => {
    const btn = e.target.closest('.profile-avatar-option');
    if (!btn) return;
    const src = btn.dataset.avatarSrc || '';
    setProfileAvatar(src);
    renderProfileAvatar();
    closeProfileAvatarModal();
  });

  $('prof-back-btn')?.addEventListener('click', () => {
    window.showScreen(returnScreenId || 'dashboard-screen');
  });

  const closeAllProfileDropdowns = () => {
    [
      ['prof-sex-display', 'prof-sex-list'],
      ['prof-activity-display', 'prof-activity-list']
    ].forEach(([dId, lId]) => {
      $(dId)?.classList.remove('open');
      $(dId)?.setAttribute('aria-expanded', 'false');
      $(lId)?.classList.remove('open');
    });
  };

  const bindProfileDropdown = (hiddenId, displayId, listId) => {
    const display = $(displayId);
    const list = $(listId);
    if (!display || !list) return;

    display.addEventListener('click', e => {
      e.stopPropagation();
      const willOpen = !list.classList.contains('open');
      closeAllProfileDropdowns();
      if (willOpen) {
        list.classList.add('open');
        display.classList.add('open');
        display.setAttribute('aria-expanded', 'true');
      }
    });

    list.addEventListener('click', e => {
      const item = e.target.closest('.autocomplete-item');
      if (!item) return;
      const val = item.dataset.value;
      if (!val) return;
      syncProfileCustomDropdown(hiddenId, displayId, listId, val);
      closeAllProfileDropdowns();
      hasUserEdited = true;
      evaluateAndRenderProfile();
    });
  };

  bindProfileDropdown('prof-sex', 'prof-sex-display', 'prof-sex-list');
  bindProfileDropdown('prof-activity', 'prof-activity-display', 'prof-activity-list');

  document.addEventListener('click', e => {
    if (!e.target.closest('.profile-select-wrap')) {
      closeAllProfileDropdowns();
    }
  });

  ['prof-display-name', 'prof-age', 'prof-height', 'prof-weight'].forEach(id => {
    const el = $(id);
    if (!el) return;
    const handleEdit = () => {
      hasUserEdited = true;
      if (id === 'prof-display-name' && $('prof-screen-title')) {
        const nm = String(el.value || '').trim();
        $('prof-screen-title').textContent = nm ? `Hồ sơ của ${nm}` : 'Hồ sơ của bạn';
      }
      evaluateAndRenderProfile();
      if (!el.classList.contains('input-error') && el.tagName === 'INPUT') {
        el.classList.add('input-updated');
      }
    };
    el.addEventListener('input', handleEdit);
    el.addEventListener('change', handleEdit);
  });

  $('prof-meal-servings-grid')?.addEventListener('click', e => {
    const btn = e.target.closest('.prof-serving-btn');
    if (!btn || btn.disabled) return;
    const box = btn.closest('.profile-meal-serving-box');
    const slot = box?.dataset.mealSlot;
    if (!slot) return;
    const cur = Number($(`prof-servings-${slot}`)?.value) || 2;
    const delta = Number(btn.dataset.delta) || 0;
    setProfileMealServingValue(slot, cur + delta);
    hasUserEdited = true;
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
    const readServing = (id, fallback) => {
      const n = Math.round(Number($(id)?.value));
      return Number.isFinite(n) ? Math.min(20, Math.max(1, n)) : fallback;
    };
    const mealServings = {
      sang: readServing('prof-servings-sang', currentSettings.meal_servings?.sang || 2),
      trua: readServing('prof-servings-trua', currentSettings.meal_servings?.trua || 2),
      toi: readServing('prof-servings-toi', currentSettings.meal_servings?.toi || 2)
    };
    const displayName = String($('prof-display-name')?.value || currentSettings.display_name || '').trim().slice(0, 40);
    const updated = updateUserSettings({
      display_name: displayName,
      profile: res.profile,
      default_servings: mealServings.trua,
      meal_servings: mealServings,
      profile_completed: true,
      reminders: currentSettings.reminders || {
        enabled: true,
        days_before: 1,
        hour: 8
      }
    });

    const onboardingNote = $('prof-onboarding-note');
    const backBtn = $('prof-back-btn');
    if (onboardingNote) onboardingNote.style.display = 'none';
    if (backBtn) backBtn.style.visibility = 'visible';

    hasUserEdited = false;

    if (typeof onSaved === 'function') {
      await onSaved(updated);
    }
    window.showScreen(returnScreenId || 'dashboard-screen');
  });
}
