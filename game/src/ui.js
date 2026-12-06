// Drawing: turns the Game state into DOM (header stats, lineage, dose queue, specimen,
// entry tiles, live preview, keypad) plus the how-to and results overlays.

import { OPS } from './mutations.js';
import { WILD } from './game.js';
import { DIFFICULTIES, DIFF_ORDER, autoBlurb, DEPTH_RANKS } from './difficulty.js';
import { DOSES_PER_RUN } from './doses.js';
import { HINT_COST, RANKS } from './scoring.js';

const $ = (id) => document.getElementById(id);
const U = (s) => s.toUpperCase();
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const doseLabel = (d) => (!d ? '–' : d === WILD ? '★' : U(d));

const KEY_ROWS = ['qwertyuiop', 'asdfghjkl', '>zxcvbnm<'];

export function buildKeyboard(onKey) {
  const kb = $('keyboard');
  kb.innerHTML = '';
  for (const row of KEY_ROWS) {
    const r = document.createElement('div');
    r.className = 'krow';
    for (const ch of row) {
      const b = document.createElement('button');
      b.className = 'key';
      if (ch === '>') { b.textContent = 'ENTER'; b.classList.add('wide'); b.dataset.k = 'Enter'; }
      else if (ch === '<') { b.textContent = '⌫'; b.classList.add('wide'); b.dataset.k = 'Backspace'; }
      else { b.textContent = U(ch); b.dataset.k = ch; }
      b.addEventListener('click', () => onKey(b.dataset.k));
      r.appendChild(b);
    }
    kb.appendChild(r);
  }
}

function tilesHtml(word, { fresh = [], freshOp = '', dose = '', cls = '' } = {}) {
  return [...word].map((c, i) => {
    const k = ['tile', cls];
    if (fresh.includes(i)) k.push('fresh', 'op-' + freshOp);
    if (dose && dose !== WILD && c === dose) k.push('dz');
    return `<div class="${k.join(' ')}">${U(c)}</div>`;
  }).join('');
}

function opTag(entry) {
  switch (entry.kind) {
    case 'seed': return 'SEED';
    case 'purge': return entry.timeout ? `FUSE OUT ${doseLabel(entry.dose)}` : `PURGED ${doseLabel(entry.dose)}`;
    default:
      if (entry.op === 'splice') return `+${U(entry.letter)} SPLICE`;
      if (entry.op === 'swap') return `${U(entry.lost)}→${U(entry.letter)} SWAP`;
      if (entry.op === 'snip') return `−${U(entry.lost)} SNIP`;
      return 'SCRAMBLE ×2';
  }
}

function lineageWord(entry) {
  const w = U(entry.word);
  if (entry.kind !== 'mutation' || entry.op === 'snip') return esc(w);
  if (entry.op === 'scramble') return `<span class="hit">${esc(w)}</span>`;
  return [...w].map((c, i) => (i === entry.index ? `<span class="hit">${c}</span>` : c)).join('');
}

export function renderLineage(game) {
  const list = game.lineage.slice(-13);
  $('lineage').classList.toggle('dense', list.length > 9);
  $('lineage').innerHTML = list.map((e, i) => {
    const cls = e.kind === 'mutation' ? 'c-' + e.op : 'c-' + e.kind;
    const latest = i === list.length - 1 ? ' latest' : '';
    const pts = e.kind === 'mutation' ? `+${e.points}` : e.kind === 'purge' ? '−vial' : '';
    const dot = e.kind === 'seed' ? '<span class="n seed-dot">◉</span>' : `<span class="n dose-dot">${doseLabel(e.dose)}</span>`;
    return `<li class="${cls} ${e.kind}${latest}">${dot}`
      + `<span class="w">${lineageWord(e)}</span>`
      + `<span class="meta"><span class="tag">${opTag(e)}</span>${pts ? `<span class="pts">${pts}</span>` : ''}</span></li>`;
  }).join('');
}

/**
 * The evolution trail above the specimen: the last few words of the lineage, each step an arrow tagged with its
 * mutation (T→J SWAP, −I SNIP...), the current word lit. Older steps fold into "…" when the strip runs out of room.
 */
