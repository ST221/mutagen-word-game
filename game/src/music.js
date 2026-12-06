// Background music: a four-bar chiptune loop in A minor, synthesized live with Web Audio (no files).
// It builds with the player: bass, drums and the hook always run, the hook doubles up once a streak
// starts (it plays softly before), a sparkling arpeggio and double-time hats join at a high streak, and the tempo
// pushes forward while a fuse is about to burn out.

const BPM = 126;
const URGENT_BPM = 148;
const STEPS = 64; // four bars of sixteenth notes

const midi = (n) => 440 * 2 ** ((n - 69) / 12);

// Am - F - C - G, one chord per bar.
const ROOTS = [45, 41, 48, 43];
const CHORDS = [[57, 60, 64, 69], [53, 57, 60, 65], [55, 60, 64, 67], [55, 59, 62, 67]];
// Bass: a bouncing tresillo with octave jumps.
const BASS = [[0, 0], [3, 12], [6, 0], [8, 0], [10, 12], [11, 0], [14, 7]];
// The hook: [step, note, length in steps].
const LEAD = [
  [0, 76, 2], [2, 76, 1], [3, 79, 1], [4, 76, 2], [6, 74, 2], [8, 72, 2], [10, 74, 1], [11, 72, 1], [12, 69, 4],
  [16, 72, 2], [18, 72, 1], [19, 74, 1], [20, 72, 2], [22, 69, 2], [24, 65, 2], [26, 67, 1], [27, 69, 1], [28, 72, 4],
  [32, 76, 2], [34, 76, 1], [35, 79, 1], [36, 81, 2], [38, 79, 2], [40, 76, 2], [42, 79, 1], [43, 76, 1], [44, 72, 4],
  [48, 74, 2], [50, 74, 1], [51, 76, 1], [52, 74, 2], [54, 71, 2], [56, 67, 2], [58, 71, 1], [59, 74, 1], [60, 76, 4],
];

let ctx = null;
let master = null;
let noiseBuf = null;
let timer = 0;
let step = 0;
let nextTime = 0;
let enabled = true;
let level = 0; // 0 calm, 1 streak, 2 hot streak
let urgent = false;
let ducked = false;
const VOLUME = 0.11;
const DUCKED = 0.0001; // silent during the last seconds of a fuse: only the countdown ticks play

function startAudioGraph() {
  if (ctx) return ctx;
  const C = window.AudioContext || window.webkitAudioContext;
  if (!C) return null;
  ctx = new C();
  master = ctx.createGain();
  master.gain.value = VOLUME;
  const tone = ctx.createBiquadFilter();
  tone.type = 'lowpass';
  tone.frequency.value = 9000;
  master.connect(tone).connect(ctx.destination);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return ctx;
}

function env(g, t, peak, dur) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
}

function osc(type, freq, t, dur, peak, { cutoff = 0 } = {}) {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  env(g, t, peak, dur);
  let out = o;
  if (cutoff) {
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(cutoff, t);
    f.frequency.exponentialRampToValueAtTime(cutoff * 0.35, t + dur);
    out = o.connect(f);
  }
  out.connect(g).connect(master);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function kick(t) {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.frequency.setValueAtTime(150, t);
  o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
  env(g, t, 1.0, 0.16);
  o.connect(g).connect(master);
  o.start(t);
  o.stop(t + 0.2);
}

function noise(t, dur, peak, type, freq) {
  const s = ctx.createBufferSource();
  const f = ctx.createBiquadFilter();
  const g = ctx.createGain();
  s.buffer = noiseBuf;
  f.type = type;
  f.frequency.value = freq;
  env(g, t, peak, dur);
  s.connect(f).connect(g).connect(master);
  s.start(t);
  s.stop(t + dur + 0.02);
}

/** Everything that sounds on one sixteenth-note step. */
function playStep(s, t, sixteenth) {
  const bar = Math.floor(s / 16);
  const b = s % 16;
  // drums
  if (b % 4 === 0) kick(t);
  if (b === 4 || b === 12) noise(t, 0.13, 0.55, 'bandpass', 1700);
  if (b % 4 === 2) noise(t, 0.05, 0.28, 'highpass', 7000);
  if (level >= 2 && !ducked && b % 2 === 1) noise(t, 0.03, 0.16, 'highpass', 9000);
  // bass
  for (const [at, up] of BASS) if (at === b) osc('sawtooth', midi(ROOTS[bar] + up), t, sixteenth * 1.6, 0.42, { cutoff: 900 });
  // lead hook: soft while calm, full and doubled once a streak is going
  for (const [at, n, len] of LEAD) {
    if (at !== s) continue;
    osc('square', midi(n), t, sixteenth * len * 0.9, level >= 1 ? 0.16 : 0.07);
    if (level >= 1) osc('square', midi(n) * 1.006, t, sixteenth * len * 0.9, 0.05); // slight detune for width
  }
  // arpeggio sparkle
  if (level >= 2) {
    const chord = CHORDS[bar];
    osc('triangle', midi(chord[b % 4] + 12), t, sixteenth * 0.8, 0.12);
  }
}

function schedule() {
  const sixteenth = 60 / (urgent ? URGENT_BPM : BPM) / 4;
  while (nextTime < ctx.currentTime + 0.12) {
    playStep(step, nextTime, sixteenth);
    nextTime += sixteenth;
    step = (step + 1) % STEPS;
  }
}

export const music = {
  get enabled() { return enabled; },
  get playing() { return !!timer; },

  /** Start the loop from the top (call from a user gesture so the browser allows audio). */
  start() {
    if (!enabled || timer || !startAudioGraph()) return;
    if (ctx.state === 'suspended') ctx.resume();
    step = 0;
    nextTime = ctx.currentTime + 0.05;
    master.gain.cancelScheduledValues(ctx.currentTime);
    master.gain.setValueAtTime(ducked ? DUCKED : VOLUME, ctx.currentTime);
    timer = setInterval(schedule, 25);
  },

  /** Fade out and stop. */
  stop() {
    if (!timer) return;
    clearInterval(timer);
    timer = 0;
    master.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.15);
  },

  setEnabled(on) {
    enabled = on;
    if (!on) this.stop();
  },

  /** 0 = calm, 1 = streak going, 2 = hot streak. */
  setLevel(n) { level = n; },
  setUrgent(on) { urgent = on; },

  /** Fade the music out under the countdown ticks (and back in when a fresh fuse starts). */
  setDuck(on) {
    if (on === ducked) return;
    ducked = on;
    if (!ctx || !timer) return;
    master.gain.cancelScheduledValues(ctx.currentTime);
    master.gain.setTargetAtTime(on ? DUCKED : VOLUME, ctx.currentTime, 0.12);
  },
};
