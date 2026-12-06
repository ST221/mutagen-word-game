// MUTAGEN, a word-evolution lab. Entry point: loads the lexicon, starts a run, wires input to the game and the UI,
// fits the board to the window, and stages deterministic scenes for ?shot=howto|play|feedback|end (&seed=N).
//
// Module map (game/src, 15 modules):
//   main.js        entry point: run lifecycle, overlays, fuse ticking, window fitting, screenshot scenes
//   game.js        rules engine for one run: judge a word, mutate, purge, hints, dead-end swaps, lineage
//   mutations.js   the four mutations (splice, swap, snip, scramble): name the edit between two words, list neighbours
//   dictionary.js  the lexicon: words.txt grown into plurals, -s, -ed and -ing forms
//   doses.js       seeded randomness, the start word and the queue of dose letters
//   scoring.js     letter mass, streak multiplier, speed bonus, hint cost, rank ladder
//   difficulty.js  Easy / Normal / Hard / Expert, the adaptive Auto lab, Endless
//   solver.js      deterministic lab assistant: plays good moves for the screenshot scenes and the tests
//   fuse.js        the per-dose countdown (holds while an overlay is open, pinnable for screenshots)
//   input.js       keyboard and button events mapped to game intents
//   ui.js          state to DOM: header, evolution trail, dose queue, specimen, live preview, keypad, cards
//   feedback.js    game events to effects and sounds (mutation, rejection, purge, hint, end of run)
//   fx.js          Web Animations effects: sparks, floaters, banners, confetti; freezable for screenshots
//   sound.js       synthesized sound effects (Web Audio, no files)
//   music.js       synthesized chiptune loop that builds with the streak and ducks near burn-out

import { loadLexicon } from './dictionary.js';
import { Game } from './game.js';
import { autoplay, planMove } from './solver.js';
import { bindInput } from './input.js';
import * as ui from './ui.js';
import * as feedback from './feedback.js';
import { setDeterministic, freezeAt } from './fx.js';
import { sfx } from './sound.js';
import { Fuse } from './fuse.js';
import { DIFFICULTIES, DIFF_ORDER } from './difficulty.js';
import { music } from './music.js';

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
let seed = Number(params.get('seed')) || 0;

// Difficulty: ?diff= wins, then the player's last choice (screenshots always use the URL or Normal).
const DIFF_KEY = 'mutagen.diff';
const AUTO_KEY = 'mutagen.autoLevel'; // the AUTO level the next run opens at
function readSetting(key) { try { return localStorage.getItem(key); } catch { return null; } }
function writeSetting(key, v) { try { localStorage.setItem(key, String(v)); } catch { /* storage unavailable */ } }
let diffId = DIFFICULTIES[params.get('diff')] ? params.get('diff') : (!shot && DIFFICULTIES[readSetting(DIFF_KEY)]) ? readSetting(DIFF_KEY) : 'normal';
let restartOnClose = false; // difficulty changed mid-run from the rules screen
function autoStart() { return shot ? Number(params.get('level')) || 0 : Number(readSetting(AUTO_KEY)) || 0; }
/** A run is over (or abandoned): the next AUTO run opens one level below where this one stood. */
const BEST_KEY = 'mutagen.endlessBest';
function endlessBest() { return Number(readSetting(BEST_KEY)) || 0; }
let newBest = false;
/** ENDLESS: keep the deepest run in this browser. */
function saveBest() {
  newBest = false;
  if (shot || !game.diff.endless) return;
  const d = game.summary().mutations;
  if (d > endlessBest()) { writeSetting(BEST_KEY, d); newBest = true; }
}
function saveAutoLevel() { if (!shot && game && game.diff.auto) writeSetting(AUTO_KEY, Math.max(0, game.level - 1)); }

let lex;
let game;
let text = '';
let shownReason = false;
let pendingPurge = false;
let purgeTimer = 0;
let overlay = null; // 'howto' | 'pause' | 'end' | null
let nudge = false; // Mutate pressed with nothing typed
let pausePurgeArmed = false;
let waitingStart = false; // returning players skip the how-to: the fuse lights on their first input
const fuse = new Fuse();

const MAX_LEN = 9;

function judgement() {
  const j = game.judge(text);
  return { ...j, shown: shownReason };
}

let drawnSpeed = 0;
function draw() {
  drawnSpeed = game.speedFor(fuse.seconds);
  ui.renderAll(game, text, judgement(), { pendingPurge, speed: drawnSpeed, nudge, waiting: waitingStart });
  ui.renderFuse(fuse, game.over);
  music.setLevel(game.streak >= 4 ? 2 : game.streak >= 1 ? 1 : 0);
}

