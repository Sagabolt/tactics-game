// Pasukan Rimba — synthesized sound: WebAudio only, no audio files.
// Jungle birdsong ambience, bow twangs, spear thuds, heal chimes and
// victory/defeat stingers, all from oscillators and filtered noise.

let ctx = null;
let muted = false;
let ambienceTimer = null;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
  } catch { ctx = null; return; }
  startAmbience();
}

export function toggleMute() {
  muted = !muted;
  return muted;
}
export const isMuted = () => muted;

function tone(freq, dur, { type = 'sine', gain = 0.12, slide = 0, delay = 0 } = {}) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(ctx.destination);
  osc.start(t); osc.stop(t + dur + 0.02);
}

function noise(dur, { gain = 0.1, freq = 1200, delay = 0 } = {}) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource(); src.buffer = buf;
  const filter = ctx.createBiquadFilter(); filter.type = 'bandpass'; filter.frequency.value = freq;
  const g = ctx.createGain(); g.gain.value = gain;
  src.connect(filter).connect(g).connect(ctx.destination);
  src.start(t);
}

function startAmbience() {
  // Occasional distant bird chirps and soft leaf rustle.
  const chirp = () => {
    if (!muted && Math.random() < 0.8) {
      const base = 2200 + Math.random() * 1600;
      tone(base, 0.09, { gain: 0.018, slide: 500 });
      tone(base * 1.12, 0.07, { gain: 0.014, slide: -300, delay: 0.13 });
    }
    ambienceTimer = setTimeout(chirp, 2600 + Math.random() * 5200);
  };
  chirp();
}

export const sfx = {
  select: () => tone(660, 0.06, { type: 'triangle', gain: 0.06 }),
  move: () => noise(0.08, { gain: 0.05, freq: 500 }),
  bow: () => { noise(0.16, { gain: 0.09, freq: 2600 }); tone(180, 0.1, { type: 'triangle', gain: 0.07, slide: -80 }); },
  melee: () => { noise(0.1, { gain: 0.14, freq: 700 }); tone(120, 0.14, { gain: 0.12, slide: -50 }); },
  hit: () => tone(220, 0.12, { type: 'square', gain: 0.05, slide: -90 }),
  miss: () => noise(0.14, { gain: 0.06, freq: 3400 }),
  crit: () => { tone(880, 0.16, { type: 'square', gain: 0.06, slide: 440 }); noise(0.12, { gain: 0.12, freq: 900 }); },
  heal: () => [523, 659, 784].forEach((f, i) => tone(f, 0.22, { type: 'triangle', gain: 0.07, delay: i * 0.09 })),
  poison: () => tone(340, 0.2, { type: 'sawtooth', gain: 0.03, slide: -160 }),
  trap: () => { tone(1400, 0.05, { type: 'square', gain: 0.06 }); noise(0.1, { gain: 0.12, freq: 1800, delay: 0.04 }); },
  death: () => tone(300, 0.4, { type: 'triangle', gain: 0.1, slide: -210 }),
  level: () => [659, 784, 1046].forEach((f, i) => tone(f, 0.18, { type: 'triangle', gain: 0.08, delay: i * 0.08 })),
  turn: () => tone(440, 0.08, { type: 'triangle', gain: 0.05 }),
  victory: () => [523, 659, 784, 1046, 784, 1046].forEach((f, i) => tone(f, 0.3, { type: 'triangle', gain: 0.1, delay: i * 0.14 })),
  defeat: () => [392, 330, 262, 196].forEach((f, i) => tone(f, 0.42, { type: 'triangle', gain: 0.1, delay: i * 0.22 })),
  click: () => tone(520, 0.05, { type: 'triangle', gain: 0.05 }),
};
