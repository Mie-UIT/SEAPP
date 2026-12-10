const BGM_STORAGE_KEY = 'miaucook_bgm_enabled';
const SFX_STORAGE_KEY = 'miaucook_sfx_enabled';
const BGM_VIDEO_KEY = 'miaucook_bgm_video_id';
const BGM_VOLUME_KEY = 'miaucook_bgm_volume';
export const DEFAULT_BGM_VIDEO_ID = 'QAUoVdGDplM';

export const BGM_PRESETS = [
  { id: 'QAUoVdGDplM', label: 'Khát vọng 20 — UIT' },
  { id: 'ofN9sVINKPI', label: 'Lofi Chill Bếp Ấm' },
  { id: 'rLGN9xGuy_s', label: 'Piano Nấu Ăn Nhẹ Nhàng' },
  { id: 'JJagA9utgmA', label: 'Góc Bếp Chiều Mưa' },
  { id: 'jfKfPfyJRdk', label: 'Lofi Chill Bếp Ấm' },
  { id: 'fycpbDzYdPo', label: 'Bếp Nhỏ Nắng Nhẹ' },
  { id: '5qap5aO4i9A', label: 'Piano Nhẹ Nhàng' }
];


let audioCtx = null;
let ytPlayer = null;
let ytReady = false;
let ytApiLoading = false;
let bgmStateListener = null;

function getAudioContext() {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function extractYouTubeVideoId(input) {
  const raw = String(input || '').trim();
  if (!raw) return DEFAULT_BGM_VIDEO_ID;
  if (/^[a-zA-Z0-9_-]{11}$/.test(raw)) return raw;
  try {
    const u = new URL(raw.startsWith('http') ? raw : `https://${raw}`);
    if (u.hostname.includes('youtu.be')) {
      const id = u.pathname.replace(/^\//, '').split('/')[0];
      if (/^[a-zA-Z0-9_-]{11}$/.test(id)) return id;
    }
    const vParam = u.searchParams.get('v');
    if (vParam && /^[a-zA-Z0-9_-]{11}$/.test(vParam)) return vParam;
    const parts = u.pathname.split('/').filter(Boolean);
    const idx = parts.findIndex(p => ['shorts', 'embed', 'live'].includes(p));
    if (idx >= 0 && parts[idx + 1] && /^[a-zA-Z0-9_-]{11}$/.test(parts[idx + 1])) {
      return parts[idx + 1];
    }
  } catch {}
  return DEFAULT_BGM_VIDEO_ID;
}

export function getBgmVideoId() {
  try {
    if (typeof localStorage === 'undefined') return DEFAULT_BGM_VIDEO_ID;
    return localStorage.getItem(BGM_VIDEO_KEY) || DEFAULT_BGM_VIDEO_ID;
  } catch {
    return DEFAULT_BGM_VIDEO_ID;
  }
}

export function setBgmVideoId(input) {
  const vid = extractYouTubeVideoId(input);
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(BGM_VIDEO_KEY, vid);
    }
  } catch {}
  if (ytPlayer && ytReady) {
    try {
      if (isBgmEnabled()) {
        ytPlayer.loadVideoById({ videoId: vid, suggestedQuality: 'small' });
        applyYouTubeVolume(ytPlayer, getBgmVolume());
      } else if (typeof ytPlayer.cueVideoById === 'function') {
        ytPlayer.cueVideoById({ videoId: vid });
        applyYouTubeVolume(ytPlayer, getBgmVolume());
      } else {
        ytPlayer.loadVideoById({ videoId: vid });
        ytPlayer.pauseVideo();
      }
    } catch {}
  }
  return vid;
}



export function getBgmVolume() {
  try {
    if (typeof localStorage === 'undefined') return 28;
    const raw = localStorage.getItem(BGM_VOLUME_KEY);
    if (raw === null || raw.trim() === '') return 28;
    const v = Number(raw);
    return Number.isFinite(v) ? Math.min(100, Math.max(0, Math.round(v))) : 28;
  } catch {
    return 28;
  }
}

function applyYouTubeVolume(player, volume) {
  if (!player) return;
  try {
    player.setVolume(volume);
    if (volume > 0 && typeof player.isMuted === 'function' && player.isMuted()) {
      if (typeof player.unMute === 'function') player.unMute();
    }
  } catch {}
}

export function setBgmVolume(vol) {
  const safe = Math.min(100, Math.max(0, Math.round(Number(vol) || 0)));
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(BGM_VOLUME_KEY, String(safe));
    }
  } catch {}
  if (ytPlayer && ytReady) {
    applyYouTubeVolume(ytPlayer, safe);
  }
  return safe;
}

