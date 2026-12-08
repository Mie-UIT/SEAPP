/**
 * Service Báo cáo Tuần & Chuỗi Tiết Kiệm (Weekly Report & Streak Service)
 *
 * Quy tắc nghiệp vụ:
 * 1. Đồng bộ đơn vị: Quy đổi lượng ban đầu & lượng đã dùng về default_unit trước khi tính r = min(đã_dùng / lượng_ban_đầu, 1).
 * 2. Trọng số giá trị: Nếu bất kỳ lô nào trong tuần thiếu giá trong prices.json, chuyển TOÀN BỘ lô của tuần đó về trọng số bằng nhau (V = 1).
 * 3. Chốt tuần vào thứ Ba: Chạy chốt tuần ở lần mở app đầu tiên từ thứ Ba tuần kế tiếp (2 ngày ân hạn sau Chủ Nhật).
 * 4. So sánh trước khi làm tròn: Dùng số thực chưa làm tròn để xét ngưỡng đạt >= 0.8.
 * 5. 4 trạng thái chuỗi:
 *    - Tuần xanh (green): >= 3 lô hết hạn & rate >= 0.8 -> streak + 1
 *    - Tuần đỏ (red): >= 3 lô hết hạn & rate < 0.8 -> dùng Bảo lưu (1 lần/tháng) hoặc streak về 0
 *    - Tuần nghỉ (rest): < 3 lô hết hạn -> giữ nguyên streak
 *    - Tạm dừng (paused): 3 tuần nghỉ liên tiếp
 * 6. Tách bạch chỉ số "Cứu nhờ gợi ý" từ sự kiện cook (from_suggestion === true, urgent_ingredient_ids).
 */

import { getActivityLogs } from './activityLogService.js';
import { estimateValue } from './priceService.js';
import { convertToDefaultUnitApprox } from './unitService.js';
import { formatDate } from '../utils/dateUtils.js';

export const WEEKLY_REPORTS_STORAGE_KEY = 'smartbep_weekly_reports';
export const STREAK_THRESHOLD = 0.8;
export const MIN_LOTS_FOR_SCORED_WEEK = 3;
export const CONSECUTIVE_REST_FOR_PAUSE = 3;

let inMemoryReports = [];

function getStorage() {
  if (typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
    return window.localStorage;
  }
  return null;
}

