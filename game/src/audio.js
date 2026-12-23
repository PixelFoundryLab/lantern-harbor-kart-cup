// Tiny WebAudio synth: engine hum, drift screech, item chime, gull cry.
let ctx = null, engineOsc = null, engineGain = null;

export function initAudio() {
  if (ctx) return;
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    engineOsc = ctx.createOscillator();
    engineGain = ctx.createGain();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 70;
    engineGain.gain.value = 0;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 520;
    engineOsc.connect(filter).connect(engineGain).connect(ctx.destination);
    engineOsc.start();
  } catch { ctx = null; }
}

export function engineSound(speedRatio, drifting) {
  if (!ctx) return;
  engineOsc.frequency.setTargetAtTime(65 + speedRatio * 165 + (drifting ? 26 : 0), ctx.currentTime, 0.05);
  engineGain.gain.setTargetAtTime(0.028 + speedRatio * 0.03, ctx.currentTime, 0.08);
}

function blip(freq, dur, type = 'sine', gain = 0.12, slide = 0) {
  if (!ctx) return;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.value = freq;
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), ctx.currentTime + dur);
  g.gain.setValueAtTime(gain, ctx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
  o.connect(g).connect(ctx.destination);
  o.start(); o.stop(ctx.currentTime + dur);
}

export const sfx = {
  countdown: () => blip(440, 0.16, 'square', 0.08),
  go: () => blip(880, 0.4, 'square', 0.12),
  item: () => { blip(920, 0.1, 'sine', 0.12); setTimeout(() => blip(1380, 0.14, 'sine', 0.12), 80); },
  boost: () => blip(300, 0.45, 'sawtooth', 0.1, 700),
  gull: () => blip(1500, 0.3, 'sine', 0.1, -800),
  hit: () => blip(180, 0.3, 'triangle', 0.16, -110),
  lap: () => { blip(660, 0.12, 'sine', 0.12); setTimeout(() => blip(990, 0.2, 'sine', 0.12), 110); },
  finish: () => [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => blip(f, 0.32, 'triangle', 0.14), i * 140)),
};
