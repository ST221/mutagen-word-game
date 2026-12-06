// Visual juice: sparks, bursts, floating points, banners, screen glow and shake, shatter,
// confetti and small pops. Everything runs on the Web Animations API inside one overlay
// layer, so a screenshot scene can freeze every effect at an exact moment (freezeAt).

let layer = null;
let rnd = Math.random;
let frozen = false; // set by freezeAt: time-based effects stop advancing

const app = () => document.getElementById('app');

function fxLayer() {
  if (!layer || !layer.isConnected) {
    layer = document.createElement('div');
    layer.id = 'fx';
    app().appendChild(layer);
  }
  return layer;
}

/** Use a seeded generator so a ?shot= scene draws the same sparks every time. */
export function setDeterministic(seed) {
  let a = seed >>> 0;
  rnd = () => {
    a = (Math.imul(a, 1664525) + 1013904223) >>> 0;
    return a / 4294967296;
  };
}

/** Centre of an element in #app coordinates. */
export function centerOf(el) {
  const r = el.getBoundingClientRect();
  const a = app().getBoundingClientRect();
  const k = a.width / app().offsetWidth || 1; // #app may be scaled down to fit the window
  return { x: (r.left - a.left + r.width / 2) / k, y: (r.top - a.top + r.height / 2) / k, w: r.width / k, h: r.height / k };
}

function make(cls, html = '', parent = fxLayer()) {
  const d = document.createElement('div');
  d.className = 'fx ' + cls;
  d.innerHTML = html;
  parent.appendChild(d);
  return d;
}

function run(el, frames, opts) {
  const anim = el.animate(frames, { fill: 'both', ...opts });
  anim.onfinish = () => el.remove();
  return anim;
}

/** Convert a pointer position (client pixels) to #app coordinates. */
export function pointToApp(clientX, clientY) {
  const a = app().getBoundingClientRect();
  const k = a.width / app().offsetWidth || 1;
  return { x: (clientX - a.left) / k, y: (clientY - a.top) / k };
}

/** A click ripple: a ring and a few flecks spreading from a point. */
export function ripple(x, y, color = '#ffffff', size = 1) {
  const r = make('ripple');
  r.style.setProperty('--c', color);
  run(r, [
    { transform: `translate(${x}px, ${y}px) scale(0.2)`, opacity: 0.9 },
    { transform: `translate(${x}px, ${y}px) scale(${1.4 * size})`, opacity: 0 },
  ], { duration: 420, easing: 'cubic-bezier(.2,.7,.3,1)' });
  for (let i = 0; i < 6; i++) {
    const p = make('spark small');
    p.style.setProperty('--c', color);
    const ang = (i / 6) * Math.PI * 2 + rnd() * 0.5;
    const d = (22 + rnd() * 16) * size;
    run(p, [
      { transform: `translate(${x}px, ${y}px) scale(0.8)`, opacity: 1 },
      { transform: `translate(${x + Math.cos(ang) * d}px, ${y + Math.sin(ang) * d}px) scale(0.1)`, opacity: 0 },
    ], { duration: 360, easing: 'ease-out' });
  }
}

/** A letter flying from a key into the tile it just became. */
export function flyLetter(ch, fromEl, toEl, color = '#eef7ee') {
  const a = centerOf(fromEl);
  const b = centerOf(toEl);
  const f = make('flyer', ch);
  f.style.setProperty('--c', color);
  return run(f, [
    { transform: `translate(${a.x}px, ${a.y}px) translate(-50%, -50%) scale(0.8)`, opacity: 1 },
    { transform: `translate(${(a.x + b.x) / 2}px, ${Math.min(a.y, b.y) - 40}px) translate(-50%, -50%) scale(1.3)`, opacity: 1, offset: 0.5 },
    { transform: `translate(${b.x}px, ${b.y}px) translate(-50%, -50%) scale(1)`, opacity: 0 },
  ], { duration: 240, easing: 'ease-in' });
}

/** Sparks arcing from one element into another. */
export function sparks(fromEl, toEl, color, n = 16) {
  const a = centerOf(fromEl);
  const b = centerOf(toEl);
  for (let i = 0; i < n; i++) {
    const p = make('spark');
    p.style.setProperty('--c', color);
    const sx = a.x + (rnd() - 0.5) * 40;
    const sy = a.y + (rnd() - 0.5) * 40;
    const mx = (a.x + b.x) / 2 + (rnd() - 0.5) * 160;
    const my = Math.min(a.y, b.y) - 4 - rnd() * 36;
    const ex = b.x + (rnd() - 0.5) * 24;
    const ey = b.y + (rnd() - 0.5) * 24;
    const size = 0.7 + rnd() * 0.8;
    run(p, [
      { transform: `translate(${sx}px, ${sy}px) scale(${size * 0.5})`, opacity: 0 },
      { transform: `translate(${(sx + mx) / 2}px, ${(sy + my) / 2 - 10}px) scale(${size})`, opacity: 1, offset: 0.25 },
      { transform: `translate(${mx}px, ${my}px) scale(${size})`, opacity: 1, offset: 0.5 },
      { transform: `translate(${(mx + ex) / 2}px, ${(my + ey) / 2 - 6}px) scale(${size * 0.9})`, opacity: 1, offset: 0.75 },
      { transform: `translate(${ex}px, ${ey}px) scale(0.3)`, opacity: 0.2 },
    ], { duration: 560 + rnd() * 200, delay: i * 24, easing: 'cubic-bezier(.35,.05,.3,1)' });
  }
}

