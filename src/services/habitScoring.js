/**
 * habitScoring.js [F3 - Gợi ý thông minh]
 *
 * Nhận kết quả từ matchAndRankRecipes (js/algorithm.js) và cộng thêm điểm hành vi dựa trên
 * nhật ký nấu ăn (activityLogService, loại sự kiện 'cook'). Hàm thuần: không đọc/ghi storage,
 * không sửa object đầu vào.
 *
 * Ba tín hiệu được cộng vào, mỗi tín hiệu chuẩn hóa về khoảng [0, 1] rồi nhân trọng số:
 *  - Tần suất theo khung giờ (xem getMealSlot trong ../utils/timeUtils.js): đã nấu món này
 *    bao nhiêu lần đúng vào khung giờ hiện tại, dùng công thức bão hòa nên nấu thêm nhiều lần
 *    không làm điểm tăng mãi.
 *  - Độ gần đây: PHẠT (trừ điểm) nếu món vừa được nấu gần đây, để tránh gợi ý lặp lại ngay
 *    món hôm qua mới nấu. Phạt giảm dần về 0 sau RECENCY_WINDOW_DAYS ngày.
 *  - Độ hợp thời tiết: tỷ lệ các lần nấu món này trước đây trùng với `weatherCategory` hiện tại,
 *    tính trên các lần nấu có ghi nhận thời tiết. Món chưa từng được ghi nhận thời tiết thì
 *    không được cộng cũng không bị trừ điểm.
 *
 * `final_score` (điểm chống lãng phí của matchAndRankRecipes) được GIỮ NGUYÊN, không sửa.
 * Điểm hành vi nằm ở trường mới `habit_score`, và `combined_score = final_score + habit_score`
 * là điểm dùng để sắp xếp lại danh sách. Tách hai điểm cho phép Frontend hiển thị riêng
 * "vì sao gợi ý" nếu muốn, thay vì trộn lẫn hai lý do khác nhau vào một con số.
 *
 * Người dùng mới (log rỗng, hoặc không có lần nấu nào khớp bất kỳ tín hiệu nào): mọi
 * habit_score = 0, nên combined_score bằng đúng final_score gốc và thứ tự không đổi — kết quả
 * coi như giống matchAndRankRecipes, chỉ thêm 2 trường habit_score/habit_breakdown.
 */
import { getMealSlot } from '../utils/timeUtils.js';
import { getRecipeSlots } from './mealPlanService.js';
import { matchAndRankRecipes } from '../../js/algorithm.js';


export const DEFAULT_WEIGHTS = {
    frequency: 8,         // trọng số cho tần suất nấu đúng khung giờ
    recency_penalty: 6,   // trọng số PHẠT khi vừa nấu gần đây
    weather: 4            // trọng số cho độ hợp thời tiết
};

export const FREQUENCY_SATURATION = 3;  // nấu ~3 lần là đạt phần lớn điểm tần suất, không tăng mãi
export const RECENCY_WINDOW_DAYS = 3;   // sau ngần này ngày thì không còn bị phạt vì "vừa nấu"

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function toDate(value, name) {
    if (value instanceof Date) {
        if (Number.isNaN(value.getTime())) throw new TypeError(`${name} là Date không hợp lệ`);
        return value;
    }
    if (typeof value === 'number' || typeof value === 'string') {
        const parsed = new Date(value);
        if (Number.isNaN(parsed.getTime())) throw new TypeError(`${name} không parse được thành ngày giờ hợp lệ: ${String(value)}`);
        return parsed;
    }
    throw new TypeError(`${name} phải là Date, chuỗi ISO hoặc số mili-giây (nhận được: ${String(value)})`);
}

function assertRankedRecipe(recipe, index) {
    if (!recipe || typeof recipe !== 'object') {
        throw new TypeError(`rankedRecipes[${index}] phải là một object`);
    }
    if (typeof recipe.recipe_id !== 'string' || recipe.recipe_id === '') {
        throw new TypeError(`rankedRecipes[${index}].recipe_id phải là chuỗi không rỗng`);
    }
    if (typeof recipe.final_score !== 'number' || !Number.isFinite(recipe.final_score)) {
        throw new TypeError(`rankedRecipes[${index}].final_score phải là số hữu hạn`);
    }
}

function round2(value) {
    return Math.round(value * 100) / 100;
}

/**
 * Dựng lịch sử nấu ăn theo từng công thức từ nhật ký hoạt động.
 * Chỉ dùng sự kiện `type === 'cook'`; các loại khác (use, discard, add...) được bỏ qua,
 * kể cả loại chưa biết trong tương lai, để không vỡ khi nhật ký có thêm loại sự kiện mới.
 *
 * @throws {TypeError} một sự kiện 'cook' thiếu recipe_id hoặc at hợp lệ
 */