export function renderTrail(game) {
  const el = $('trail');
  const all = game.lineage;
  const chip = (e, i) => `<span class="tr-w ${e.kind === 'mutation' ? 'c-' + e.op : 'c-seed'}${i === all.length - 1 ? ' now' : ''}">${esc(U(e.word))}</span>`;
  const step = (e) => `<span class="tr-op ${e.kind === 'purge' ? 'c-purge' : 'c-' + e.op}">${e.kind === 'purge' ? `✕ ${doseLabel(e.dose)} ${e.timeout ? 'FUSE OUT' : 'PURGED'}` : opTag(e)}</span>`;
  const build = (n) => {
    const from = Math.max(0, all.length - n);
    const parts = from ? [`<span class="tr-more" title="${from} earlier">…</span>`] : [];
    for (let i = from; i < all.length; i++) parts.push((i > from ? step(all[i]) : '') + chip(all[i], i));
    if (all.length === 1) parts.push('<span class="tr-hint">each mutation adds a word here</span>');
    el.innerHTML = parts.join('');
  };
  let n = 5;
  build(n);
  while (n > 2 && el.scrollWidth > el.clientWidth + 1) build(--n);
}

/** Twelve dots: absorbed, purged, current, the two visible next doses, and the unknown rest. */
export function renderTrack(game) {
  const out = [];
  const steps = game.lineage.slice(1);
  // Endless has no last dose: the twelve dots slide along, keeping the current dose near the right.
  const from = game.diff.endless ? Math.max(0, game.turn - 9) : 0;
  for (let i = from; i < from + DOSES_PER_RUN; i++) {
    const e = steps[i];
    if (e) out.push(`<span class="td ${e.kind === 'purge' ? 'gone' : 'done'}">${doseLabel(e.dose)}</span>`);
    else if (i === game.turn && !game.over) out.push(`<span class="td now">${doseLabel(game.dose)}</span>`);
    else if (i <= game.turn + 2 && !game.over) out.push(`<span class="td soon">${doseLabel(game.queue[i])}</span>`);
    else out.push('<span class="td">?</span>');
  }
  $('track').innerHTML = out.join('');
}

export function renderStats(game) {
  const sc = $('score');
  sc._count = (sc._count || 0) + 1; // stop any running count-up: show the true score now
  sc.textContent = game.score;
  $('streak').textContent = '×' + (1 + 0.5 * (Math.min(Math.max(game.streak + 1, 1), 5) - 1));
  $('doseNo').textContent = game.diff.endless ? `${game.turn + (game.over ? 0 : 1)}/∞` : `${Math.min(game.turn + 1, DOSES_PER_RUN)}/${DOSES_PER_RUN}`;
  $('vials').innerHTML = Array.from({ length: game.maxVials }, (_, i) => `<div class="vial${i < game.vials ? '' : ' empty'}"><div class="fill"></div></div>`).join('');
  $('streak').parentElement.classList.toggle('onfire', game.streak >= 4 && !game.over);
  $('modeTag').textContent = modeLabel(game);
  $('modeTag').className = 'mode-tag m-' + game.diff.id;
  const F = game.fuseSeconds;
  const num = (x) => String(Math.round(x * 10) / 10);
  $('ruleFuse').textContent = `${F} s fuse`;
  $('ruleSpeed').textContent = `+1 per ${num(F / 15)} s left over ${num(F / 3)} s`;
  $('ruleGoal').innerHTML = game.diff.endless ? 'Endless: go as deep as you can. <b>+1 vial</b> every 10 doses.' : `Survive <b>12 doses</b> with a vial left.`;
}

/** The fuse ring around the dose orb: green, then gold, then red for the last 10 seconds. */
export function renderFuse(fuse, over = false) {
  const f = $('fuse');
  const secs = over ? 0 : fuse.seconds;
  f.style.setProperty('--p', over ? 0 : fuse.fraction.toFixed(4));
  f.classList.toggle('warn', !over && secs <= 20 && secs > 8);
  f.classList.toggle('danger', !over && secs <= 8);
  $('fuseSec').textContent = over ? '–' : secs;
}

/** EASY / NORMAL / ... and AUTO · L3. */
export const modeLabel = (game) => (game.diff.auto ? `Auto · L${game.level}` : game.diff.name);

const dchip = (d) => `<span class="dchip">${doseLabel(d)}</span>`;
const editText = (j) => (j.op === 'splice' ? `+${U(j.letter)}` : j.op === 'swap' ? `${U(j.lost)}→${U(j.letter)}` : j.op === 'snip' ? `−${U(j.lost)}` : 'all letters');