// Start words seen recently (kept in this browser), so each visit opens on a different specimen.
const RECENT_KEY = 'mutagen.recentSeeds';
const RECENT_MAX = 60;

function recentWords() {
  try { return JSON.parse(localStorage.getItem(RECENT_KEY)) || []; } catch { return []; }
}

function remember(word) {
  try { localStorage.setItem(RECENT_KEY, JSON.stringify([word, ...recentWords().filter((w) => w !== word)].slice(0, RECENT_MAX))); } catch { /* storage unavailable */ }
}

/** A random seed whose start word was not played recently. */
function freshSeed() {
  const recent = new Set(recentWords());
  let s = 0;
  for (let i = 0; i < 40; i++) {
    s = Math.floor(Math.random() * 1e6) + 1;
    if (!recent.has(new Game(lex, s).word)) break;
  }
  return s;
}

function newRun(s) {
  seed = s;
  game = new Game(lex, seed, { diff: diffId, level: autoStart() });
  if (!shot) remember(game.word);
  text = '';
  shownReason = false;
  pendingPurge = false;
  restartOnClose = false;
  fuse.reset(game.fuseSeconds);
}

/** Pick a difficulty from the rules or results screen. A fresh run switches at once; a run in progress restarts. */
function pickDiff(id) {
  if (!DIFFICULTIES[id] || id === diffId) return;
  diffId = id;
  if (!shot) writeSetting(DIFF_KEY, id);
  if (overlay === 'howto') {
    if (game.turn === 0 && !game.over) newRun(seed); else restartOnClose = true;
    draw();
    ui.showHowTo(seed, closeOverlay, pickerOpts());
  } else if (overlay === 'end') {
    showEnd();
  }
}

function pickerOpts() { return { diff: diffId, best: endlessBest(), newBest, midRun: overlay === 'howto' && game.turn > 0 && !game.over && !restartOnClose, restart: restartOnClose ? DIFFICULTIES[diffId].name : '', level: diffId === 'auto' ? (game.diff.auto && !game.over && !restartOnClose ? game.level : autoStart()) : 0, onPick: pickDiff }; }

const SEEN_KEY = 'mutagen.seenHowTo';
function seenHowTo() { try { return localStorage.getItem(SEEN_KEY) === '1'; } catch { return false; } }

function openHowTo() {
  overlay = 'howto';
  try { localStorage.setItem(SEEN_KEY, '1'); } catch { /* storage unavailable */ }
  fuse.stop();
  ui.showHowTo(seed, closeOverlay, pickerOpts());
}

function closeOverlay() {
  if (overlay === 'end' || restartOnClose) { saveAutoLevel(); newRun(freshSeed()); }
  overlay = null;
  waitingStart = false;
  ui.hideOverlay();
  draw();
  if (!shot) { fuse.start(); music.start(); }
}

function showEnd() {
  const r = ui.showEnd(game, closeOverlay, pickerOpts());
  feedback.ended(r.rankIndex, r.survived);
}

function finishIfOver() {
  if (!game.over) return;
  fuse.stop();
  music.stop();
  saveAutoLevel();
  saveBest();
  overlay = 'end';
  setTimeout(showEnd, 1100);
}

/** Purge from the pause menu: the first press arms it, the second purges (same rule as the main button). */
function pausePurge() {
  if (!pausePurgeArmed) { pausePurgeArmed = true; ui.armPausePurge(); return; }
  closeOverlay();
  pendingPurge = true;
  handlers.onPurge();
}

function openPause() {
  if (overlay || !game || game.over) return;
  overlay = 'pause';
  pausePurgeArmed = false;
  fuse.stop();
  music.stop();
  ui.showPause(game, {
    onResume: closeOverlay,
    onRestart: restartRun,
    onPurge: pausePurge,
    onRules: openHowTo,
  });
}

/** Throw this run away and start over on a fresh word. */
function restartRun() {
  saveAutoLevel();
  newRun(freshSeed());
  overlay = null;
  ui.hideOverlay();
  draw();
  if (!shot) { fuse.start(); music.start(); }
}