/** A ring and radiating sparks bursting out of an element. */
export function burst(el, color, delay = 0, n = 12) {
  const c = centerOf(el);
  const ring = make('ring');
  ring.style.setProperty('--c', color);
  run(ring, [
    { transform: `translate(${c.x}px, ${c.y}px) scale(0.3)`, opacity: 0 },
    { transform: `translate(${c.x}px, ${c.y}px) scale(0.9)`, opacity: 1, offset: 0.25 },
    { transform: `translate(${c.x}px, ${c.y}px) scale(2.3)`, opacity: 0 },
  ], { duration: 700, delay, easing: 'cubic-bezier(.2,.7,.3,1)' });
  for (let i = 0; i < n; i++) {
    const p = make('spark small');
    p.style.setProperty('--c', color);
    const ang = (i / n) * Math.PI * 2 + rnd() * 0.4;
    const dist = 55 + rnd() * 45;
    run(p, [
      { transform: `translate(${c.x}px, ${c.y}px) scale(1)`, opacity: 1 },
      { transform: `translate(${c.x + Math.cos(ang) * dist}px, ${c.y + Math.sin(ang) * dist}px) scale(0.2)`, opacity: 0 },
    ], { duration: 600, delay: delay + 40, easing: 'cubic-bezier(.1,.8,.3,1)' });
  }
}

/** "+27" rising from a tile, then flying into the score box. */
export function floater(text, fromEl, toEl, color = '#ffd84a', dx = 46, rise = 52) {
  const a = centerOf(fromEl);
  const b = centerOf(toEl);
  const f = make('floater', text);
  f.style.setProperty('--c', color);
  return run(f, [
    { transform: `translate(${a.x}px, ${a.y - 10}px) translate(-50%, -50%) scale(0.5)`, opacity: 0, easing: 'cubic-bezier(.2,.8,.3,1.2)' },
    { transform: `translate(${a.x + dx}px, ${a.y - rise}px) translate(-50%, -50%) scale(1.25)`, opacity: 1, offset: 0.2 },
    { transform: `translate(${a.x + dx + 6}px, ${a.y - rise - 10}px) translate(-50%, -50%) scale(1.1)`, opacity: 1, offset: 0.62, easing: 'cubic-bezier(.5,0,.8,.6)' },
    { transform: `translate(${b.x}px, ${b.y}px) translate(-50%, -50%) scale(0.5)`, opacity: 0.2 },
  ], { duration: 1300, easing: 'linear' });
}

/** Big callout banner centred on an anchor element. */
export function banner(title, sub, color, anchorEl, delay = 0) {
  const c = centerOf(anchorEl);
  const b = make('banner', `<div class="bt">${title}</div>${sub ? `<div class="bs">${sub}</div>` : ''}`);
  b.style.setProperty('--c', color);
  b.style.left = c.x + 'px';
  b.style.top = c.y + 'px';
  run(b, [
    { transform: 'translate(-50%, -50%) scale(0.6)', opacity: 0 },
    { transform: 'translate(-50%, -50%) scale(1.06)', opacity: 1, offset: 0.1 },
    { transform: 'translate(-50%, -50%) scale(1)', opacity: 1, offset: 0.17 },
    { transform: 'translate(-50%, -50%) scale(1)', opacity: 1, offset: 0.82 },
    { transform: 'translate(-50%, -50%) scale(0.96)', opacity: 0 },
  ], { duration: 1800, delay, easing: 'ease-out' });
}

/** Full-screen colour bloom. */
export function glow(color, strength = 0.35) {
  const g = make('glow');
  g.style.setProperty('--c', color);
  run(g, [{ opacity: 0 }, { opacity: strength, offset: 0.2 }, { opacity: 0 }], { duration: 750, easing: 'ease-out' });
}