export function renderQueue(game) {
  const now = $('doseNow');
  now.textContent = game.over ? '–' : doseLabel(game.dose);
  now.classList.toggle('wild', game.dose === WILD);
  $('doseNext').innerHTML = game.upcoming.map((c) => `<div class="vial-small">${doseLabel(c)}</div>`).join('') || '<span class="lbl">last dose!</span>';
  const n = game.over ? 0 : game.viable().length;
  $('turnRule').innerHTML = game.over ? (game.deadEnd ? `No real word is one change from <b>${U(game.word)}</b>.` : 'All doses delivered.')
    : game.dose === WILD ? `Change <b>${U(game.word)}</b> once. <br>Any real word will do.`
    : `Change <b>${U(game.word)}</b> once. <br>Needs at least one ${dchip(game.dose)}`
      + (game.lengthFloor() ? `<span class="floor-note">Lab level ${game.level}: ${game.lengthFloor()}+ letters</span>` : '')
      + (game.swapFrom ? `<span class="swapped">swapped from ${U(game.swapFrom)}: no way in</span>` : '');
  $('viable').innerHTML = game.over ? '' : `<b>${n}</b> legal move${n === 1 ? '' : 's'} right now`;
  const note = $('note');
  note.classList.toggle('hint', !!game.hintText);
  note.textContent = game.over ? '' : game.hintText || game.note || '';
}

/** Specimen tiles: the last move glows; while typing, the tile about to change is outlined. */
export function renderSpecimen(game, judgement = { status: 'empty' }) {
  const last = game.lineage[game.lineage.length - 1];
  let fresh = [];
  let op = '';
  const j = judgement;
  if (j.status !== 'empty' && j.op && j.op !== 'splice') {
    op = j.op;
    fresh = j.op === 'scramble' ? [...game.word].map((_, i) => i) : [j.index];
    const tiles = [...game.word].map((c, i) => `<div class="tile${fresh.includes(i) ? ' target op-' + op : ''}${game.dose !== WILD && i === game.word.indexOf(game.dose) ? ' dz' : ''}">${U(c)}</div>`);
    $('specimen').innerHTML = tiles.join('');
    return;
  }
  if (j.status === 'empty' && last.kind === 'mutation') {
    op = last.op;
    if (op === 'scramble') fresh = [...last.word].map((_, i) => i);
    else if (op !== 'snip') fresh = [last.index];
  }
  $('specimen').innerHTML = tilesHtml(game.word, { fresh: j.status === 'empty' ? fresh : [], freshOp: op, dose: game.dose });
}