function buildCookHistory(log, nowDate) {
    const history = new Map(); // recipe_id -> [{ at, slot, weather }]

    log.forEach((entry, index) => {
        if (!entry || typeof entry !== 'object' || entry.type !== 'cook') return;

        if (typeof entry.recipe_id !== 'string' || entry.recipe_id === '') {
            throw new TypeError(`log[${index}] là sự kiện 'cook' nhưng thiếu recipe_id hợp lệ`);
        }
        const rawAt = entry.at !== undefined ? entry.at : entry.timestamp;
        const at = toDate(rawAt, `log[${index}].at`);
        if (at > nowDate) {
            // Nhật ký không nên có sự kiện nấu trong tương lai: khả năng cao là bug (đồng hồ lệch,
            // ghi sai thời điểm) hơn là dữ liệu hợp lệ. Báo lỗi sớm thay vì âm thầm cho ra
            // "số ngày kể từ lần nấu gần nhất" là số âm, làm sai công thức phạt độ gần đây.
            throw new TypeError(`log[${index}] (recipe_id="${entry.recipe_id}") có thời điểm nấu ở tương lai so với now`);
        }

        const rawWeather = entry.weather_category !== undefined ? entry.weather_category : entry.weatherCategory;
        if (!history.has(entry.recipe_id)) history.set(entry.recipe_id, []);
        history.get(entry.recipe_id).push({
            at,
            slot: getMealSlot(at),
            weather: typeof rawWeather === 'string' ? rawWeather : null
        });
    });

    return history;
}

/**
 * Cộng điểm hành vi vào kết quả của matchAndRankRecipes và sắp xếp lại theo combined_score.
 *
 * @param {Array} rankedRecipes - Kết quả của matchAndRankRecipes (cần recipe_id, final_score;
 *   các trường khác như missing_ingredients được giữ nguyên, truyền qua không đổi)
 * @param {Object} options
 * @param {Date|string|number} [options.now=new Date()] - Thời điểm hiện tại
 * @param {string|null} [options.weatherCategory=null] - Thời tiết hiện tại (ví dụ 'nong', 'mua').
 *   null/undefined thì bỏ qua tín hiệu thời tiết hoàn toàn (không cộng, không trừ)
 * @param {Array} [options.log=[]] - Nhật ký hoạt động; chỉ sự kiện `type:'cook'` được dùng,
 *   mỗi sự kiện cần `{ recipe_id, at, weather_category? }`
 * @param {Object} [options.weights] - Ghi đè DEFAULT_WEIGHTS
 * @returns {Array} Bản sao của rankedRecipes (giữ nguyên mọi trường gốc), mỗi phần tử có thêm:
 *   - habit_score: điểm hành vi đã cộng dồn (có thể âm), làm tròn 2 chữ số
 *   - combined_score: final_score + habit_score, làm tròn 2 chữ số — dùng để sắp xếp
 *   - habit_breakdown: { cooked_count_in_slot, days_since_last_cooked, matching_weather }
 *     số liệu thô để Frontend tự diễn giải thành câu "vì sao gợi ý" theo văn phong của họ
 *   Sắp theo combined_score giảm dần; các mục bằng điểm giữ nguyên thứ tự ban đầu.
 * @throws {TypeError} rankedRecipes, log hoặc now không hợp lệ
 */
export function rankWithHabits(rankedRecipes, { now = new Date(), weatherCategory = null, log = [], weights = {} } = {}) {
    if (!Array.isArray(rankedRecipes)) {
        throw new TypeError('rankedRecipes phải là một mảng');
    }
    rankedRecipes.forEach(assertRankedRecipe);
    if (!Array.isArray(log)) {
        throw new TypeError('log phải là một mảng');
    }

    const nowDate = toDate(now, 'now');
    const currentSlot = getMealSlot(nowDate);
    const history = buildCookHistory(log, nowDate);
    const w = { ...DEFAULT_WEIGHTS, ...weights };

    const scored = rankedRecipes.map(recipe => {
        const events = history.get(recipe.recipe_id) ?? [];

        // Tần suất đúng khung giờ hiện tại, chuẩn hóa bão hòa về [0, 1)
        const slotEventCount = events.filter(event => event.slot === currentSlot).length;
        const frequencyScore = slotEventCount / (slotEventCount + FREQUENCY_SATURATION);

        // Độ gần đây: phạt nếu lần nấu gần nhất (bất kỳ khung giờ nào) còn mới
        let daysSinceLastCooked = null;
        let recencyPenalty = 0;
        if (events.length > 0) {
            const lastCookedAt = events.reduce((latest, event) => (event.at > latest ? event.at : latest), events[0].at);
            daysSinceLastCooked = round2((nowDate - lastCookedAt) / MS_PER_DAY);
            if (daysSinceLastCooked < RECENCY_WINDOW_DAYS) {
                recencyPenalty = Math.max(0, 1 - daysSinceLastCooked / RECENCY_WINDOW_DAYS);
            }
        }

        // Độ hợp thời tiết: tỷ lệ các lần nấu có thời tiết trùng, trong số lần có ghi nhận thời tiết
        let weatherFitScore = 0;
        let matchingWeather = null;
        if (weatherCategory) {
            const withWeather = events.filter(event => event.weather !== null);
            if (withWeather.length > 0) {
                const matching = withWeather.filter(event => event.weather === weatherCategory).length;
                weatherFitScore = matching / withWeather.length;
                matchingWeather = matching > 0;
            }
        }

        const habitScore = round2(
            w.frequency * frequencyScore - w.recency_penalty * recencyPenalty + w.weather * weatherFitScore
        );

        return {
            ...recipe,
            habit_score: habitScore,
            combined_score: round2(recipe.final_score + habitScore),
            habit_breakdown: {
                cooked_count_in_slot: slotEventCount,
                days_since_last_cooked: daysSinceLastCooked,
                matching_weather: matchingWeather
            }
        };
    });

    scored.sort((a, b) => b.combined_score - a.combined_score);
    return scored;
}

