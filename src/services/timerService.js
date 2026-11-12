/**
 * Service Đồng hồ Bấm giờ Nấu ăn (Cooking Timer)
 * Hỗ trợ đếm ngược thời gian nấu theo món, phát chuông báo Web Audio và rung điện thoại khi hoàn tất.
 * Hoạt động 100% Client-side, không cần mạng, không cần file âm thanh bên ngoài.
 */

export const TIMER_PRESETS = {
  EGG_SOFT: { id: 'egg_soft', label: 'Trứng lòng đào', minutes: 6, seconds: 360 },
  EGG_MEDIUM: { id: 'egg_medium', label: 'Trứng lòng đào dẻo', minutes: 8, seconds: 480 },
  BLANCH_VEG: { id: 'blanch_veg', label: 'Chần rau xanh giòn', minutes: 2, seconds: 120 },
  QUICK_STIR: { id: 'quick_stir', label: 'Xào nhanh lửa lớn', minutes: 5, seconds: 300 },
  BRAISE_MEAT: { id: 'braise_meat', label: 'Kho thịt / Kho cá', minutes: 20, seconds: 1200 },
  STEW_SOUP: { id: 'stew_soup', label: 'Hầm canh / Nấu sườn', minutes: 30, seconds: 1800 }
};

/**
 * Định dạng số giây thành chuỗi thời gian hiển thị "MM:SS"
 * @param {number} totalSeconds
 * @returns {string} Ví dụ: 360 -> "06:00", 75 -> "01:15"
 */
export function formatTime(totalSeconds) {
  const safeSeconds = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const minutes = Math.floor(safeSeconds / 60);
  const seconds = safeSeconds % 60;
  const pad = (num) => String(num).padStart(2, '0');
  return `${pad(minutes)}:${pad(seconds)}`;
}

/**
 * Rung thiết bị di động theo nhịp báo động (Web Vibration API)
 * @param {Array<number>} pattern - Mảng mili-giây [rung, nghỉ, rung, nghỉ, rung dài]
 * @returns {boolean} Kết quả gọi API rung
 */
export function triggerVibration(pattern = [400, 200, 400, 200, 800]) {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      return navigator.vibrate(pattern);
    } catch {
      return false;
    }
  }
  return false;
}

/**
 * Phát chuông báo bíp bíp bằng Web Audio API (Dung lượng 0kb, âm thanh trong trẻo, không cần mp3)
 * @param {Object} options
 * @returns {boolean} Trạng thái kích hoạt âm thanh
 */
export function playAlarmSound(options = { beeps: 3, frequency: 880, durationMs: 150 }) {
  if (typeof window === 'undefined') return false;

  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return false;

  try {
    const ctx = new AudioCtx();
    const { beeps = 3, frequency = 880, durationMs = 150 } = options;

    for (let i = 0; i < beeps; i++) {
      const startTime = ctx.currentTime + (i * (durationMs + 100)) / 1000;
      const stopTime = startTime + durationMs / 1000;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(i === beeps - 1 ? frequency * 1.25 : frequency, startTime);

      gain.gain.setValueAtTime(0.001, startTime);
      gain.gain.exponentialRampToValueAtTime(0.3, startTime + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, stopTime);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(startTime);
      osc.stop(stopTime);
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Yêu cầu quyền thông báo trình duyệt (Web Notification API)
 * @returns {Promise<string>} 'granted' | 'denied' | 'default' | 'unsupported'
 */
export async function requestNotificationPermission() {
  if (typeof window !== 'undefined' && 'Notification' in window) {
    try {
      return await Notification.requestPermission();
    } catch {
      return 'denied';
    }
  }
  return 'unsupported';
}

/**
 * Gửi thông báo trình duyệt khi nấu xong
 * @param {string} title
 * @param {string} body
 * @returns {boolean}
 */
export function sendTimerNotification(title = 'SmartBếp Báo Hết Giờ!', body = 'Món ăn của bạn đã nấu xong rồi, hãy tắt bếp nhé.') {
  if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
    try {
      new Notification(title, {
        body,
        icon: '/public/icons/icon-192.png'
      });
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

/**
 * Kích hoạt tổng hợp báo động: Âm thanh + Rung + Thông báo
 * @param {string} dishName - Tên món ăn vừa nấu xong
 */
export function triggerCookingAlarm(dishName = 'Món ăn') {
  playAlarmSound();
  triggerVibration();
  sendTimerNotification('SmartBếp: Nấu xong rồi! 🍲', `${dishName} đã hết thời gian nấu, mau kiểm tra và tắt bếp nhé.`);
}

/**
 * Factory tạo đối tượng Điều khiển Đồng hồ Bấm giờ
 * @param {number} durationSeconds - Số giây đếm ngược ban đầu
 * @param {Object} callbacks - { onTick, onFinish, onStateChange }
 * @returns {Object} Bộ điều khiển Timer
 */
export function createCookingTimer(durationSeconds = 300, callbacks = {}) {
  let totalSeconds = Math.max(1, Math.floor(durationSeconds));
  let remainingSeconds = totalSeconds;
  let isRunning = false;
  let isPaused = false;
  let intervalId = null;

  function notifyState() {
    if (typeof callbacks.onStateChange === 'function') {
      callbacks.onStateChange(getState());
    }
  }

  function tick() {
    if (remainingSeconds > 0) {
      remainingSeconds--;
      if (typeof callbacks.onTick === 'function') {
        callbacks.onTick(remainingSeconds, formatTime(remainingSeconds));
      }
      notifyState();

      if (remainingSeconds === 0) {
        stop();
        if (typeof callbacks.onFinish === 'function') {
          callbacks.onFinish(getState());
        }
      }
    }
  }

  function start() {
    if (isRunning) return;
    if (remainingSeconds <= 0) {
      remainingSeconds = totalSeconds;
    }
    isRunning = true;
    isPaused = false;
    notifyState();

    if (typeof callbacks.onTick === 'function') {
      callbacks.onTick(remainingSeconds, formatTime(remainingSeconds));
    }

    intervalId = setInterval(tick, 1000);
  }

  function pause() {
    if (!isRunning || isPaused) return;
    if (intervalId) {
      clearInterval(intervalId);
      intervalId = null;
    }
    isPaused = true;
    isRunning = false;
    notifyState();
  }

  function resume() {
    if (!isPaused) return;
    start();
  }

  function stop() {
    if (intervalId) {
      clearInterval(intervalId);
      intervalId = null;
    }
    isRunning = false;
    isPaused = false;
    notifyState();
  }

  function reset(newSeconds = null) {
    stop();
    if (typeof newSeconds === 'number' && newSeconds > 0) {
      totalSeconds = Math.floor(newSeconds);
    }
    remainingSeconds = totalSeconds;
    if (typeof callbacks.onTick === 'function') {
      callbacks.onTick(remainingSeconds, formatTime(remainingSeconds));
    }
    notifyState();
  }

  function getState() {
    return {
      totalSeconds,
      remainingSeconds,
      formattedTime: formatTime(remainingSeconds),
      isRunning,
      isPaused,
      isFinished: remainingSeconds === 0
    };
  }

  return {
    start,
    pause,
    resume,
    stop,
    reset,
    getState
  };
}