const handlers = {
  overlayOpen: () => overlay !== null,
  onPause: openPause,
  onOverlayKey(k) {
    // 1-6 pick a difficulty on the rules and results screens.
    if ((overlay === 'howto' || overlay === 'end') && /^[1-6]$/.test(k)) { pickDiff(DIFF_ORDER[Number(k) - 1]); return true; }
    if (overlay !== 'pause') return false;
    const key = k.toLowerCase();
    if (key === 'escape') closeOverlay();
    else if (key === 'r') restartRun();
    else if (key === 'p') pausePurge();
    else if (key === 'h') openHowTo();
    else return false;
    return true;
  },
  onEnterOverlay: closeOverlay,
  /** Copy the specimen into the entry, to edit it rather than retype it. */
  onCopy() {
    if (overlay || game.over) return;
    lightFuse();
    text = game.word;
    shownReason = false;
    nudge = false;
    draw();
    sfx.key();
  },
  onLetter(c) {
    lightFuse();
    nudge = false;
    if (game.over || text.length >= MAX_LEN) return;
    text += c;
    shownReason = false;
    pendingPurge = false;
    draw();
    feedback.typed(c, game.judge(text), text.length > game.word.length + 1);
  },
  onBackspace() {
    if (!text) return;
    text = text.slice(0, -1);
    shownReason = false;
    pendingPurge = false;
    draw();
    feedback.erased();
  },
  onSubmit() {
    if (game.over) return;
    lightFuse();
    if (!text) { nudge = true; draw(); feedback.rejected(); return; }
    const before = game.score;
    const j = game.mutate(text, fuse.seconds);
    if (j.status === 'ok') {
      text = '';
      shownReason = false;
      fuse.reset(game.fuseSeconds);
      draw();
      feedback.mutated(game, j, before, game.lineage.at(-1));
      announceLevel();
      finishIfOver();
    } else {
      shownReason = true;
      draw();
      feedback.rejected();
    }
  },
  onHint() {
    if (game.over) return;
    lightFuse();
    if (!game.hint()) return;
    text = '';
    draw();
    feedback.hinted();
  },
  onPurge() {
    if (game.over) return;
    if (!pendingPurge) {
      pendingPurge = true;
      clearTimeout(purgeTimer);
      purgeTimer = setTimeout(() => { pendingPurge = false; draw(); }, 2500);
      draw();
      return;
    }
    pendingPurge = false;
    text = '';
    const hadStreak = game.streak > 0;
    game.purge();
    fuse.reset(game.fuseSeconds);
    draw();
    feedback.purged(game, hadStreak);
    announceLevel();
    finishIfOver();
  },
};

/** Returning players start straight on the board; the fuse (and music) start with their first input. */
function lightFuse() {
  if (!waitingStart || overlay || shot) return;
  waitingStart = false;
  fuse.start();
  music.start();
  draw();
}

/** The fuse burned out: the dose purges itself. */
function burnOut() {
  text = '';
  shownReason = false;
  pendingPurge = false;
  const hadStreak = game.streak > 0;
  game.purge(true);
  fuse.reset(game.fuseSeconds);
  draw();
  feedback.purged(game, hadStreak, true);
  announceLevel();
  finishIfOver();
}

/** AUTO level moves and ENDLESS vial refills, after the move's own callout has played. */
function announceLevel() {
  if (game.over) return;
  const shift = game.levelShift;
  if (shift) setTimeout(() => { if (!game.over) feedback.levelShift(game, shift); }, 1500);
  if (game.vialGain) setTimeout(() => { if (!game.over) feedback.vialGained(game); }, 1500);
}

/** Ten times a second: burn the fuse, tick through the last five seconds. */
function tickFuse() {
  if (overlay || !game || game.over) return;
  const before = fuse.seconds;
  const out = fuse.tick();
  ui.renderFuse(fuse);
  music.setUrgent(fuse.seconds <= 10);
  music.setDuck(fuse.seconds <= 5);
  if (fuse.seconds !== before && fuse.seconds <= 5 && fuse.seconds > 0) feedback.fuseTick(fuse.seconds);
  // Keep the preview's total honest: redraw whenever the speed bonus steps down while a word is typed.
  if (text && game.speedFor(fuse.seconds) !== drawnSpeed && !out) draw();
  if (out) burnOut();
}

/** Hold the fuse while the game is out of sight or out of focus (another tab, a click outside the frame). */
function setAway(away) {
  document.getElementById('fuse').classList.toggle('paused', away && fuse.running);
  if (away) { if (fuse.running) { fuse.tick(); fuse.stop(); ui.renderFuse(fuse); } return; }
  if (!overlay && !waitingStart && game && !game.over && !fuse.running) fuse.start();
  document.getElementById('fuse').classList.remove('paused');
}

function onKey(k) {
  if (overlay) return;
  if (k === 'Enter') handlers.onSubmit();
  else if (k === 'Backspace') handlers.onBackspace();
  else handlers.onLetter(k);
}

