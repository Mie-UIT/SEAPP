import {
  buildWeeklyReport,
  closeWeekIfNeeded,
  getReportHistory,
  computeStreak
} from '../services/weeklyReportService.js';
import { getActivityLogs } from '../services/activityLogService.js';
import { calculateDailyTarget } from '../services/nutritionService.js';
import { getUserSettings } from '../services/userSettingsService.js';
import { esc } from './domUtils.js';

let demoStatusOverride = null;

function formatVND(amount) {
  return Number(amount || 0).toLocaleString('vi-VN') + 'đ';
}

function formatNumber(num) {
  return Number(num || 0).toLocaleString('vi-VN');
}

function formatRangeShort(startIso, endIso, includeYear = false) {
  if (!startIso || !endIso) return '';
  const [sy, sm, sd] = startIso.split('-');
  const [ey, em, ed] = endIso.split('-');
  return includeYear
    ? `${sd}/${sm} – ${ed}/${em}/${ey}`
    : `${sd}/${sm} – ${ed}/${em}`;
}

function getSafeTargetKcal() {
  try {
    const settings = getUserSettings();
    const target = calculateDailyTarget(settings.profile);
    return target?.calories || 1850;
  } catch {
    return 1850;
  }
}

function computeAvgCookKcal(weekStartIso, weekEndIso, recipes = []) {
  const start = new Date(`${weekStartIso}T00:00:00`);
  const end = new Date(`${weekEndIso}T23:59:59.999`);
  const cookLogs = getActivityLogs({ type: 'cook', since: start, until: end });
  if (cookLogs.length === 0) return 0;

  const recipeMap = new Map(recipes.map(r => [r.id, r]));
  const kcalByDay = new Map();

  cookLogs.forEach(ev => {
    const dayKey = String(ev.timestamp || ev.at || '').slice(0, 10);
    const recipe = recipeMap.get(ev.recipe_id);
    const kcal = Number(recipe?.nutrition_per_portion?.calories) || 0;
    if (!dayKey || kcal <= 0) return;
    kcalByDay.set(dayKey, (kcalByDay.get(dayKey) || 0) + kcal);
  });

  if (kcalByDay.size === 0) return 0;
  const total = Array.from(kcalByDay.values()).reduce((sum, v) => sum + v, 0);
  return Math.round(total / kcalByDay.size);
}

function getSavedLotsCount(report) {
  if (!report || !Array.isArray(report.lots)) return 0;
  return report.lots.filter(lot => Number(lot.ratio) > 0).length;
}

function getWeekStatusLabel(status) {
  switch (status) {
    case 'green': return { status: 'green', label: 'Xanh' };
    case 'red': return { status: 'red', label: 'Đỏ' };
    case 'paused': return { status: 'amber', label: 'Tạm dừng' };
    default: return { status: 'slate', label: 'Nghỉ' };
  }
}

