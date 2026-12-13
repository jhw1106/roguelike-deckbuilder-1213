// Emberfall Spire — tiny WebAudio synth: no audio files, everything is
// oscillators and filtered noise, created lazily on first user gesture.
let ctx = null, muted = false;
export function setMuted(m) { muted = m; }
export function isMuted() { return muted; }
function ac() {
  if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; } }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
function tone(freq, dur, type = 'sine', gain = 0.08, slide = 0, delay = 0) {
  if (muted) return;
  const a = ac(); if (!a) return;
  const t = a.currentTime + delay;
  const o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination);
  o.start(t); o.stop(t + dur + 0.02);
}
function noise(dur, gain = 0.05, freq = 900, delay = 0) {
  if (muted) return;
  const a = ac(); if (!a) return;
  const t = a.currentTime + delay;
  const buf = a.createBuffer(1, a.sampleRate * dur, a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
  const src = a.createBufferSource(); src.buffer = buf;
  const f = a.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq;
  const g = a.createGain(); g.gain.value = gain;
  src.connect(f).connect(g).connect(a.destination);
  src.start(t);
}
export const sfx = {
  card: () => { noise(0.08, 0.04, 1800); tone(520, 0.07, 'triangle', 0.03, 160); },
  hit: () => { noise(0.12, 0.09, 500); tone(140, 0.14, 'sawtooth', 0.05, -70); },
  block: () => { tone(300, 0.1, 'square', 0.03); tone(450, 0.12, 'square', 0.025, 0, 0.04); },
  heal: () => { tone(523, 0.18, 'sine', 0.05); tone(659, 0.22, 'sine', 0.05, 0, 0.09); tone(784, 0.3, 'sine', 0.04, 0, 0.18); },
  gold: () => { tone(988, 0.09, 'triangle', 0.05); tone(1319, 0.14, 'triangle', 0.045, 0, 0.06); },
  hurt: () => { tone(220, 0.2, 'sawtooth', 0.06, -110); noise(0.15, 0.05, 350); },
  kill: () => { tone(392, 0.25, 'triangle', 0.06, -200); noise(0.3, 0.06, 700, 0.03); },
  turn: () => tone(440, 0.09, 'triangle', 0.035),
  click: () => tone(660, 0.05, 'triangle', 0.03),
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.35, 'triangle', 0.06, 0, i * 0.13)),
  lose: () => [392, 330, 262, 196].forEach((f, i) => tone(f, 0.4, 'sine', 0.06, 0, i * 0.16)),
  bell: () => { tone(174, 1.1, 'sine', 0.09); tone(261, 0.9, 'sine', 0.05, 0, 0.02); tone(523, 0.5, 'sine', 0.025, 0, 0.02); },
};
