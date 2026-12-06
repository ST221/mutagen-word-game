// Feedback director: turns each game event (a keypress, a mutation, a rejection, a purge,
// a hint, the end of a run) into the right mix of animation (fx.js) and sound (sound.js).

import * as fx from './fx.js';
import { sfx } from './sound.js';
import { OPS } from './mutations.js';

const $ = (id) => document.getElementById(id);
const COLOR = { splice: '#8cff5a', swap: '#38d9ff', snip: '#ffa43a', scramble: '#b98cff', dose: '#ff4fd8', gold: '#ffd84a', red: '#ff5a6a' };
const HEAVY = /[jqxz]/;

/**
 * A letter was typed: its key dips with a ripple, the letter flies into its tile and the tile pops.
 * Green once the word is a legal move; red and wobbling once it is too long to ever be one.
 */
export function typed(letter, judgement, tooLong = false) {
  const tiles = $('entry').querySelectorAll('.tile:not(.slot)');
  const last = tiles[tiles.length - 1];
  if (last) {
    if (tooLong) fx.wobble(last, 4);
    else fx.pop(last, 1.15, 200);
  }
  const key = document.querySelector(`.key[data-k="${letter}"]`);
  const color = judgement.status === 'ok' ? COLOR.splice : tooLong ? COLOR.red : '#ffffff';
  if (key) {
    fx.flash(key, color, 240);
    pressKey(key, color);
    if (last) fx.flyLetter(letter.toUpperCase(), key, last, color);
  }
  sfx.key();
}

export function erased() {
  const key = document.querySelector('.key[data-k="Backspace"]');
  if (key) pressKey(key, COLOR.snip);
  sfx.erase();
}

/** A keycap pushed down with a ripple, whether it was clicked or typed on the keyboard. */
function pressKey(key, color) {
  key.animate([{ transform: 'translateY(3px)', filter: 'brightness(1.35)' }, { transform: 'translateY(0)', filter: 'brightness(1)' }], { duration: 180, easing: 'ease-out' });
  const c = fx.centerOf(key);
  fx.ripple(c.x, c.y, color, 0.9);
}

/** Every click on a button ripples from the pointer and nudges the button. */
export function bindClickFx() {
  document.addEventListener('pointerdown', (e) => {
    const btn = e.target.closest('.btn, .snd, .key[data-k="Enter"]');
    if (!btn) return;
    const p = fx.pointToApp(e.clientX, e.clientY);
    const color = btn.classList.contains('primary') ? COLOR.splice : btn.classList.contains('danger') ? COLOR.red : COLOR.swap;
    fx.ripple(p.x, p.y, color, 1.3);
    sfx.click();
  });
}

/** A move was refused: the entry shakes red, the failing check chips blink, a low buzz. */
export function rejected() {
  fx.shake($('entry'), 8, 360);
  for (const chip of document.querySelectorAll('.chk.fail')) {
    chip.animate([{ opacity: 1, transform: 'scale(1.12)' }, { opacity: 0.4, transform: 'scale(1)' }, { opacity: 1, transform: 'scale(1.08)' }, { opacity: 0.5 }, { opacity: 1, transform: 'scale(1)' }], { duration: 650 });
  }
  sfx.bad();
}

/** Shows a short callout in the preview slot (the preview text fades out under it). */
function callout(title, sub, color) {
  const p = $('preview');
  p.animate([{ opacity: 0 }, { opacity: 0, offset: 0.85 }, { opacity: 1 }], { duration: 1700 });
  fx.banner(title, sub, color, p);
}

/**
 * A mutation landed. `j` is the judgement, `before` the score before it, `entry` the lineage entry.
 * The big moment of the game, so it is loud: the tiles flip and hop in a wave, the changed letter
 * bursts in its mutation colour, sparks run from the dose orb into the word, the screen blooms,
 * the points (and any speed bonus) fly into the score, and a callout names the move.
 */
