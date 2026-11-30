// audio.js — all sound is synthesized with WebAudio. No audio files, no network.
// Small blips and thunks: chop, pickup, growl, hurt, build, eat, cook, win, lose.

let audioCtx = null;
let masterGain = null;
let crackleTimer = null;

export function ensureAudio() {
  if (audioCtx) {
    if (audioCtx.state === 'suspended') audioCtx.resume();
    return;
  }
  try {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    masterGain = audioCtx.createGain();
    masterGain.gain.value = 0.35;
    masterGain.connect(audioCtx.destination);
  } catch (err) {
    audioCtx = null;
  }
}

function tone(freq, dur, type, vol, slideTo) {
  if (!audioCtx || !masterGain) return;
  const now = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = type || 'sine';
  osc.frequency.setValueAtTime(freq, now);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + dur);
  gain.gain.setValueAtTime(vol || 0.2, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
  osc.connect(gain);
  gain.connect(masterGain);
  osc.start(now);
  osc.stop(now + dur + 0.02);
}

function noiseBurst(dur, vol, lowpass) {
  if (!audioCtx || !masterGain) return;
  const now = audioCtx.currentTime;
  const len = Math.floor(audioCtx.sampleRate * dur);
  const buffer = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = audioCtx.createBufferSource();
  src.buffer = buffer;
  const filter = audioCtx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = lowpass || 1200;
  const gain = audioCtx.createGain();
  gain.gain.setValueAtTime(vol || 0.25, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
  src.connect(filter);
  filter.connect(gain);
  gain.connect(masterGain);
  src.start(now);
}

export function playChop() { noiseBurst(0.09, 0.4, 900); tone(140, 0.08, 'triangle', 0.25, 70); }
export function playPickup() { tone(660, 0.09, 'sine', 0.2, 990); }
export function playEat() { tone(300, 0.07, 'square', 0.12, 180); tone(420, 0.07, 'square', 0.1, 240); }
export function playDrink() { tone(500, 0.12, 'sine', 0.15, 900); }
export function playBuild() { noiseBurst(0.16, 0.4, 500); tone(90, 0.18, 'triangle', 0.3, 55); }
export function playHurt() { tone(220, 0.22, 'sawtooth', 0.22, 90); }
export function playGrowl() { tone(75, 0.7, 'sawtooth', 0.2, 55); tone(110, 0.5, 'sawtooth', 0.1, 70); }
export function playCook() { tone(520, 0.1, 'sine', 0.18, 780); tone(780, 0.14, 'sine', 0.15, 1040); }
export function playWolfDie() { tone(320, 0.4, 'sawtooth', 0.18, 60); }
export function playWin() { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.35, 'triangle', 0.22), i * 160)); }
export function playLose() { [392, 330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 0.4, 'triangle', 0.2), i * 200)); }

export function startFireCrackle() {
  if (!audioCtx || crackleTimer) return;
  crackleTimer = setInterval(() => {
    if (Math.random() < 0.5) noiseBurst(0.05, 0.06, 2400);
  }, 260);
}

export function stopFireCrackle() {
  if (crackleTimer) { clearInterval(crackleTimer); crackleTimer = null; }
}