export function renderEntry(game, text, judgement, { pendingPurge = false, speed = 0, nudge = false, waiting = false } = {}) {
  const entry = $('entry');
  const j = judgement;
  const cls = j.status === 'ok' ? 'ok' : j.status !== 'empty' && j.shown ? 'bad' : '';
  entry.className = 'tiles entry ' + cls;
  // Tiles grow as you type; the changed tile(s) carry the mutation's colour.
  const edited = !j.op || j.op === 'snip' ? [] : j.op === 'scramble' ? [...text].map((_, i) => i) : [j.index];
  let html = [...text].map((c, i) => `<div class="tile${edited.includes(i) ? ' edit op-' + j.op : ''}${game.dose !== WILD && i === text.indexOf(game.dose) ? ' dz' : ''}">${U(c)}</div>`).join('');
  if (!text && game.hintShape) html = game.hintShape.map((x) => `<div class="tile ghost${x.c ? '' : ' blank'}${x.mark ? ' mark' : ''}">${x.c}</div>`).join('');
  else if (!text) html = '<div class="tile slot"></div>';
  else if (!game.over) html += '<div class="caret"></div>';
  entry.innerHTML = html;

  const p = $('preview');
  const badge = (op) => `<span class="badge c-${op}">${OPS[op].glyph} ${OPS[op].name} ${editText(j)}</span>`;
  const check = (ok, label) => `<span class="chk ${ok ? 'pass' : 'fail'}">${ok ? '✓' : '✗'} ${label}</span>`;
  if (game.over) {
    p.className = 'preview idle';
    p.innerHTML = '<div class="pline">The run is complete.</div>';
  } else if (pendingPurge) {
    p.className = 'preview bad';
    p.innerHTML = `<div class="pline">Click Purge again to purge ${doseLabel(game.dose)}: −1 vial and your streak. ${U(game.word)} stays as the specimen.</div>`;
  } else if (j.status === 'empty' && nudge) {
    p.className = 'preview bad';
    p.innerHTML = '<div class="pline">Type the new word first (or tap the specimen to copy it), then Mutate.</div>';
  } else if (j.status === 'empty') {
    p.className = 'preview idle';
    p.innerHTML = (waiting ? '<div class="pline wait">Welcome back: the fuse lights on your first key.</div>' : '') + `<div class="pline">Type one edit: <b class="t-splice">+ add</b> · <b class="t-swap">⇄ swap</b> · <b class="t-snip">− snip</b> a letter, or <b class="t-scramble">↻ rearrange</b></div>`;
  } else {
    const c = j.checks;
    const line1 = `${j.op ? badge(j.op) : '<span class="badge c-purge">✗ NOT ONE EDIT</span>'}`
      + check(c.edit, 'one edit') + check(c.real, 'real word') + (j.rescue ? check(true, 'old: rescue') : check(c.fresh, 'new'))
      + (game.dose === WILD ? '' : check(c.dose, `has ${U(game.dose)}`))
      + (c.long === undefined ? '' : check(c.long, `${j.floor}+ letters`));
    let line2;
    if (j.status === 'ok' && j.rescue) {
      line2 = '<span class="sum">Rescue move: an old word under a WILD dose scores <b>0</b> and keeps your streak as it is.</span>';
    } else if (j.status === 'ok') {
      const pt = j.points;
      // The same total the lineage will show: base points plus the fuse's speed bonus right now.
      const fast = speed ? ` + ${speed} fast` : '';
      line2 = `<span class="sum">${pt.mass} mass × ${pt.mult} streak${pt.opMult === 2 ? ' × 2 scramble' : ''}${j.absorbed ? ' × 1.5 dose' : ''}${fast} = <b>${pt.total + speed} points</b></span>`;
    } else {
      line2 = `<span class="why">${esc(j.reason)}</span>`;
    }
    p.className = 'preview ' + (j.status === 'ok' ? 'ok' : j.shown ? 'bad' : 'idle');
    let line3 = '';
    if (j.status === 'ok' && j.ahead && game.diff.preview) {
      const { next, ways } = j.ahead;
      line3 = ways > 0
        ? `<div class="pline ahead good">↪ Next dose ${dchip(next)} has ${ways} way${ways === 1 ? '' : 's'} into ${U(text)}</div>`
        : `<div class="pline ahead warn">⚠ Next dose ${dchip(next)} has no way into ${U(text)}: the lab will swap it</div>`;
    }
    p.innerHTML = `<div class="pline">${line1}</div><div class="pline">${line2}</div>${line3}`;
  }
  for (const k of document.querySelectorAll('.key')) k.classList.toggle('dose', k.dataset.k === game.dose);
}

export function renderAll(game, text, judgement, opts) {
  renderStats(game);
  renderLineage(game);
  renderTrail(game);
  renderTrack(game);
  renderQueue(game);
  renderSpecimen(game, text ? judgement : { status: 'empty' });
  renderEntry(game, text, judgement, opts);
  renderHintButton(game);
  $('btnMutate').classList.toggle('ready', judgement.status === 'ok' && !!text);
}

/** The hint button counts down the steps left this turn: method, then slot, then letter. */
function renderHintButton(game) {
  const b = $('btnHint');
  const left = game.hintsLeft;
  const label = !game.hintCap ? 'No hints' : !left ? 'No more hints' : game.hintLevel ? `Next hint −${HINT_COST}` : `Hint −${HINT_COST}`;
  b.disabled = !left;
  b.innerHTML = `${label} <kbd>Tab</kbd>`;
}

/** Esc menu: resume, restart with a new word, purge this dose, or reread the rules. */
export function showPause(game, { onResume, onRestart, onPurge, onRules }) {
  const o = $('overlay');
  o.innerHTML = `<div class="card pause-card">
    <div class="logo"><span class="helix">⟆</span>PAUSED</div>
    <div class="sub">The fuse is on hold. Specimen <b>${U(game.word)}</b> · score <b>${game.score}</b> · dose ${game.turn + 1}${game.diff.endless ? '' : '/' + game.queue.length} · ${modeLabel(game)}</div>
    <div class="pause-menu">
      <button id="pResume" class="btn primary">Resume <kbd>Esc</kbd></button>
      <button id="pRestart" class="btn">Restart with a new word <kbd>R</kbd></button>
      <button id="pPurge" class="btn danger">Purge this dose <kbd>P</kbd></button>
      <button id="pRules" class="btn">How to play <kbd>H</kbd></button>
    </div>
  </div>`;
  o.classList.remove('hidden');
  $('pResume').addEventListener('click', onResume);
  $('pRestart').addEventListener('click', onRestart);
  $('pPurge').addEventListener('click', onPurge);
  $('pRules').addEventListener('click', onRules);
}

