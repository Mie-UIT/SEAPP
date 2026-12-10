import { getCurrentSlotContext, refreshWeatherContext } from '../services/mealContextService.js';

export const CHIP_SVGS = {
  sunrise: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" style="vertical-align: middle; margin-left: 4px;"><path d="M21 15L18.63 13.23L19.8 10.5L16.8 10.155L16.5 7.2L13.77 8.37L12 6L10.23 8.37L7.5 7.2L7.155 10.2L4.2 10.5L5.37 13.23L3 15H0V16.5H24V15H21ZM6 15C6.05331 13.4274 6.70115 11.9337 7.81277 10.8201C8.9244 9.70652 10.417 9.05606 11.9895 9C13.5639 9.05071 15.0603 9.69739 16.1761 10.8093C17.2919 11.9212 17.9438 13.4153 18 14.9895L6 15Z" fill="#2E7D32"/></svg>`,

  moon: `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" style="vertical-align: middle; margin-left: 4px;"><path d="M13.9901 8.324C13.9276 9.48143 13.5312 10.596 12.8488 11.5329C12.1664 12.4699 11.2272 13.1891 10.1447 13.6037C9.0623 14.0183 7.88294 14.1104 6.74924 13.869C5.61554 13.6276 4.57603 13.063 3.75636 12.2434C2.9367 11.4239 2.37198 10.3844 2.13047 9.25074C1.88895 8.11706 1.98099 6.9377 2.39544 5.85521C2.8099 4.77273 3.52903 3.83346 4.46591 3.15096C5.40279 2.46846 6.5173 2.07194 7.67472 2.00933C7.94472 1.99467 8.08606 2.316 7.94272 2.54467C7.46332 3.3117 7.25804 4.21858 7.36039 5.1173C7.46274 6.01602 7.86667 6.85352 8.50627 7.49312C9.14587 8.13272 9.98337 8.53665 10.8821 8.639C11.7808 8.74135 12.6877 8.53607 13.4547 8.05667C13.6841 7.91333 14.0047 8.054 13.9901 8.324Z" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" stroke="#2E7D32"/></svg>`,

  nightCloud: `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" style="vertical-align: middle; margin-left: 4px;"><path d="M12.1347 8.5C13.6269 8.5 14.94 7.63219 15.5 6.34625C15.0559 6.53938 14.5344 6.61531 14.0194 6.61531C13.0554 6.61531 12.1309 6.23237 11.4493 5.55074C10.7676 4.8691 10.3847 3.9446 10.3847 2.98062C10.3847 2.46562 10.4606 1.94406 10.6538 1.5C9.36781 2.06 8.5 3.37313 8.5 4.86531C8.49974 5.16214 8.53584 5.45789 8.6075 5.74594" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" stroke="#2E7D32"/><path d="M2.83156 9.58906C2.93601 9.57286 3.03268 9.52412 3.10781 9.44977C3.18294 9.37543 3.2327 9.27927 3.25 9.175C3.62781 6.88031 5.30094 5.5 7.25 5.5C9.06031 5.5 10.2694 6.67969 10.7563 7.92938C10.7875 8.00947 10.8391 8.08004 10.906 8.13412C10.9728 8.18821 11.0526 8.22394 11.1375 8.23781C12.7 8.4925 14 9.53594 14 11.35C14 13.2063 12.4813 14.5 10.625 14.5H3.3125C1.76562 14.5 0.5 13.7281 0.5 12.025C0.5 10.5103 1.70844 9.76813 2.83156 9.58906Z" stroke-width="1.6" stroke-linejoin="round" stroke="#2E7D32"/></svg>`,

  rain: `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" style="vertical-align: middle; margin-left: 4px;"><g clip-path="url(#clip0_2700_384)"><path d="M2.66657 9.93266C2.17126 9.4266 1.79761 8.81447 1.57392 8.14262C1.35023 7.47077 1.28237 6.75682 1.37547 6.05486C1.46858 5.3529 1.7202 4.68133 2.1113 4.09102C2.50239 3.50071 3.02269 3.00714 3.63279 2.64769C4.24289 2.28825 4.92679 2.07236 5.63268 2.01638C6.33857 1.96039 7.04795 2.06578 7.70708 2.32457C8.36621 2.58335 8.9578 2.98873 9.43706 3.51002C9.91631 4.0313 10.2706 4.65481 10.4732 5.33333H11.6666C12.3102 5.33325 12.9369 5.54021 13.4539 5.92362C13.9709 6.30703 14.3509 6.84657 14.5377 7.46253C14.7246 8.07849 14.7084 8.73821 14.4915 9.34424C14.2746 9.95027 13.8685 10.4705 13.3332 10.828M10.6666 9.33333V13.3333M5.33323 9.33333V13.3333M7.9999 10.6667V14.6667" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" stroke="#2E7D32"/></g><defs><clipPath id="clip0_2700_384"><rect width="16" height="16" fill="white"/></clipPath></defs></svg>`,

  sun: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" style="vertical-align: middle; margin-left: 4px;"><path d="M12 3V2M12 22V21M21 12H22M2 12H3M18.5 5.5L20 4M4 20L5.5 18.5M4 4L5.5 5.5M18.5 18.5L20 20" stroke-width="2" stroke-linecap="round" stroke="#2E7D32"/><path d="M16 12C16 14.2091 14.2091 16 12 16C9.79086 16 8 14.2091 8 12C8 9.79086 9.79086 8 12 8C14.2091 8 16 9.79086 16 12Z" stroke-width="2" stroke-linecap="round" stroke="#2E7D32"/></svg>`,

  cloud: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" style="vertical-align: middle; margin-left: 4px;"><path d="M5.03396 11.117C4.08817 11.355 3.26184 11.9302 2.71021 12.7344C2.15859 13.5387 1.91964 14.5168 2.03827 15.4848C2.15689 16.4528 2.62492 17.3442 3.35443 17.9915C4.08393 18.6388 5.02469 18.9974 5.99996 19H17C17.706 18.9995 18.4039 18.8495 19.0478 18.5599C19.6917 18.2702 20.267 17.8475 20.7357 17.3195C21.2044 16.7915 21.556 16.1702 21.7673 15.4965C21.9787 14.8229 22.0449 14.1121 21.9617 13.4109C21.8786 12.7098 21.6478 12.0343 21.2848 11.4287C20.9217 10.8232 20.4345 10.3014 19.8552 9.89779C19.2759 9.49412 18.6177 9.21772 17.924 9.08676C17.2302 8.9558 16.5165 8.97327 15.83 9.138L14.5 9.5" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" stroke="#2E7D32"/><path d="M15.8299 9.13799C15.4881 7.78456 14.6445 6.61173 13.47 5.85725C12.2956 5.10277 10.8782 4.82308 9.50517 5.0749C8.13215 5.32671 6.90625 6.09118 6.07598 7.21333C5.2457 8.33549 4.87318 9.73136 5.03392 11.118C5.03392 11.118 5.18692 12 5.49992 12.5" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" stroke="#2E7D32"/></svg>`
};

