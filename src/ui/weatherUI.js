import { getCurrentSlotContext, refreshWeatherContext } from '../services/mealContextService.js'; // Đổi đúng tên file logic của bạn ấy

const CHIP_SVGS = {
  moon: `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" style="vertical-align: middle; margin-left: 4px;"><path d="M13.9901 8.324C13.9276 9.48143 13.5312 10.596 12.8488 11.5329C12.1664 12.4699 11.2272 13.1891 10.1447 13.6037C9.0623 14.0183 7.88294 14.1104 6.74924 13.869C5.61554 13.6276 4.57603 13.063 3.75636 12.2434C2.9367 11.4239 2.37198 10.3844 2.13047 9.25074C1.88895 8.11706 1.98099 6.9377 2.39544 5.85521C2.8099 4.77273 3.52903 3.83346 4.46591 3.15096C5.40279 2.46846 6.5173 2.07194 7.67472 2.00933C7.94472 1.99467 8.08606 2.316 7.94272 2.54467C7.46332 3.3117 7.25804 4.21858 7.36039 5.1173C7.46274 6.01602 7.86667 6.85352 8.50627 7.49312C9.14587 8.13272 9.98337 8.53665 10.8821 8.639C11.7808 8.74135 12.6877 8.53607 13.4547 8.05667C13.6841 7.91333 14.0047 8.054 13.9901 8.324Z" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" stroke="#2E7D32"/></svg>`,

  rain: `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" style="vertical-align: middle; margin-left: 4px;"><g clip-path="url(#clip0_2700_384)"><path d="M2.66657 9.93266C2.17126 9.4266 1.79761 8.81447 1.57392 8.14262C1.35023 7.47077 1.28237 6.75682 1.37547 6.05486C1.46858 5.3529 1.7202 4.68133 2.1113 4.09102C2.50239 3.50071 3.02269 3.00714 3.63279 2.64769C4.24289 2.28825 4.92679 2.07236 5.63268 2.01638C6.33857 1.96039 7.04795 2.06578 7.70708 2.32457C8.36621 2.58335 8.9578 2.98873 9.43706 3.51002C9.91631 4.0313 10.2706 4.65481 10.4732 5.33333H11.6666C12.3102 5.33325 12.9369 5.54021 13.4539 5.92362C13.9709 6.30703 14.3509 6.84657 14.5377 7.46253C14.7246 8.07849 14.7084 8.73821 14.4915 9.34424C14.2746 9.95027 13.8685 10.4705 13.3332 10.828M10.6666 9.33333V13.3333M5.33323 9.33333V13.3333M7.9999 10.6667V14.6667" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" stroke="#2E7D32"/></g><defs><clipPath id="clip0_2700_384"><rect width="16" height="16" fill="white"/></clipPath></defs></svg>`,

  sun: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" style="vertical-align: middle; margin-left: 4px;"><path d="M12 3V2M12 22V21M21 12H22M2 12H3M18.5 5.5L20 4M4 20L5.5 18.5M4 4L5.5 5.5M18.5 18.5L20 20" stroke-width="2" stroke-linecap="round" stroke="#2E7D32"/><path d="M16 12C16 14.2091 14.2091 16 12 16C9.79086 16 8 14.2091 8 12C8 9.79086 9.79086 8 12 8C14.2091 8 16 9.79086 16 12Z" stroke-width="2" stroke-linecap="round" stroke="#2E7D32"/></svg>`,

  cloud: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" style="vertical-align: middle; margin-left: 4px;"><path d="M5.03396 11.117C4.08817 11.355 3.26184 11.9302 2.71021 12.7344C2.15859 13.5387 1.91964 14.5168 2.03827 15.4848C2.15689 16.4528 2.62492 17.3442 3.35443 17.9915C4.08393 18.6388 5.02469 18.9974 5.99996 19H17C17.706 18.9995 18.4039 18.8495 19.0478 18.5599C19.6917 18.2702 20.267 17.8475 20.7357 17.3195C21.2044 16.7915 21.556 16.1702 21.7673 15.4965C21.9787 14.8229 22.0449 14.1121 21.9617 13.4109C21.8786 12.7098 21.6478 12.0343 21.2848 11.4287C20.9217 10.8232 20.4345 10.3014 19.8552 9.89779C19.2759 9.49412 18.6177 9.21772 17.924 9.08676C17.2302 8.9558 16.5165 8.97327 15.83 9.138L14.5 9.5" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" stroke="#2E7D32"/><path d="M15.8299 9.13799C15.4881 7.78456 14.6445 6.61173 13.47 5.85725C12.2956 5.10277 10.8782 4.82308 9.50517 5.0749C8.13215 5.32671 6.90625 6.09118 6.07598 7.21333C5.2457 8.33549 4.87318 9.73136 5.03392 11.118C5.03392 11.118 5.18692 12 5.49992 12.5" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" stroke="#2E7D32"/></svg>`
};

export function renderRecipeContextChips(slotCtx, weatherCtx, now = new Date()) {
  const mealChip = document.getElementById('context-meal-chip');
  if (mealChip && slotCtx) {
    // Khung giờ: ban ngày (6h - 17h59) dùng sun, tối/đêm dùng moon (hoặc theo slotCtx.slot === 'toi')
    const hour = now.getHours();
    const isDay = hour >= 6 && hour < 18 && slotCtx.slot !== 'toi';
    mealChip.innerHTML = `
      <span>${slotCtx.label} · ${slotCtx.timeStr}</span>
      ${isDay ? CHIP_SVGS.sun : CHIP_SVGS.moon}
    `;
  }

  const weatherChip = document.getElementById('context-weather-chip');
  if (weatherChip && weatherCtx) {
    const tempText = weatherCtx.temp_c != null ? ` · ${Math.round(weatherCtx.temp_c)}°C` : '';
    const cat = weatherCtx.weatherCategory || '';
    const labelLower = (weatherCtx.label || '').toLowerCase();

    let weatherSvg = CHIP_SVGS.cloud; // Mặc định mát mẻ / nhiều mây
    if (cat === 'rainy' || labelLower.includes('mưa') || labelLower.includes('dông')) {
      weatherSvg = CHIP_SVGS.rain;
    } else if (cat === 'hot' || labelLower.includes('nắng')) {
      weatherSvg = CHIP_SVGS.sun;
    }

    weatherChip.innerHTML = `
      <span>${weatherCtx.label}${tempText}</span>
      ${weatherSvg}
    `;
  }
}

export async function refreshRecipesScreenContext(state, coords = null) {
  const now = new Date();
  const slotCtx = getCurrentSlotContext(now);
  const weatherCtx = await refreshWeatherContext(state, coords);
  renderRecipeContextChips(slotCtx, weatherCtx, now);
}