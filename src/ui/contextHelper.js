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