/** First Purge press in the pause menu only arms it; the button then asks for a second press. */
export function armPausePurge() {
  const b = $('pPurge');
  if (b) b.innerHTML = 'Press again: −1 vial and streak, same word stays <kbd>P</kbd>';
}

export function shakeEntry() {
  const e = $('entry');
  e.classList.remove('shake');
  void e.offsetWidth;
  e.classList.add('shake');
}

/* ---------------- overlays ---------------- */

const DEMO = [
  ['n', 'moth', 'month', 'splice', [2]],
  ['u', 'month', 'mouth', 'swap', [2]],
  ['s', 'mouth', 'south', 'swap', [0]],
  ['t', 'south', 'shout', 'scramble', [0, 1, 2, 3, 4]],
  ['o', 'shout', 'shot', 'snip', []],
];

/** The difficulty row: five grades, Endless, and a line on the chosen one. Keys 1-6 pick too. */
function pickerHtml({ diff, level, best, midRun, restart }, extra = '') {
  const d = DIFFICULTIES[diff];
  const btns = DIFF_ORDER.map((id, i) => `<button class="dbtn m-${id}${id === diff ? ' on' : ''}" data-diff="${id}" title="Key ${i + 1}">${DIFFICULTIES[id].name}</button>`).join('');
  const blurb = d.auto ? `${autoBlurb(level)} · ${d.blurb}` : d.endless && best ? `${d.blurb} · best: ${best} deep` : d.blurb;
  const warn = restart ? `<div class="diff-warn">⚠ Your current run ends: a new ${restart} run starts when you close this.</div>`
    : midRun ? '<div class="diff-warn">Picking another grade starts a new run.</div>' : '';
  return `<div class="diff-pick"><div class="seg">${btns}</div><div class="diff-blurb">${blurb}${extra}</div>${warn}</div>`;
}

function bindPicker(o, onPick) {
  for (const b of o.querySelectorAll('[data-diff]')) b.addEventListener('click', () => onPick(b.dataset.diff));
}