export function isSfxEnabled() {
  try {
    if (typeof localStorage === 'undefined') return true;
    return localStorage.getItem(SFX_STORAGE_KEY) !== 'false';
  } catch {
    return true;
  }
}

export function setSfxEnabled(enabled) {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(SFX_STORAGE_KEY, enabled ? 'true' : 'false');
    }
  } catch {}
}

export function isBgmEnabled() {
  try {
    if (typeof localStorage === 'undefined') return true;
    return localStorage.getItem(BGM_STORAGE_KEY) !== 'false';
  } catch {
    return true;
  }
}


// Pause Video trên link nhúng Youtube
function stopBgmPlayer() {
  if (!ytPlayer || !ytReady) return;
  try {
    if (typeof ytPlayer.pauseVideo === 'function') {
      ytPlayer.pauseVideo();
    }
  } catch {}
}

function startBgmPlayer() {
  if (!ytPlayer || !ytReady) return;
  try {
    applyYouTubeVolume(ytPlayer, getBgmVolume());
    if (typeof ytPlayer.playVideo === 'function') {
      ytPlayer.playVideo();
    }
  } catch {}
}

export function setBgmEnabled(enabled) {
  const isOn = Boolean(enabled);
  const prev = isBgmEnabled();

  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(BGM_STORAGE_KEY, isOn ? 'true' : 'false');
    }
  } catch {}

  if (isOn) {
    startBgmPlayer();
  } else {
    stopBgmPlayer();
  }

  if (prev !== isOn) {
    notifyBgmState();
  }
}



function playTone(freqStart, freqEnd, durationSec, volume = 0.055, type = 'sine', delaySec = 0) {
  if (!isSfxEnabled()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const startAt = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, startAt);
    if (freqEnd && freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(freqEnd, startAt + durationSec);
    }

    gain.gain.setValueAtTime(0.0001, startAt);
    gain.gain.exponentialRampToValueAtTime(volume, startAt + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, startAt + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startAt);
    osc.stop(startAt + durationSec + 0.01);
  } catch {}
}

/** Tiếng chạm nhẹ khi ấn thẻ, nút bấm, chip lọc */
export function playTapSound() {
  playTone(500, 660, 0.055, 0.05, 'sine', 0);
}

/** Tiếng nốt đôi êm tai khi chuyển mục ở thanh điều hướng */
export function playTabSound() {
  playTone(523.25, 587.33, 0.065, 0.05, 'triangle', 0);
  playTone(659.25, 783.99, 0.085, 0.045, 'sine', 0.05);
}

const MEOW_VARIANTS = [
  // 1. Meo ngắn vui vẻ ("Meo!")
  (ctx, baseDelay = 0) => {
    const start = ctx.currentTime + baseDelay;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, start);
    osc.frequency.exponentialRampToValueAtTime(840, start + 0.08);
    osc.frequency.exponentialRampToValueAtTime(580, start + 0.22);

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1100, start);
    filter.Q.setValueAtTime(1.8, start);

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.11, start + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.23);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 0.25);
  },
  // 2. Meow nũng nịu kéo dài ("Meow~")
  (ctx, baseDelay = 0) => {
    const start = ctx.currentTime + baseDelay;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(460, start);
    osc.frequency.exponentialRampToValueAtTime(790, start + 0.12);
    osc.frequency.exponentialRampToValueAtTime(420, start + 0.36);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1400, start);
    filter.frequency.exponentialRampToValueAtTime(900, start + 0.36);

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.065, start + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.37);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 0.39);
  },
  // 3. Méo đôi nhí nhảnh ("Meo meo!")
  (ctx, baseDelay = 0) => {
    MEOW_VARIANTS[0](ctx, baseDelay);
    const start2 = ctx.currentTime + baseDelay + 0.18;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(600, start2);
    osc.frequency.exponentialRampToValueAtTime(920, start2 + 0.07);
    osc.frequency.exponentialRampToValueAtTime(660, start2 + 0.18);

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1250, start2);
    filter.Q.setValueAtTime(1.6, start2);

    gain.gain.setValueAtTime(0.0001, start2);
    gain.gain.exponentialRampToValueAtTime(0.1, start2 + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, start2 + 0.19);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start2);
    osc.stop(start2 + 0.21);
  },
  // 4. Meo trầm ấm áp ("Mèoo~")
  (ctx, baseDelay = 0) => {
    const start = ctx.currentTime + baseDelay;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(380, start);
    osc.frequency.exponentialRampToValueAtTime(610, start + 0.11);
    osc.frequency.exponentialRampToValueAtTime(340, start + 0.31);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1000, start);

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.095, start + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.32);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 0.34);
  },
  // 5. Meo cao phấn khích ("Miáoo!")
  (ctx, baseDelay = 0) => {
    const start = ctx.currentTime + baseDelay;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(640, start);
    osc.frequency.exponentialRampToValueAtTime(1080, start + 0.09);
    osc.frequency.exponentialRampToValueAtTime(760, start + 0.24);

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1350, start);
    filter.Q.setValueAtTime(1.5, start);

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.095, start + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.25);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 0.27);
  }
];