/** Deterministic scenes for the screenshots. */
function stage(name) {
  if (name === 'howto') { draw(); openHowTo(); return; }
  if (name === 'play') {
    // The cover: a run in progress. Four doses in (score, streak, an evolution trail), the next mutation
    // typed and checked live, with its points and a look at the dose after it.
    autoplay(game, 4);
    fuse.pin(33);
    const mv = planMove(game);
    text = mv ? mv.word : '';
    draw();
    return;
  }
  if (name === 'feedback') {
    // The moment just after a good move: the tiles have flipped, the points are flying to the score.
    autoplay(game, 5);
    fuse.pin(39);
    draw();
    const mv = planMove(game);
    text = mv ? mv.word : '';
    handlers.onSubmit();
    fuse.pin(game.fuseSeconds);
    ui.renderFuse(fuse);
    freezeAt(Number(params.get('t')) || 640);
    return;
  }
  if (name === 'end') {
    if (game.diff.endless) autoplay(game, 60, { purgeAt: [7, 18, 26, 29, 33, 36] }); // runs out of vials at dose 36
    else autoplay(game, 12, { purgeAt: [7] });
    draw();
    overlay = 'end';
    showEnd();
    freezeAt(Number(params.get('t')) || 1150);
    return;
  }
  draw();
}

/**
 * The lab is laid out at 1280x800. Slightly smaller windows get it scaled down. Small landscape windows
 * (768x480, 800x600, a phone on its side) get the SHORT lab instead: a 768x480 board with everything on one
 * screen, scaled to fill the window. Portrait phones and tablets get the compact single-column layout.
 */
const SHORT_W = 768;
const SHORT_H = 480;
function fitToWindow() {
  const app = document.getElementById('app');
  const body = document.body;
  // Media queries read the device width even if wide content has stretched a phone's layout viewport
  // (innerWidth can then report the stretched width), so the layout switch uses them.
  const small = matchMedia('(max-width: 1023px), (max-height: 639px)').matches;
  const narrow = small && matchMedia('(max-width: 599px)').matches;
  const short = small && !narrow && innerWidth / innerHeight >= 1.25;
  body.classList.toggle('compact', small && !short);
  body.classList.toggle('narrow', narrow);
  body.classList.toggle('short', short);
  app.style.marginTop = '';
  if (small && !short) { app.style.transform = ''; app.style.marginLeft = ''; return; }
  const [w, h] = short ? [SHORT_W, SHORT_H] : [1280, 800];
  const k = Math.min(short ? 1.35 : 1, innerWidth / w, innerHeight / h);
  app.style.transformOrigin = 'top left';
  app.style.transform = k !== 1 ? `scale(${k})` : '';
  app.style.marginLeft = k !== 1 || innerWidth < w ? `${Math.max(0, (innerWidth - w * k) / 2)}px` : '';
  if (short) app.style.marginTop = `${Math.max(0, (innerHeight - h * k) / 2)}px`;
  if (game) draw(); // the evolution trail re-measures how many steps fit
}

async function boot() {
  fitToWindow();
  addEventListener('resize', fitToWindow);
  lex = await loadLexicon('words.txt');
  ui.buildKeyboard(onKey);
  newRun(seed || freshSeed());
  bindInput(handlers);
  feedback.bindClickFx();
  const musicBtn = document.getElementById('btnMusic');
  musicBtn.addEventListener('click', () => {
    music.setEnabled(!music.enabled);
    if (music.enabled && !overlay && !game.over) music.start();
    musicBtn.classList.toggle('off', !music.enabled);
    musicBtn.blur();
  });
  const soundBtn = document.getElementById('btnSound');
  soundBtn.addEventListener('click', () => { sfx.setEnabled(!sfx.enabled); soundBtn.classList.toggle('off', !sfx.enabled); soundBtn.blur(); });
  if (shot) { document.body.classList.add('shot'); sfx.setEnabled(false); music.setEnabled(false); setDeterministic(seed); stage(shot); }
  else {
    draw();
    if (seenHowTo()) { waitingStart = true; draw(); } else openHowTo();
    setInterval(tickFuse, 100);
    document.addEventListener('visibilitychange', () => setAway(document.hidden));
    window.addEventListener('blur', () => setAway(true));
    window.addEventListener('focus', () => setAway(false));
  }
}

boot().catch((err) => {
  document.body.insertAdjacentHTML('beforeend', `<p style="position:fixed;top:40%;width:100%;text-align:center;font-size:22px">Could not start the lab: ${err.message}. Serve this folder over http (e.g. node serve.ts).</p>`);
});