function buildSummaryModel(state = {}) {
  const catalog = Array.isArray(state.catalog) ? state.catalog : [];
  const recipes = Array.isArray(state.recipes) ? state.recipes : [];

  closeWeekIfNeeded(new Date(), { catalog });
  const history = getReportHistory(12);
  const currentReport = buildWeeklyReport(new Date(), { catalog });
  const streak = computeStreak(history);

  const savedBatches = getSavedLotsCount(currentReport);
  const totalBatches = currentReport.total_lots || 0;
  const pct = totalBatches > 0 ? Math.round((currentReport.rescue_rate || 0) * 100) : 0;

  const targetKcal = getSafeTargetKcal();
  const avgKcal = computeAvgCookKcal(currentReport.week_start, currentReport.week_end, recipes);

let status;
  if (demoStatusOverride) {
    status = demoStatusOverride;
  } else if (currentReport.passed_threshold) {
    status = 'green';
  } else if (history.length === 0) {
    status = 'first';
  } else if (currentReport.is_rest_week) {
    status = streak.status === 'paused' ? 'paused' : 'rest';
  } else {
    status = 'red';
  }

  const prevClosed = history.length > 0 ? history[history.length - 1] : null;
  const prevSaved = prevClosed ? getSavedLotsCount(prevClosed) : 0;
  const prevMoney = prevClosed ? (prevClosed.estimated_saved_vnd || 0) : 0;
  const prevKcal = prevClosed ? computeAvgCookKcal(prevClosed.week_start, prevClosed.week_end, recipes) : 0;

  const timelineByWeek = new Map((streak.timeline || []).map(t => [t.week_start, t.status]));
  const pastWeeks = history
    .slice()
    .reverse()
    .map(rep => {
      const st = timelineByWeek.get(rep.week_start) || (rep.is_rest_week ? 'rest' : (rep.passed_threshold ? 'green' : 'red'));
      const pill = getWeekStatusLabel(st);
      return {
        range: formatRangeShort(rep.week_start, rep.week_end, false),
        saved: getSavedLotsCount(rep),
        total: rep.total_lots || 0,
        money: rep.estimated_saved_vnd || 0,
        status: pill.status,
        label: pill.label
      };
    });

  return {
    status,
    streakWeeks: (streak.current_streak || 0) + (currentReport.passed_threshold ? 1 : 0),
    bestStreak: streak.best_streak || 0,
    weekRange: formatRangeShort(currentReport.week_start, currentReport.week_end, true),
    savedBatches,
    totalBatches,
    pct,
    savedMoney: currentReport.estimated_saved_vnd || 0,
    suggestionCookCount: currentReport.saved_by_suggestion?.cook_count || 0,
    suggestionLotsCount: currentReport.saved_by_suggestion?.lots_count || 0,
    avgKcal,
    targetKcal,
    hasPreviousWeek: Boolean(prevClosed),
    diffBatches: savedBatches - prevSaved,
    diffMoney: (currentReport.estimated_saved_vnd || 0) - prevMoney,
    diffKcal: avgKcal - prevKcal,
    pastWeeks
  };
}

const MASCOT_WIDE_SVG = `
  <svg width="56" height="56" viewBox="0 0 56 56" fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect width="56" height="56" rx="28" fill="white"/>
    <circle cx="40" cy="22" r="8" fill="#1B2A1F"/>
    <circle cx="16" cy="22" r="8" fill="#1B2A1F"/>
    <circle cx="42" cy="20" r="3" fill="white"/>
    <circle cx="18" cy="20" r="3" fill="white"/>
    <path d="M28 42L32.3301 36H23.6699L28 42Z" fill="#F2B705"/>
  </svg>
`;

const MASCOT_CHILL_SVG = `
  <svg width="56" height="56" viewBox="0 0 56 56" fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect width="56" height="56" rx="28" fill="white"/>
    <circle cx="40" cy="22" r="8" fill="#1B2A1F"/>
    <circle cx="16" cy="22" r="8" fill="#1B2A1F"/>
    <path d="M15.875 23.3295C15.1023 23.3295 14.4403 23.2557 13.8892 23.108C13.3381 22.9631 12.8665 22.7628 12.4744 22.5071C12.0824 22.2543 11.7386 21.9659 11.4432 21.642L12.0909 21.1818C12.483 21.4545 12.9773 21.6847 13.5739 21.8722C14.1705 22.0597 14.9375 22.1534 15.875 22.1534C16.5 22.1534 17.0554 22.108 17.5412 22.017C18.0298 21.9261 18.4574 21.8068 18.8239 21.6591C19.1932 21.5114 19.5114 21.3523 19.7784 21.1818L20.3239 21.642C20.0852 21.9432 19.7656 22.2216 19.3651 22.4773C18.9673 22.733 18.4787 22.9389 17.8991 23.0952C17.3224 23.2514 16.6477 23.3295 15.875 23.3295Z" fill="white"/>
    <path d="M39.875 23.3295C39.1023 23.3295 38.4403 23.2557 37.8892 23.108C37.3381 22.9631 36.8665 22.7628 36.4744 22.5071C36.0824 22.2543 35.7386 21.9659 35.4432 21.642L36.0909 21.1818C36.483 21.4545 36.9773 21.6847 37.5739 21.8722C38.1705 22.0597 38.9375 22.1534 39.875 22.1534C40.5 22.1534 41.0554 22.108 41.5412 22.017C42.0298 21.9261 42.4574 21.8068 42.8239 21.6591C43.1932 21.5114 43.5114 21.3523 43.7784 21.1818L44.3239 21.642C44.0852 21.9432 43.7656 22.2216 43.3651 22.4773C42.9673 22.733 42.4787 22.9389 41.8991 23.0952C41.3224 23.2514 40.6477 23.3295 39.875 23.3295Z" fill="white"/>
    <path d="M28 42L32.3301 36H23.6699L28 42Z" fill="#F2B705"/>
  </svg>
`;