function readReports() {
  const storage = getStorage();
  if (storage) {
    try {
      const raw = storage.getItem(WEEKLY_REPORTS_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [...inMemoryReports];
}

function writeReports(reports) {
  const sorted = [...reports].sort((a, b) => a.week_start.localeCompare(b.week_start));
  const storage = getStorage();
  if (storage) {
    try {
      storage.setItem(WEEKLY_REPORTS_STORAGE_KEY, JSON.stringify(sorted));
      return;
    } catch {
      // Fallback sang bộ nhớ tạm
    }
  }
  inMemoryReports = sorted;
}

export function clearReportHistory() {
  inMemoryReports = [];
  const storage = getStorage();
  if (storage) {
    storage.removeItem(WEEKLY_REPORTS_STORAGE_KEY);
  }
}

function toIsoDate(date) {
  const d = new Date(date);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getMondayStart(dateInput) {
  const d = new Date(dateInput);
  d.setHours(0, 0, 0, 0);
  const day = d.getDay(); // 0 = CN, 1 = T2, ..., 6 = T7
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return d;
}

function parseIsoOrDdMmYyyy(value) {
  if (!value) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  const str = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) {
    const d = new Date(str.slice(0, 10) + 'T00:00:00');
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (/^\d{2}-\d{2}-\d{4}$/.test(str)) {
    const [dd, mm, yyyy] = str.split('-').map(Number);
    const d = new Date(yyyy, mm - 1, dd);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const d = new Date(str);
  return Number.isNaN(d.getTime()) ? null : d;
}

function addDays(date, days) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

/**
 * Xây dựng báo cáo tuần cho một tuần xác định (mặc định là tuần chứa referenceDate).
 *
 * @param {Date|string} [referenceDate=new Date()] - Ngày bất kỳ trong tuần cần lập báo cáo
 * @param {Object} [options]
 * @param {Array<Object>} [options.catalog=[]] - Danh mục nguyên liệu từ data.json
 * @param {Array<Object>} [options.logs] - Danh sách sự kiện (mặc định lấy từ activityLogService)
 * @returns {Object} Báo cáo tuần
 */
export function buildWeeklyReport(referenceDate = new Date(), options = {}) {
  const { catalog = [], logs: providedLogs } = options;
  const logs = Array.isArray(providedLogs) ? providedLogs : getActivityLogs();

  const weekStartDate = getMondayStart(referenceDate);
  const weekEndDate = addDays(weekStartDate, 6);
  weekEndDate.setHours(23, 59, 59, 999);

  const weekStartIso = toIsoDate(weekStartDate);
  const weekEndIso = toIsoDate(weekEndDate);

  const catalogMap = new Map();
  catalog.forEach(ing => {
    if (ing && ing.id) catalogMap.set(ing.id, ing);
  });

  // Gom nhóm sự kiện add, use, discard theo lot_id
  const lotsById = new Map();
  const usesByLotId = new Map();
  const discardsByLotId = new Map();
  const weekCookEvents = [];

  logs.forEach(ev => {
    if (!ev || !ev.type) return;

    if (ev.type === 'add' && ev.lot_id) {
      lotsById.set(ev.lot_id, ev);
    } else if (ev.type === 'use' && ev.lot_id) {
      if (!usesByLotId.has(ev.lot_id)) usesByLotId.set(ev.lot_id, []);
      usesByLotId.get(ev.lot_id).push(ev);
    } else if (ev.type === 'discard' && ev.lot_id) {
      if (!discardsByLotId.has(ev.lot_id)) discardsByLotId.set(ev.lot_id, []);
      discardsByLotId.get(ev.lot_id).push(ev);
    } else if (ev.type === 'cook') {
      const cookDate = parseIsoOrDdMmYyyy(ev.timestamp);
      if (cookDate && cookDate >= weekStartDate && cookDate <= weekEndDate) {
        weekCookEvents.push(ev);
      }
    }
  });

  // Lọc các lô có ngày hết hạn (expiry_date) nằm trong tuần báo cáo
  const weekLots = [];
  lotsById.forEach(addEv => {
    const expDate = parseIsoOrDdMmYyyy(addEv.expiry_date || addEv.timestamp);
    if (!expDate) return;
    if (expDate >= weekStartDate && expDate <= weekEndDate) {
      const catItem = catalogMap.get(addEv.ingredient_id);
      const defaultUnit = catItem?.default_unit || addEv.unit || 'g';
      const ingRef = catItem || { id: addEv.ingredient_id, default_unit: defaultUnit };

      const initialInDefault = convertToDefaultUnitApprox(ingRef, addEv.amount, addEv.unit || defaultUnit);
      const useEvents = usesByLotId.get(addEv.lot_id) || [];
      const usedInDefault = useEvents.reduce((sum, u) => {
        return sum + convertToDefaultUnitApprox(ingRef, u.amount, u.unit || defaultUnit);
      }, 0);

      const ratio = initialInDefault > 0 ? Math.min(usedInDefault / initialInDefault, 1) : 0;
      const estimatedVal = estimateValue(addEv.ingredient_id, initialInDefault, defaultUnit, catalog);

      weekLots.push({
        lot_id: addEv.lot_id,
        ingredient_id: addEv.ingredient_id,
        initial_amount: initialInDefault,
        used_amount: usedInDefault,
        default_unit: defaultUnit,
        ratio,
        estimated_value: estimatedVal,
        expiry_date: formatDate(expDate)
      });
    }
  });

  // Nếu có bất kỳ lô nào thiếu giá, chuyển toàn bộ lô của tuần về trọng số bằng nhau V = 1
  const hasMissingPrice = weekLots.some(lot => lot.estimated_value === null);
  const weightMode = hasMissingPrice ? 'equal' : 'value';

  let weightedUsed = 0;
  let totalWeight = 0;
  weekLots.forEach(lot => {
    const weight = weightMode === 'equal' ? 1 : lot.estimated_value;
    totalWeight += weight;
    weightedUsed += lot.ratio * weight;
  });

  // Giữ số thực chưa làm tròn để xét ngưỡng >= 0.8
  const rescueRate = totalWeight > 0 ? weightedUsed / totalWeight : 0;

  // Tách bạch chỉ số "Cứu nhờ gợi ý"
  const suggestionUrgentIds = new Set();
  let suggestionCookCount = 0;
  weekCookEvents.forEach(ev => {
    if (ev.from_suggestion === true) {
      suggestionCookCount += 1;
      if (Array.isArray(ev.urgent_ingredient_ids)) {
        ev.urgent_ingredient_ids.forEach(id => {
          if (id) suggestionUrgentIds.add(id);
        });
      }
    }
  });

  const savedBySuggestionLots = weekLots.filter(
    lot => suggestionUrgentIds.has(lot.ingredient_id) && lot.ratio > 0
  );

  const totalKnownValue = weekLots.reduce((sum, lot) => {
    return sum + (lot.estimated_value !== null ? lot.estimated_value * lot.ratio : 0);
  }, 0);

  return {
    week_start: weekStartIso,
    week_end: weekEndIso,
    total_lots: weekLots.length,
    weight_mode: weightMode,
    rescue_rate: rescueRate,
    rescue_rate_percent: Math.round(rescueRate * 1000) / 10,
    is_rest_week: weekLots.length < MIN_LOTS_FOR_SCORED_WEEK,
    passed_threshold: weekLots.length >= MIN_LOTS_FOR_SCORED_WEEK && rescueRate >= STREAK_THRESHOLD,
    estimated_saved_vnd: Math.round(totalKnownValue),
    saved_by_suggestion: {
      cook_count: suggestionCookCount,
      urgent_ingredient_ids: Array.from(suggestionUrgentIds),
      lots_count: savedBySuggestionLots.length
    },
    lots: weekLots,
    closed_at: new Date().toISOString()
  };
}

/**
 * Chốt sổ tuần trước nếu đã bước sang thứ Ba tuần kế tiếp (2 ngày ân hạn: CN + T2).
 * Không chốt ngay sáng thứ Hai.
 *
 * @param {Date|string} [now=new Date()]
 * @param {Object} [options]
 * @returns {Object|null} Báo cáo tuần vừa chốt hoặc null nếu chưa đến hạn chốt / đã chốt rồi
 */
export function closeWeekIfNeeded(now = new Date(), options = {}) {
  const nowDate = new Date(now);
  if (Number.isNaN(nowDate.getTime())) return null;

  const currentMonday = getMondayStart(nowDate);
  const tuesdayOfCurrentWeek = addDays(currentMonday, 1); // Thứ Ba 00:00:00 của tuần hiện tại
  if (nowDate < tuesdayOfCurrentWeek) {
    // Chưa tới thứ Ba -> đang trong thời gian ân hạn của tuần trước
    return null;
  }

  const prevMonday = addDays(currentMonday, -7);
  const prevWeekStartIso = toIsoDate(prevMonday);

  const history = readReports();
  if (history.some(r => r.week_start === prevWeekStartIso)) {
    return null; // Tuần này đã chốt rồi
  }

  const report = buildWeeklyReport(prevMonday, options);

  // Nếu tuần trước người dùng chưa hề dùng app (không có lô hết hạn & không có lượt nấu nào) -> không chốt tuần rỗng
  const hasAnyActivity =
    (report.total_lots || 0) > 0 ||
    (report.saved_by_suggestion?.cook_count || 0) > 0;
  if (!hasAnyActivity) {
    return null;
  }

  history.push(report);
  writeReports(history);
  return report;
}

/**
 * Lấy lịch sử n tuần báo cáo gần nhất (mới nhất trước hoặc theo thứ tự thời gian).
 *
 * @param {number} [n=12]
 * @returns {Array<Object>}
 */
export function getReportHistory(n = 12) {
  const history = readReports();
  if (!Number.isFinite(Number(n)) || Number(n) <= 0) return [];
  return history.slice(-Number(n));
}

/**
 * Tính toán chuỗi (streak) từ lịch sử báo cáo tuần.
 * Hỗ trợ đủ 4 trạng thái:
 * - 'green' (Tuần xanh): >= 3 lô & rescue_rate >= 0.8 (chưa làm tròn) -> streak + 1
 * - 'red' (Tuần đỏ): >= 3 lô & rescue_rate < 0.8 -> dùng Bảo lưu (tối đa 1 lần/tháng) hoặc streak về 0
 * - 'rest' (Tuần nghỉ): < 3 lô -> giữ nguyên streak
 * - 'paused' (Tạm dừng): 3 tuần nghỉ liên tiếp
 *
 * @param {Array<Object>} [history] - Danh sách báo cáo tuần (nếu bỏ trống sẽ tự đọc từ storage)
 * @returns {{
 *   current_streak: number,
 *   best_streak: number,
 *   status: 'green'|'red'|'rest'|'paused',
 *   consecutive_rest_weeks: number,
 *   freeze_used_months: Array<string>,
 *   timeline: Array<Object>
 * }}
 */
export function computeStreak(history) {
  const reports = Array.isArray(history) ? [...history] : readReports();
  reports.sort((a, b) => String(a.week_start).localeCompare(String(b.week_start)));

  let currentStreak = 0;
  let bestStreak = 0;
  let consecutiveRestWeeks = 0;
  let lastStatus = 'rest';
  const freezeUsedMonths = new Set();
  const timeline = [];

  reports.forEach(report => {
    const totalLots = Number(report.total_lots) || 0;
    const rate = Number(report.rescue_rate) || 0;
    const monthKey = String(report.week_start || '').slice(0, 7); // YYYY-MM

    let weekStatus;
    let freezeUsed = false;

    if (totalLots < MIN_LOTS_FOR_SCORED_WEEK) {
      consecutiveRestWeeks += 1;
      weekStatus = consecutiveRestWeeks >= CONSECUTIVE_REST_FOR_PAUSE ? 'paused' : 'rest';
      // Tuần nghỉ / Tạm dừng giữ nguyên chuỗi
    } else {
      consecutiveRestWeeks = 0;
      // So sánh bằng số thực chưa làm tròn
      if (rate >= STREAK_THRESHOLD) {
        currentStreak += 1;
        weekStatus = 'green';
      } else {
        weekStatus = 'red';
        if (currentStreak > 0 && monthKey && !freezeUsedMonths.has(monthKey)) {
          // Quyền Bảo lưu: 1 lần / tháng
          freezeUsedMonths.add(monthKey);
          freezeUsed = true;
        } else {
          currentStreak = 0;
        }
      }
    }

    if (currentStreak > bestStreak) {
      bestStreak = currentStreak;
    }
    lastStatus = weekStatus;

    timeline.push({
      week_start: report.week_start,
      status: weekStatus,
      freeze_used: freezeUsed,
      streak_after: currentStreak
    });
  });

  return {
    current_streak: currentStreak,
    best_streak: bestStreak,
    status: reports.length === 0 ? 'rest' : lastStatus,
    consecutive_rest_weeks: consecutiveRestWeeks,
    freeze_used_months: Array.from(freezeUsedMonths),
    timeline
  };
}
