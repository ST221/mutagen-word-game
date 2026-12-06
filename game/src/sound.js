// Tiny synthesized sound effects (Web Audio, no files). Success blips pitch up with the streak.

let ctx = null;
let enabled = true;

function audioContext() {
  if (!enabled) return null;
  if (!ctx) {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    ctx = new C();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, { type = 'sine', gain = 0.07, slide = 0, delay = 0 } = {}) {
  const a = audioContext();
  if (!a) return;
  const t0 = a.currentTime + delay;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(a.destination);
  o.start(t0);
  o.stop(t0 + dur + 0.02);
}

function noise(dur, { gain = 0.08, delay = 0, freq = 1200 } = {}) {
  const a = audioContext();
  if (!a) return;
  const t0 = a.currentTime + delay;
  const buf = a.createBuffer(1, Math.floor(a.sampleRate * dur), a.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const src = a.createBufferSource();
  const filt = a.createBiquadFilter();
  const g = a.createGain();
  src.buffer = buf;
  filt.type = 'bandpass';
  filt.frequency.value = freq;
  g.gain.value = gain;
  src.connect(filt).connect(g).connect(a.destination);
  src.start(t0);
}

const semis = (n) => 2 ** (n / 12);

export const sfx = {
  setEnabled(on) { enabled = on; },
  get enabled() { return enabled; },
  key() { tone(620 + Math.random() * 80, 0.05, { type: 'triangle', gain: 0.035 }); },
  click() { tone(520, 0.04, { type: 'square', gain: 0.03 }); tone(780, 0.05, { type: 'triangle', gain: 0.03, delay: 0.03 }); },
  erase() { tone(380, 0.05, { type: 'triangle', gain: 0.03, slide: -80 }); },
  /** A correct mutation: a bright arpeggio over a soft thump, plus a sparkle; it climbs with the streak. */
  ok(streak) {
    const base = 392 * semis(Math.min(streak, 8) * 2);
    tone(150, 0.18, { type: 'sine', gain: 0.16, slide: -90 });
    [0, 4, 7, 12].forEach((s, i) => {
      tone(base * semis(s), 0.2, { type: 'triangle', gain: 0.08, delay: i * 0.055 });
      tone(base * semis(s) * 2, 0.14, { type: 'sine', gain: 0.025, delay: i * 0.055 });
    });
    [19, 24, 28].forEach((s, i) => tone(base * semis(s), 0.18, { type: 'sine', gain: 0.03, delay: 0.24 + i * 0.05 }));
  },
  absorb() { tone(660, 0.3, { type: 'sine', gain: 0.06, slide: 990, delay: 0.2 }); noise(0.25, { gain: 0.05, freq: 5000, delay: 0.2 }); },
  fanfare() { [0, 4, 7, 12, 16].forEach((s, i) => tone(523 * semis(s), 0.24, { type: 'square', gain: 0.03, delay: 0.12 + i * 0.07 })); },
  fast() { noise(0.18, { gain: 0.06, freq: 3500 }); tone(1200, 0.16, { type: 'triangle', gain: 0.04, slide: 900, delay: 0.05 }); },
  coin() { tone(988, 0.07, { type: 'square', gain: 0.025 }); tone(1319, 0.12, { type: 'square', gain: 0.025, delay: 0.06 }); },
  // a soft wooden tock (sine, falling pitch) rather than a square beep, so it does not grind against the music
  tick(seconds) { tone(seconds <= 3 ? 880 : 660, 0.09, { type: 'sine', gain: 0.09, slide: -180 }); },
  heavy() { tone(140, 0.35, { type: 'sawtooth', gain: 0.05, slide: 280 }); },
  bad() { tone(150, 0.14, { type: 'sawtooth', gain: 0.05 }); tone(110, 0.18, { type: 'sawtooth', gain: 0.05, delay: 0.09 }); },
  purge() { noise(0.35, { gain: 0.12, freq: 2400 }); tone(500, 0.5, { type: 'sawtooth', gain: 0.04, slide: -420 }); },
  hint() { tone(988, 0.12, { gain: 0.04 }); tone(1318, 0.16, { gain: 0.04, delay: 0.08 }); },
  end(good) {
    if (good) [0, 4, 7, 12, 16].forEach((s, i) => tone(392 * semis(s), 0.3, { type: 'triangle', gain: 0.06, delay: 0.25 + i * 0.1 }));
    else [7, 4, 0, -5].forEach((s, i) => tone(392 * semis(s), 0.3, { type: 'triangle', gain: 0.05, delay: 0.25 + i * 0.14 }));
    noise(0.12, { gain: 0.1, freq: 300, delay: 0.2 });
  },
};
