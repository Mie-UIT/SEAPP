import { getMealSlot } from '../utils/timeUtils.js';
import { getCurrentWeather } from '../services/weatherService.js';

const SLOT_META = {
    sang: { label: 'Bữa sáng', heading: 'Dành cho bữa sáng nay' },
    trua: { label: 'Bữa trưa', heading: 'Dành cho bữa trưa nay' },
    toi: { label: 'Bữa tối', heading: 'Dành cho bữa tối nay' }
};

const WEATHER_CATEGORY_MAP = {
    rainy: { tag: 'mua', label: 'Trời mưa' },
    hot: { tag: 'nong', label: 'Trời nắng nóng' },
    cold: { tag: 'lanh', label: 'Trời se lạnh' },
    mild: { tag: 'mat', label: 'Trời mát mẻ' }
};

export function getCurrentSlotContext(date = new Date()) {
    const slot = getMealSlot(date);
    const meta = SLOT_META[slot] || SLOT_META.toi;
    const hh = String(date.getHours()).padStart(2, '0');
    const mm = String(date.getMinutes()).padStart(2, '0');
    return {
        slot,
        label: meta.label,
        heading: meta.heading,
        timeStr: `${hh}:${mm}`
    };
}

export function mapWeatherToContext(weather) {
    if (!weather) return null;
    const mapped = WEATHER_CATEGORY_MAP[weather.weatherCategory] || WEATHER_CATEGORY_MAP.mild;
    return {
        ...weather,
        tag: mapped.tag,
        label: mapped.label
    };
}

export async function refreshWeatherContext(state, coords = null) {
    try {
        const lat = coords?.latitude ?? 10.7769;
        const lon = coords?.longitude ?? 106.7009;
        const raw = await getCurrentWeather(lat, lon);
        state.weather = mapWeatherToContext(raw);
    } catch (err) {
        console.warn('Không lấy được dữ liệu thời tiết Open-Meteo:', err);
        if (!state.weather) {
            state.weather = {
                temp_c: null,
                precip_mm: 0,
                weatherCategory: 'mild',
                tag: null,
                label: 'Thời tiết ngoại tuyến'
            };
        }
    }
    return state.weather;
}

const COOKED_SLOTS_KEY = 'miaucook_cooked_slots';

function getLocalYmd(date = new Date()) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

export function getTodayMealSlotKey(date = new Date()) {
    return `${getLocalYmd(date)}:${getMealSlot(date)}`;
}

export function isMealSlotCookedToday(date = new Date()) {
    try {
        const raw = localStorage.getItem(COOKED_SLOTS_KEY);
        if (!raw) return false;
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) return false;
        return parsed.includes(getTodayMealSlotKey(date));
    } catch {
        return false;
    }
}

export function markMealSlotCooked(date = new Date()) {
    try {
        const todayPrefix = `${getLocalYmd(date)}:`;
        const key = getTodayMealSlotKey(date);
        const raw = localStorage.getItem(COOKED_SLOTS_KEY);
        const list = raw ? JSON.parse(raw) : [];
        const todayOnly = Array.isArray(list)
            ? list.filter(k => typeof k === 'string' && k.startsWith(todayPrefix))
            : [];
        if (!todayOnly.includes(key)) {
            todayOnly.push(key);
        }
        localStorage.setItem(COOKED_SLOTS_KEY, JSON.stringify(todayOnly));
    } catch {
        // ignore storage errors
    }
}

const MEAL_CHOICE_KEY = 'miaucook_meal_choice';

export function getTodayMealChoice(date = new Date()) {
    try {
        const raw = localStorage.getItem(MEAL_CHOICE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object') return null;
        return parsed[getTodayMealSlotKey(date)] || null;
    } catch {
        return null;
    }
}

export function setTodayMealChoice(choice, date = new Date()) {
    try {
        const todayPrefix = `${getLocalYmd(date)}:`;
        const key = getTodayMealSlotKey(date);
        const raw = localStorage.getItem(MEAL_CHOICE_KEY);
        const parsed = raw ? JSON.parse(raw) : {};
        const next = {};
        if (parsed && typeof parsed === 'object') {
            Object.entries(parsed).forEach(([k, v]) => {
                if (k.startsWith(todayPrefix)) next[k] = v;
            });
        }
        next[key] = choice;
        localStorage.setItem(MEAL_CHOICE_KEY, JSON.stringify(next));
    } catch {
        // ignore storage errors
    }
}