/**
 * [F3 - Gợi ý thông minh] Gợi ý theo BỐI CẢNH (đúng buổi hiện tại, hợp thời tiết, hay được nấu
 * vào giờ này) — dùng cho khối "Dành cho bữa tối nay" (hoặc sáng/trưa), KHÁC với màn "Món ăn"
 * chính (nơi mục đích là "nấu được ngay" nên lọc bỏ món match_ratio thấp là hợp lý).
 *
 * Khối gợi ý theo bối cảnh KHÔNG nên lọc theo match_ratio: một người mới dùng app, tủ trống,
 * chưa có nhật ký nấu vẫn nên thấy vài món hợp buổi/thời tiết để bắt đầu — match_ratio = 0% lúc
 * đó là bình thường (vì tủ trống thật), không phải dấu hiệu "không có gì phù hợp". Hàm này vì vậy
 * KHÔNG tự lọc hay cắt bớt theo match_ratio hay combined_score — nó chỉ XẾP HẠNG đúng theo bối
 * cảnh và trả về toàn bộ danh sách (đã lọc theo buổi). Số lượng hiển thị bao nhiêu món là việc
 * của Frontend (ví dụ `.slice(0, 4)`), giống quy ước đã thống nhất cho mọi danh sách gợi ý khác.
 *
 * Thứ tự xử lý: lọc recipes theo đúng buổi hiện tại (getRecipeSlots) -> chấm điểm chống lãng phí
 * với tủ hiện có (matchAndRankRecipes, kể cả khi tủ rỗng) -> cộng điểm hành vi (rankWithHabits).
 *
 * @param {Array} recipes - Toàn bộ công thức (từ data.json)
 * @param {Object} userFridge - Tủ hiện có, dạng { ingredient_id: { amount, remaining_days } }.
 *   Truyền {} nếu tủ trống — hàm vẫn chạy bình thường, chỉ là mọi match_ratio sẽ là 0.
 * @param {Object} [options]
 * @param {Date|string|number} [options.now=new Date()] - Thời điểm hiện tại, quyết định buổi nào
 * @param {string|null} [options.weatherCategory=null] - Thời tiết hiện tại (vd 'mua', 'nong')
 * @param {Array} [options.log=[]] - Nhật ký hoạt động (chỉ sự kiện 'cook' được dùng)
 * @param {Object} [options.weights] - Ghi đè DEFAULT_WEIGHTS của rankWithHabits
 * @param {Object} [options.matchOptions] - Ghi đè options cho matchAndRankRecipes (vd { servings })
 * @returns {Array} Danh sách món hợp buổi hiện tại, đã xếp hạng theo combined_score giảm dần.
 *   Mỗi phần tử có đủ các trường của matchAndRankRecipes (match_ratio, missing_ingredients...)
 *   cộng thêm habit_score/combined_score/habit_breakdown của rankWithHabits. Mảng RỖNG chỉ khi
 *   không có công thức nào khai báo đúng buổi hiện tại (hiếm, vì thiếu meal_type thì mặc định
 *   hợp mọi buổi) — khác với "Chưa có món phù hợp" do lọc match_ratio sai như lỗi đang gặp.
 * @throws {TypeError} recipes, userFridge, log hoặc now không hợp lệ (ném từ các hàm bên dưới)
 */
export function rankByContext(recipes, userFridge, options = {}) {
    if (!Array.isArray(recipes)) {
        throw new TypeError('recipes phải là một mảng công thức');
    }
    if (!userFridge || typeof userFridge !== 'object' || Array.isArray(userFridge)) {
        throw new TypeError('userFridge phải là một object (dùng {} nếu tủ trống)');
    }

    const nowDate = options.now ?? new Date();
    const currentSlot = getMealSlot(nowDate); // ném lỗi sớm nếu `now` sai, trước khi lọc tốn công

    const recipesForSlot = recipes.filter(recipe => getRecipeSlots(recipe).includes(currentSlot));

    const matched = matchAndRankRecipes(userFridge, recipesForSlot, options.matchOptions ?? {});

    return rankWithHabits(matched, {
        now: nowDate,
        weatherCategory: options.weatherCategory ?? null,
        log: options.log ?? [],
        weights: options.weights ?? {}
    });
}