export function mutated(game, j, before, entry) {
  const tiles = [...$('specimen').querySelectorAll('.tile')];
  const color = COLOR[j.op];
  tiles.forEach((t, i) => {
    fx.flip(t, i * 40);
    t.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(-18px)', offset: 0.4 }, { transform: 'translateY(0)' }],
      { duration: 380, delay: 360 + i * 55, easing: 'ease-out', composite: 'add' });
  });

  const changed = j.op === 'scramble' ? tiles.map((_, i) => i) : j.op === 'snip' ? [] : [j.index];
  const doseAt = j.absorbed ? j.index : entry.word.indexOf(entry.dose);
  const target = tiles[doseAt >= 0 ? doseAt : changed[0] ?? 0] || tiles[0];
  for (const i of changed) fx.burst(tiles[i], color, 300 + i * 30, j.op === 'scramble' ? 4 : 12);
  if (j.absorbed && target) fx.burst(target, COLOR.dose, 520, 10);
  if (target) {
    fx.sparks($('doseNow'), target, COLOR.dose, 14);
    const fast = j.speed ? `<small>+${j.speed} FAST</small>` : '';
    // The points hover just right of the word, clear of the trail and the dose line above it, then fly to the score.
    const spec = fx.centerOf($('specimen'));
    const from = fx.centerOf(target);
    const room = $('app').offsetWidth - 70;
    const dx = Math.min(spec.x + spec.w / 2 + 62, room) - from.x;
    fx.floater(`+${entry.points - (j.speed || 0)}${fast}`, target, $('score'), undefined, dx, -10);
  }
  fx.glow(color, 0.16);
  fx.countTo($('score'), before, game.score, 300, 400);
  const scoreBox = $('score').parentElement;
  scoreBox.animate([{ boxShadow: '0 0 0 0 transparent' }, { boxShadow: `0 0 0 3px ${COLOR.splice}, 0 0 26px ${COLOR.splice}`, offset: 0.3 }, { boxShadow: '0 0 0 0 transparent' }], { duration: 700, delay: 650 });

  const row = $('lineage').lastElementChild;
  if (row) row.animate([{ transform: 'translateX(-24px)', opacity: 0, boxShadow: `0 0 0 2px ${color}, 0 0 22px ${color}` }, { transform: 'translateX(0)', opacity: 1, offset: 0.5 }, { boxShadow: '0 0 0 0 transparent' }], { duration: 900, easing: 'ease-out' });
  fx.pop($('streak').parentElement, 1.18, 320, 200);
  sfx.ok(game.streak);
  setTimeout(() => sfx.coin(), 700);

  // One callout per move, naming the move; special moves get their own title and colour.
  const speedTxt = j.speed ? ` + ${j.speed} fast` : '';
  const sum = `${OPS[j.op].name} ${editText(j)} · ${j.points.mass} mass × ${j.points.mult} streak${j.points.opMult === 2 ? ' × 2' : ''}${j.absorbed ? ' × 1.5 dose' : ''}${speedTxt} = <b>+${entry.points}</b>`;
  const heavy = HEAVY.test(j.letter || '') || (j.op === 'scramble' && HEAVY.test(entry.word));
  if (j.rescue) { callout('RESCUE MOVE', `${entry.word.toUpperCase()} again under WILD · 0 points · streak kept`, COLOR.swap); }
  else if (heavy) { callout('HEAVY LETTER!', sum, COLOR.gold); sfx.heavy(); }
  else if (game.streak === 5) { callout('STREAK ×3!', sum, COLOR.gold); sfx.fanfare(); }
  else if (j.op === 'scramble') { callout('SCRAMBLE ×2!', sum, COLOR.scramble); sfx.fanfare(); }
  else if (j.absorbed) { callout('DOSE ABSORBED!', sum, COLOR.dose); sfx.absorb(); }
  else if (j.speed >= 8) { callout('LIGHTNING FAST!', sum, COLOR.gold); }
  else { callout('MUTATED!', sum, color); }
  if (j.speed >= 6) sfx.fast();
}

function editText(j) {
  if (j.op === 'splice') return `+${j.letter.toUpperCase()}`;
  if (j.op === 'swap') return `${j.lost.toUpperCase()}→${j.letter.toUpperCase()}`;
  if (j.op === 'snip') return `−${j.lost.toUpperCase()}`;
  return '';
}