/** Phát ngẫu nhiên 1 trong 5 tiếng "Meo" khi chạm vào Mèo Méo */
export function playMiauSound() {
  if (!isSfxEnabled()) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const idx = Math.floor(Math.random() * MEOW_VARIANTS.length);
    MEOW_VARIANTS[idx](ctx, 0);
  } catch {}
}

function notifyBgmState() {
  if (typeof bgmStateListener === 'function') {
    bgmStateListener(isBgmEnabled());
  }
}

function mountYouTubePlayer(containerId) {
  if (typeof window === 'undefined' || !window.YT || !window.YT.Player) return;
  if (ytPlayer) return;
  const el = document.getElementById(containerId);
  if (!el) return;

  const activeVid = getBgmVideoId();
  const shouldAutoPlay = isBgmEnabled() ? 1 : 0;

  ytPlayer = new window.YT.Player(containerId, {
    height: '225',
    width: '480',
    videoId: activeVid,
    playerVars: {
      autoplay: shouldAutoPlay,
      controls: 1,
      loop: 1,
      playlist: activeVid,
      playsinline: 1,
      modestbranding: 1,
      rel: 0,
      origin: window.location.origin
    },
    events: {
      onReady: (event) => {
        ytReady = true;
        try {
          applyYouTubeVolume(event.target, getBgmVolume());
          if (isBgmEnabled()) {
            event.target.playVideo();
          } else {
            event.target.pauseVideo();
          }
        } catch {}
        notifyBgmState();
      },
      onStateChange: (event) => {
        // 1 = PLAYING: đồng bộ icon sang Đang bật nếu đang tắt
        if (event.data === 1) {
          if (!isBgmEnabled()) {
            setBgmEnabled(true);
          } else {
            notifyBgmState();
          }
          return;
        }
        // 2 = PAUSED: đồng bộ icon sang Tắt nếu đang bật
        if (event.data === 2) {
          if (isBgmEnabled()) {
            setBgmEnabled(false);
          } else {
            notifyBgmState();
          }
          return;
        }
        // 0 = ENDED: phát lại nếu đang bật
        if (event.data === 0 && isBgmEnabled()) {
          try {
            event.target.playVideo();
          } catch {}
        }
      }
    }
  });
}

export function initBgmPlayer(containerId = 'yt-bgm-player', onStateChange = null) {
  bgmStateListener = onStateChange;
  notifyBgmState();
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (window.YT && window.YT.Player) {
    mountYouTubePlayer(containerId);
    return;
  }
  const prevReady = window.onYouTubeIframeAPIReady;
  window.onYouTubeIframeAPIReady = () => {
    if (typeof prevReady === 'function') prevReady();
    mountYouTubePlayer(containerId);
  };
  if (!ytApiLoading) {
    ytApiLoading = true;
    const tag = document.createElement('script');
    tag.src = 'https://www.youtube.com/iframe_api';
    tag.async = true;
    document.head.appendChild(tag);
  }
}

export function ensureBgmStartedOnGesture() {
  if (!isBgmEnabled()) return;
  getAudioContext();
  if (!ytPlayer) {
    initBgmPlayer('yt-bgm-player', bgmStateListener);
    return;
  }
  if (ytPlayer && ytReady) {
    try {
      const state = typeof ytPlayer.getPlayerState === 'function' ? ytPlayer.getPlayerState() : -1;
      // Chỉ tự phát khi chưa từng chạy (-1) hoặc đang cued (5)
      if (state === -1 || state === 5) {
        startBgmPlayer();
      }
    } catch {}
  }
}

export function toggleBgm() {
  const next = !isBgmEnabled();
  getAudioContext();
  if (next && !ytPlayer) {
    initBgmPlayer('yt-bgm-player', bgmStateListener);
  }
  setBgmEnabled(next);
  notifyBgmState();
  return next;
}

/**
 * Phát tiếng tích tắc nhẹ nhàng cho đồng hồ đếm ngược.
 */
export function playTimerTickSound() {
  if (!isSfxEnabled()) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1050, now);
    osc.frequency.exponentialRampToValueAtTime(680, now + 0.025);

    gain.gain.setValueAtTime(0.03, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.028);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.03);
  } catch {}
}