export function showHowTo(seed, onStart, picker) {
  const o = $('overlay');
  const rows = DEMO.map(([d, a, b, op, fresh]) => `
    <div class="demo-row"><div class="vial-small">${U(d)}</div>
      <div class="chain"><div class="mini">${tilesHtml(a)}</div><span class="arrow">→</span>
      <div class="mini">${tilesHtml(b, { fresh, freshOp: op })}</div>
      <span class="badge c-${op}">${OPS[op].glyph} ${OPS[op].name}</span></div></div>`).join('');
  o.innerHTML = `<div class="card howto-card">
    <div class="logo"><span class="helix">⟆</span>MUTA<span class="gen">GEN</span></div>
    <div class="sub">A word-evolution lab. Each turn a dose letter arrives: <b>change your word once into a new real word that contains it</b>.</div>
    <div class="howto-grid">
      <div>
        <h3>The rules</h3>
        <ol class="steps">
          <li>The <b class="c-dose">dose</b> letter glows at the top; the next two are shown too.</li>
          <li>Make <b>one mutation</b>: <b style="color:var(--green)">SPLICE</b> a letter in, <b style="color:var(--swap)">SWAP</b> one, <b style="color:var(--snip)">SNIP</b> one out, or <b style="color:var(--scramble)">SCRAMBLE</b>: rearrange into any anagram (double points).</li>
          <li>The new word must be real, new to the lineage, and <b class="c-dose">contain the dose</b>. Already has it? Any edit that keeps it works: WENT → WET with dose T.</li>
          <li>Score = letter mass × streak (up to ×3). Splice or swap in <b class="c-dose">the dose letter itself</b> for ×1.5. Hints cost 5 each, even below zero.</li>
          <li>Each dose burns a <b class="c-gold">fuse</b> (45 s on Normal). Speed bonus: +1 per 3 s left over 15 s, max +10 (other fuses scale). Burn out or <b class="c-red">Purge</b>: −1 vial.</li>
        </ol>
      </div>
      <div>
        <h3>A specimen evolving</h3>
        <div class="demo">${rows}</div>
        <div class="callout"><b>The catch:</b> long, heavy words score big but have few neighbours.
          Grow too greedily and the next dose may find <b class="c-red">no way in</b>. The lab shows how many legal mutations exist and swaps a dose with no way in; if none fits it turns <b class="c-gold">WILD</b> (old words: 0 points).</div>
        <div class="callout"><b>Lab lexicon:</b> about 7,800 common words, not every English word. Plurals and verb forms count: CAT → CATS, PLAY → PLAYED.</div>
      </div>
    </div>
    <div class="cta"><button id="btnStart" class="btn primary">${picker.restart ? 'Start new run' : picker.midRun ? 'Back to the lab' : 'Start the lab'} <kbd>Enter</kbd></button>
      ${pickerHtml(picker, ` · seed #${seed}`)}</div>
  </div>`;
  o.classList.remove('hidden');
  $('btnStart').addEventListener('click', onStart);
  bindPicker(o, picker.onPick);
}

/** Shows the results card and returns the rank's index (0 = lowest). */
export function showEnd(game, onAgain, picker) {
  const s = game.summary();
  const o = $('overlay');
  // Each arrow travels with the word after it, so no line starts or ends on a stray arrow.
  // Long endless runs: the ribbon shows the last 24 steps.
  const cut = Math.max(0, game.lineage.length - 24);
  const ribbon = (cut ? `<span class="rgrp"><span class="rw c-seed">… ${cut} earlier</span></span>` : '') + game.lineage.slice(cut).map((e, k) => {
    const i = k + cut;
    const c = e.kind === 'mutation' ? 'c-' + e.op : 'c-' + e.kind;
    const word = e.kind === 'purge'
      ? `<span class="rw ${c} purge">✕ ${doseLabel(e.dose)}</span>`
      : `<span class="rw ${c}">${U(e.word)}</span>`;
    return `<span class="rgrp">${i ? '<span class="ar">›</span>' : ''}${word}</span>`;
  }).join('');
  const tally = Object.entries(s.tally).map(([op, n]) => `<span class="badge c-${op}">${OPS[op].glyph} ${OPS[op].name} ×${n}</span>`).join('');
  o.innerHTML = `<div class="card">
    <div class="end-head">
      <div class="verdict ${s.survived ? '' : 'dead'}">${s.endless ? `ENDLESS RUN: ${s.mutations} DOSES DEEP${picker.newBest ? ' · NEW RECORD' : ''}` : s.survived ? 'SPECIMEN STABILIZED' : s.deadEnd ? 'SPECIMEN COLLAPSED: NO LEGAL MUTATION' : 'SPECIMEN COLLAPSED: OUT OF VIALS'}</div>
      <div class="final">${s.score}</div>
      <div class="rank">Classification <span class="stamp">${s.rank}</span><span class="mode-tag m-${game.diff.id}">${modeLabel(game)}</span></div>
    </div>
    <div class="end-grid">
      <div><h3>Full lineage</h3><div class="ribbon">${ribbon}</div><div class="tally">${tally}</div></div>
      <div><h3>Lab report</h3><div class="facts">
        ${s.endless ? `<div class="fact"><div class="k">Depth (best)</div><div class="v">${s.mutations} <span style="color:var(--dim)">(${picker.best || s.mutations})</span></div></div>` : `<div class="fact"><div class="k">Mutations</div><div class="v">${s.mutations}/${DOSES_PER_RUN}</div></div>`}
        <div class="fact"><div class="k">Vials left</div><div class="v">${s.vials}/${s.maxVials}</div></div>
        <div class="fact"><div class="k">Longest form</div><div class="v">${U(s.longest)}</div></div>
        <div class="fact"><div class="k">Best mutation</div><div class="v">${s.best ? `${U(s.best.word)} <span style="color:var(--gold)">+${s.best.points}</span>` : '–'}</div></div>
      </div>
      ${s.endless ? '<div class="ladder-note">Endless ranks count doses survived</div>' : ''}<div class="ladder">${(s.endless ? DEPTH_RANKS : RANKS).map(([min, name]) => `<div class="rung${name === s.rank ? ' here' : ''}"><span>${name}</span><b>${min}+</b></div>`).join('')}</div>
      </div>
    </div>
    <div class="cta"><button id="btnAgain" class="btn primary">Mutate again <kbd>Enter</kbd></button>${pickerHtml(picker, ' · a new word next run')}</div>
  </div>`;
  o.classList.remove('hidden');
  $('btnAgain').addEventListener('click', onAgain);
  bindPicker(o, picker.onPick);
  return { rankIndex: RANKS.findIndex(([, name]) => name === s.rank), survived: s.survived };
}

export function hideOverlay() {
  $('overlay').classList.add('hidden');
  $('overlay').innerHTML = '';
}