function getMascotSVG(status) {
  const svg = (status === 'rest' || status === 'first')
    ? MASCOT_CHILL_SVG
    : MASCOT_WIDE_SVG;

  return `<div class="summary-mascot">${svg}</div>`;
}

function getBannerConfig(data) {
  switch (data.status) {
    case 'green':
      return {
        theme: 'theme-green',
        tag: 'TUẦN XANH',
        title: data.streakWeeks > 0 ? `Chuỗi ${data.streakWeeks} tuần liên tiếp` : 'Tuần đạt mục tiêu!',
        sub: 'Tuyệt vời! Bạn đã cứu trên 80% nguyên liệu'
      };
    case 'rest':
      return {
        theme: 'theme-slate',
        tag: 'TUẦN NGHỈ',
        title: 'Chuỗi giữ nguyên',
        sub: 'Dưới 3 lô hết hạn trong tuần, chuỗi không đổi'
      };
    case 'red':
      return {
        theme: 'theme-red',
        tag: 'TUẦN ĐỎ',
        title: data.streakWeeks > 0 ? `Đã bảo lưu chuỗi (${data.streakWeeks} tuần)` : 'Cần cố gắng thêm',
        sub: 'Tuần này dưới 80% nguyên liệu sắp hết hạn'
      };
    case 'paused':
      return {
        theme: 'theme-amber',
        tag: 'TẠM DỪNG',
        title: 'Chuỗi đang tạm dừng',
        sub: 'Quay lại thêm & nấu ăn để tiếp tục chuỗi'
      };
    case 'first':
    default:
      return {
        theme: 'theme-slate',
        tag: 'TUẦN ĐẦU',
        title: 'Chào mừng!',
        sub: 'Thêm nguyên liệu và nấu ăn để bắt đầu chuỗi tuần xanh'
      };
  }
}

const INFO_ICON_SVG = `
  <svg width="15" height="15" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg">
    <circle cx="8" cy="8" r="6.5" stroke="#5A6B5E" stroke-width="1.3"/>
    <path d="M8 7.2V11.2M8 5.1V5.2" stroke="#5A6B5E" stroke-width="1.5" stroke-linecap="round"/>
  </svg>
`;