export function resolveMealSlotVisual(slotCtx, now = new Date()) {
  const hour = now.getHours();
  const slot = String(slotCtx?.slot || '').toLowerCase();
  const labelLower = String(slotCtx?.label || '').toLowerCase();

  // 1. Khuya (22h - 4h59 hoặc nhãn "khuya")
  if (slot === 'khuya' || labelLower.includes('khuya') || hour >= 22 || hour < 5) {
    return { key: 'nightCloud', svg: CHIP_SVGS.nightCloud };
  }
  // 2. Sáng (5h - 10h59 hoặc nhãn "sáng")
  if (slot === 'sang' || labelLower.includes('sáng') || (hour >= 5 && hour < 11)) {
    return { key: 'sunrise', svg: CHIP_SVGS.sunrise };
  }
  // 3. Trưa / Chiều (11h - 17h59 hoặc nhãn "trưa"/"chiều")
  if (slot === 'trua' || slot === 'chieu' || labelLower.includes('trưa') || labelLower.includes('chiều') || (hour >= 11 && hour < 18)) {
    return { key: 'sun', svg: CHIP_SVGS.sun };
  }
  // 4. Tối (18h - 21h59)
  return { key: 'moon', svg: CHIP_SVGS.moon };
}

export function renderRecipeContextChips(slotCtx, weatherCtx, now = new Date()) {
  const mealChip = document.getElementById('context-meal-chip');
  if (mealChip && slotCtx) {
    const mealVisual = resolveMealSlotVisual(slotCtx, now);
    mealChip.innerHTML = `
      <span>${slotCtx.label} · ${slotCtx.timeStr}</span>
      ${mealVisual.svg}
    `;
  }

  const weatherChip = document.getElementById('context-weather-chip');
  if (weatherChip && weatherCtx) {
    const tempText = weatherCtx.temp_c != null ? ` · ${Math.round(weatherCtx.temp_c)}°C` : '';
    const cat = String(weatherCtx.weatherCategory || '').toLowerCase();
    const labelLower = (weatherCtx.label || '').toLowerCase();

    let weatherSvg = CHIP_SVGS.cloud; // Mặc định mát mẻ / nhiều mây
    if (labelLower.includes('mưa') || labelLower.includes('dông') || labelLower.includes('rain')) {
      weatherSvg = CHIP_SVGS.rain;
    } else if (labelLower.includes('nắng') || labelLower.includes('hot') || labelLower.includes('sun')) {
      weatherSvg = CHIP_SVGS.sun;
    } else if (labelLower.includes('mát') || labelLower.includes('mây') || labelLower.includes('cloud')) {
      weatherSvg = CHIP_SVGS.cloud;
    } else if (cat === 'rainy') {
      weatherSvg = CHIP_SVGS.rain;
    } else if (cat === 'hot') {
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