/** Short shake of an element (the whole app by default). */
export function shake(el = app(), px = 7, duration = 360) {
  const f = [0, -1, 0.8, -0.6, 0.4, -0.2, 0].map((k, i) => ({ transform: `translate(${k * px}px, ${(i % 2 ? 1 : -1) * k * px * 0.4}px)` }));
  return el.animate(f, { duration, easing: 'ease-out' });
}

/** Squash-and-pop for a freshly placed tile or button. */
export function pop(el, amount = 1.25, duration = 260, delay = 0) {
  return el.animate([
    { transform: 'scale(0.6, 0.6)' },
    { transform: `scale(${amount}, ${2 - amount})`, offset: 0.45 },
    { transform: `scale(${2 - amount * 0.9}, ${amount * 0.95})`, offset: 0.75 },
    { transform: 'scale(1, 1)' },
  ], { duration, delay, easing: 'ease-out' });
}

/** A tile flipping over to reveal its new face. */
export function flip(el, delay = 0) {
  return el.animate([
    { transform: 'perspective(400px) rotateX(-95deg)', filter: 'brightness(1.6)' },
    { transform: 'perspective(400px) rotateX(15deg)', offset: 0.7 },
    { transform: 'perspective(400px) rotateX(0deg)', filter: 'brightness(1)' },
  ], { duration: 380, delay, easing: 'ease-out', fill: 'backwards' });
}

/** Brief colour flash (a key, a stat box). */
export function flash(el, color, duration = 320) {
  return el.animate([
    { boxShadow: `0 0 0 3px ${color}, 0 0 22px ${color}`, filter: 'brightness(1.6)' },
    { boxShadow: '0 0 0 0 transparent', filter: 'brightness(1)' },
  ], { duration, easing: 'ease-out' });
}

/** Gentle side-to-side wobble. */
export function wobble(el, px = 5) {
  return el.animate([0, -1, 1, -0.6, 0.3, 0].map((k) => ({ transform: `translateX(${k * px}px)` })), { duration: 300 });
}

/** The dose orb breaking into shards. */
export function shatter(el, color) {
  const c = centerOf(el);
  for (let i = 0; i < 14; i++) {
    const s = make('shard');
    s.style.setProperty('--c', color);
    const ang = (i / 14) * Math.PI * 2 + rnd() * 0.3;
    const dist = 70 + rnd() * 70;
    const rot = (rnd() - 0.5) * 540;
    run(s, [
      { transform: `translate(${c.x}px, ${c.y}px) rotate(0deg) scale(1)`, opacity: 1 },
      { transform: `translate(${c.x + Math.cos(ang) * dist}px, ${c.y + Math.sin(ang) * dist + 40}px) rotate(${rot}deg) scale(0.4)`, opacity: 0 },
    ], { duration: 700 + rnd() * 200, easing: 'cubic-bezier(.15,.7,.4,1)' });
  }
}

/** Confetti raining down; pass a layer to rain behind something (e.g. behind the results card). */
export function confetti(n = 70, layerEl = fxLayer(), colors = ['#8cff5a', '#ff4fd8', '#38d9ff', '#ffd84a', '#b98cff', '#ffa43a']) {
  const W = app().clientWidth;
  for (let i = 0; i < n; i++) {
    const c = make('confetto', '', layerEl);
    c.style.background = colors[i % colors.length];
    const x = rnd() * W;
    const drift = (rnd() - 0.5) * 160;
    const rot = 360 + rnd() * 720;
    run(c, [
      { transform: `translate(${x}px, -30px) rotate(0deg)`, opacity: 1 },
      { transform: `translate(${x + drift * 0.5}px, 320px) rotate(${rot * 0.5}deg)`, opacity: 1, offset: 0.45 },
      { transform: `translate(${x + drift}px, 830px) rotate(${rot}deg)`, opacity: 0.9 },
    ], { duration: 2200 + rnd() * 1400, delay: rnd() * 500, easing: 'cubic-bezier(.25,.4,.5,1)' });
  }
}

/** Animate a number counting up inside an element. */
export function countTo(el, from, to, delay = 0, duration = 500) {
  if (from === to) { el.textContent = to; return; }
  el.textContent = from;
  const id = (el._count = (el._count || 0) + 1);
  const start = performance.now() + delay;
  const step = (now) => {
    if (frozen || el._count !== id) return;
    const t = Math.min(1, Math.max(0, (now - start) / duration));
    el.textContent = Math.round(from + (to - from) * (1 - (1 - t) ** 3));
    if (t < 1) requestAnimationFrame(step);
    else pop(el.parentElement, 1.15, 260);
  };
  requestAnimationFrame(step);
}

/** Freeze every running animation (CSS and WAAPI) at `ms` after it started: for screenshots. */
export function freezeAt(ms) {
  frozen = true;
  for (const a of document.getAnimations()) {
    a.pause();
    a.currentTime = ms;
  }
}