function renderCookHistorySection(state) {
  const cookLogs = getActivityLogs({ type: 'cook' })
    .slice()
    .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
    .slice(0, 8);
  const recipes = Array.isArray(state?.recipes) ? state.recipes : [];
  const recipeNameById = new Map(recipes.map(r => [r.id, r.name]));

  if (cookLogs.length === 0) {
    return `
      <div class="summary-card">
        <div class="kcal-top-row"><span class="kcal-label">Nhật ký đã nấu gần đây</span></div>
        <p class="muted" style="margin:6px 0 0; font-size:13px;">Chưa có món nào được ghi nhận. Khi hoàn thành nấu ăn, món sẽ lưu tại đây.</p>
      </div>
    `;
  }

  const rowsHtml = cookLogs
    .map(ev => {
      const name = recipeNameById.get(ev.recipe_id) || ev.recipe_id || 'Món ăn';
      const d = new Date(ev.timestamp);
      const timeText = Number.isNaN(d.getTime())
        ? ''
        : `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')} · ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
      return `
        <div class="cook-history-row">
          <div class="cook-history-left">
            <span class="cook-history-dot" aria-hidden="true"></span>
            <span class="cook-history-name">${esc(name)}</span>
          </div>
          <span class="cook-history-time">${esc(timeText)}</span>
        </div>
      `;
    })
    .join('');

  return `
    <div class="summary-card">
      <div class="cook-history-header">
        <span class="kcal-label">Nhật ký đã nấu gần đây</span>
        <span class="cook-history-count">${cookLogs.length} món</span>
      </div>
      <div class="cook-history-list">${rowsHtml}</div>
    </div>
  `;
}

export function renderSummary(state = {}) {
  const container = document.getElementById('summary-content');
  const rangeEl = document.getElementById('summary-week-range');
  if (!container) return;

  const data = buildSummaryModel(state);
  if (rangeEl) rangeEl.textContent = data.weekRange;

  const isFirstWeek = data.status === 'first';
  const banner = getBannerConfig(data);

  const savedBatches = data.savedBatches;
  const totalBatches = data.totalBatches;
  const pct = data.pct;
  const isInsufficientData = totalBatches === 0 || (isFirstWeek && totalBatches < 3);

  const savedMoneyText = data.savedMoney > 0 ? `~${formatVND(data.savedMoney)}` : '~0đ';

  const avgKcal = data.avgKcal;
  const targetKcal = data.targetKcal || 1850;
  const kcalPct = Math.min(100, Math.round((avgKcal / targetKcal) * 100));
  const kcalDiff = targetKcal - avgKcal;
  const kcalNote = avgKcal === 0
    ? 'Chưa có nhật ký nấu ăn trong tuần này'
    : (kcalDiff >= 0
        ? `Thấp hơn mục tiêu ${formatNumber(kcalDiff)} kcal`
        : `Cao hơn mục tiêu ${formatNumber(Math.abs(kcalDiff))} kcal`);

  const compareHtml = data.hasPreviousWeek ? `
    <div class="summary-card">
      <h3 class="summary-card-title">So với tuần trước</h3>
      <div class="summary-compare-row">
        <span class="compare-label">Nguyên liệu cứu được</span>
        <span class="compare-pill">
          ${savedBatches}/${totalBatches}
          <span class="delta">${data.diffBatches >= 0 ? `▲ +${data.diffBatches}` : `▼ ${data.diffBatches}`}</span>
        </span>
      </div>
      <div class="summary-compare-row">
        <span class="compare-label">Tiền tiết kiệm</span>
        <span class="compare-pill">
          ${savedMoneyText}
          <span class="delta">${data.diffMoney >= 0 ? `▲ +${formatVND(data.diffMoney)}` : `▼ -${formatVND(Math.abs(data.diffMoney))}`}</span>
        </span>
      </div>
      <div class="summary-compare-row">
        <span class="compare-label">Calo trung bình</span>
        <span class="compare-pill">
          ${formatNumber(avgKcal)}
          <span class="delta">${data.diffKcal >= 0 ? `▲ +${data.diffKcal}` : `▼ ${data.diffKcal}`}</span>
        </span>
      </div>
    </div>
  ` : '';

  const pastWeeksHtml = data.pastWeeks.length > 0 ? `
    <div class="summary-section-heading">
      <h2>Các tuần trước</h2>
    </div>

    <div class="past-weeks-list">
      ${data.pastWeeks.map((w, idx) => `
        <div class="past-week-item" data-week-idx="${idx}">
          <div class="past-week-left">
            <strong>${esc(w.range)}</strong>
            <span>${w.saved}/${w.total} lô · ~${formatVND(w.money)}</span>
          </div>
          <div class="past-week-right">
            <span class="week-status-pill ${esc(w.status)}">${esc(w.label)}</span>
          </div>
        </div>
      `).join('')}
    </div>
  ` : '';

  const historySectionsHTML = isFirstWeek ? '' : `${compareHtml}${pastWeeksHtml}`;

  container.innerHTML = `
    <div class="streak-banner ${banner.theme}">
      ${getMascotSVG(data.status)}
      <div class="streak-info">
        <span class="streak-tag">${banner.tag}</span>
        <h2>${banner.title}</h2>
        <p>${banner.sub}</p>
      </div>
    </div>

    <div class="summary-kpi-grid">
      <div class="summary-card kpi-card">
        <div class="kpi-header">
          <button type="button" class="kpi-info-btn" data-act="toggle-rate-info" aria-label="Giải thích cách tính tỷ lệ không lãng phí" title="Xem cách tính tỷ lệ không lãng phí">${INFO_ICON_SVG}</button>
          <span>Nguyên liệu cứu được</span>
        </div>
        <div class="kpi-value">${isInsufficientData ? 'Chưa đủ dữ liệu' : `${savedBatches}/${totalBatches} lô`}</div>
        <div class="kpi-sub ${isInsufficientData ? 'muted' : 'green'}">${isInsufficientData ? 'Cần có lô đến hạn trong tuần để tính %' : `${pct}% · ${pct >= 80 ? 'đạt mục tiêu' : 'mục tiêu ≥ 80%'}`}</div>
      </div>

      <div class="summary-card kpi-card">
        <div class="kpi-header">
          <button type="button" class="kpi-info-btn" data-act="toggle-rate-info" aria-label="Giải thích cách ước tính tiền tiết kiệm" title="Xem giải thích">${INFO_ICON_SVG}</button>
          <span>Tiền tiết kiệm (ước tính)</span>
        </div>
        <div class="kpi-value">${savedMoneyText}</div>
        <div class="kpi-sub muted">${data.suggestionCookCount > 0 ? `Ước tính · cứu ${data.suggestionLotsCount} lô nhờ gợi ý` : 'Ước tính theo giá chợ tham khảo'}</div>
      </div>
    </div>

    <div id="summary-rate-explain" class="summary-explain-box" style="display: none;">
      <strong>Cách tính tỷ lệ không lãng phí:</strong> Lấy tổng phần/giá trị nguyên liệu bạn đã dùng trước hạn chia cho tổng giá trị các lô đến hạn trong tuần (nếu có lô thiếu giá thì tính đều mỗi lô bằng nhau). Đạt từ <strong>80%</strong> trở lên (tính trên số chưa làm tròn) được tính là <strong>Tuần xanh</strong>.
    </div>

    <div class="summary-card">
      <div class="kcal-top-row">
        <span class="kcal-label">Calo trung bình mỗi ngày (đã nấu)</span>
      </div>
      <div class="kcal-main-row">
        <strong class="kcal-value">${formatNumber(avgKcal)} kcal</strong>
        <span class="kcal-target">Mục tiêu ${formatNumber(targetKcal)}</span>
      </div>
      <div class="kcal-progress-track">
        <div class="kcal-progress-fill" style="width: ${kcalPct}%"></div>
      </div>
      <div class="kcal-note">${kcalNote}</div>
    </div>

    ${historySectionsHTML}

    ${renderCookHistorySection(state)}

    <p class="ui-disclaimer-note summary-self-report-note">Số liệu tự khai báo (dựa trên dữ liệu do người dùng nhập, chưa được kiểm chứng).</p>
  `;

  if (!container.dataset.infoBound) {
    container.dataset.infoBound = '1';
    container.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-act="toggle-rate-info"]');
      if (!btn) return;
      const box = document.getElementById('summary-rate-explain');
      if (box) {
        box.style.display = box.style.display === 'none' ? 'block' : 'none';
      }
    });
  }
}

// Hàm tiện ích để chuyển nhanh giữa 5 trạng thái khi demo/test (truyền null để quay lại dữ liệu thật)
export function setSummaryDemoStatus(status, state = {}) {
  demoStatusOverride = status || null;
  renderSummary(state);
}