/** The last five seconds of a fuse: the ring throbs and a clock ticks. */
/** AUTO: the lab level moved (shift = +1 up, negative down). */
export function levelShift(game, shift) {
  const up = shift > 0;
  const grow = game.lengthFloor() ? ' · words must grow' : '';
  callout(up ? `LAB LEVEL ${game.level}` : `LEVEL DOWN: ${game.level}`, `${game.fuseSeconds} s fuse${grow}`, up ? COLOR.gold : COLOR.swap);
  fx.pop($('modeTag'), 1.3, 400);
}

/** ENDLESS: a vial came back. */
export function vialGained(game) {
  callout('VIAL RESTORED', `${game.turn} doses deep · ${game.vials} vial${game.vials === 1 ? '' : 's'}`, COLOR.splice);
  const vial = $('vials').children[game.vials - 1];
  if (vial) fx.pop(vial, 1.5, 500);
}

export function fuseTick(seconds) {
  fx.pop($('fuseSec'), 1.35, 260);
  sfx.tick(seconds);
}

/** The dose was purged (or its fuse burned out): the orb shatters, a vial drains, the streak cracks. */
export function purged(game, hadStreak, timeout = false) {
  fx.shatter($('doseNow'), COLOR.dose);
  $('doseNow').animate([{ transform: 'scale(0)', opacity: 0 }, { transform: 'scale(0)', opacity: 0, offset: 0.4 }, { transform: 'scale(1.08)', opacity: 1, offset: 0.8 }, { transform: 'scale(1)' }], { duration: 800, easing: 'ease-out' });
  const vial = $('vials').children[game.vials];
  if (vial) {
    const fill = vial.querySelector('.fill');
    fill.animate([{ height: '78%', background: '#8cff5a' }, { height: '78%', background: '#ff5a6a', offset: 0.25 }, { height: '0%', background: '#ff5a6a' }], { duration: 900, easing: 'ease-in', fill: 'backwards' });
  }
  const streakBox = $('streak').parentElement;
  if (hadStreak) {
    streakBox.classList.remove('cracked');
    void streakBox.offsetWidth;
    streakBox.classList.add('cracked');
    setTimeout(() => streakBox.classList.remove('cracked'), 1400);
  }
  callout(timeout ? 'FUSE BURNED OUT' : 'DOSE PURGED', hadStreak ? 'Streak broken · −1 vial' : '−1 vial', COLOR.red);
  if (timeout) fx.shake($('fuse'), 6, 400);
  sfx.purge();
}

/** A hint was bought: the hinted slots glow in. */
export function hinted() {
  const ghosts = $('entry').querySelectorAll('.tile.ghost');
  ghosts.forEach((g, i) => fx.pop(g, 1.2, 300, i * 50));
  fx.flash($('note'), COLOR.swap, 500);
  sfx.hint();
}

/** End screen: the rank stamps in; good ranks get confetti. */
export function ended(rankIndex, survived) {
  const stamp = document.querySelector('.stamp');
  if (stamp) {
    stamp.animate([
      { transform: 'scale(3) rotate(-18deg)', opacity: 0 },
      { transform: 'scale(0.92) rotate(-5deg)', opacity: 1, offset: 0.55 },
      { transform: 'scale(1.04) rotate(-4deg)', offset: 0.75 },
      { transform: 'scale(1) rotate(-4deg)', opacity: 1 },
    ], { duration: 520, delay: 350, easing: 'cubic-bezier(.5,0,.6,1)', fill: 'backwards' });
  }
  const final = document.querySelector('.final');
  if (final) fx.pop(final, 1.12, 500, 100);
  const good = survived && rankIndex >= 3;
  if (good) {
    // Confetti falls behind the card so the report stays readable; gold sparks burst from the stamp.
    const rain = document.createElement('div');
    rain.className = 'confetti-layer';
    document.getElementById('overlay').prepend(rain);
    fx.confetti(60, rain);
    if (stamp) fx.burst(stamp, COLOR.gold, 620, 10);
  }
  sfx.end(good);
}
