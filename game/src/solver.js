// A deterministic lab assistant: picks good mutations. Used to stage the screenshot scenes
// (?shot=play / ?shot=end) and handy for testing that every dose has an answer.

import { classify, neighbours } from './mutations.js';
import { scoreMutation } from './scoring.js';

/** Best move by points, preferring a different mutation from last time (it reads better). */
export function pickMove(game, { avoidOps = [], maxLen = 7, absorbOnly = false } = {}) {
  const all = game.viable().filter((w) => w.length <= maxLen);
  const lively = all.filter((w) => neighbours(w, game.lex).length >= 4);
  const opts = (lively.length ? lively : all)
    .map((w) => {
      const m = classify(game.word, w);
      const absorbed = (m.op === 'splice' || m.op === 'swap') && m.letter === game.dose;
      return { word: w, op: m.op, absorbed, pts: scoreMutation(w, m.op, game.streak + 1, absorbed).total };
    })
    .sort((a, b) => b.pts - a.pts || a.word.localeCompare(b.word));
  if (absorbOnly && opts.some((o) => o.absorbed)) return opts.filter((o) => o.absorbed)[0];
  if (!opts.length) return null;
  const varied = opts.find((o) => !avoidOps.includes(o.op) && o.pts >= opts[0].pts * 0.5);
  return varied || opts[0];
}

/** Play `n` turns automatically. `purgeAt` lists turn numbers to purge instead. */
export function autoplay(game, n, { purgeAt = [] } = {}) {
  const recent = [];
  for (let i = 0; i < n && !game.over; i++) {
    if (purgeAt.includes(game.turn)) { game.purge(); continue; }
    const mv = pickMove(game, { avoidOps: recent.slice(-2) });
    if (!mv) { game.purge(); continue; }
    game.mutate(mv.word);
    recent.push(mv.op);
  }
}

/** A forward-looking pick: a dose-bonus move that leaves the NEXT dose a way in. */
export function planMove(game) {
  const next = game.upcoming[0];
  const opts = game.viable().map((w) => {
    const m = classify(game.word, w);
    const absorbed = (m.op === 'splice' || m.op === 'swap') && m.letter === game.dose;
    const ahead = !next || neighbours(w, game.lex).some((x) => x.includes(next) && !game.used.has(x) && x !== w);
    return { word: w, op: m.op, absorbed, ahead, pts: scoreMutation(w, m.op, game.streak + 1, absorbed).total };
  }).sort((a, b) => (b.absorbed && b.ahead) - (a.absorbed && a.ahead) || b.ahead - a.ahead || b.pts - a.pts);
  return opts[0] || null;
}
