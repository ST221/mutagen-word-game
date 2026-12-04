// Seeded randomness and the mutagen supply: the starting specimen and the queue of letter doses.

import { neighbours } from './mutations.js';

/** mulberry32: a tiny deterministic generator, so ?seed=1 always plays the same run. */
export function makeRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// How often each mutagen letter turns up. No J, Q, X or Z: a dose must be absorbable.
const BAG = {
  e: 7, a: 6, r: 5, s: 4, t: 5, o: 5, i: 5, n: 4, l: 4, d: 3,
  c: 3, p: 3, m: 3, h: 3, b: 2, g: 2, u: 2, k: 2, y: 2, w: 2, f: 2, v: 1,
};
const BAG_LETTERS = Object.entries(BAG).flatMap(([c, n]) => Array(n).fill(c));

export const SEEDS = [
  'moth', 'lake', 'corn', 'wind', 'stem', 'barn', 'pine', 'rope', 'gold', 'mist',
  'bead', 'fern', 'hive', 'clay', 'dusk', 'reef', 'tide', 'salt', 'wolf', 'coal',
];

export const DOSES_PER_RUN = 12;

/** Fewest one-mutation neighbours a starting word needs, so the opening always has room to move. */
export const SEED_MIN_NEIGHBOURS = 12;

/**
 * Every good starting specimen in the lexicon: a 4- or 5-letter base word (no plurals or -ed/-ing
 * forms) with at least SEED_MIN_NEIGHBOURS real words one mutation away. Built once per lexicon.
 */
export function seedPool(lex) {
  if (lex.seedPool) return lex.seedPool;
  const pool = [];
  for (const w of lex.bases || []) {
    if (w.length < 4 || w.length > 5) continue;
    if (/(ed|ing)$/.test(w) || (w.endsWith('s') && lex.has(w.slice(0, -1)))) continue;
    if (neighbours(w, lex).length >= SEED_MIN_NEIGHBOURS) pool.push(w);
  }
  pool.sort();
  lex.seedPool = pool.length ? pool : SEEDS;
  return lex.seedPool;
}

export function pickSeedWord(rng, pool = SEEDS) {
  return pool[Math.floor(rng() * pool.length)];
}

/** Draw one letter, avoiding a repeat of `prev`. */
export function drawLetter(rng, prev) {
  for (;;) {
    const c = BAG_LETTERS[Math.floor(rng() * BAG_LETTERS.length)];
    if (c !== prev) return c;
  }
}

export function makeQueue(rng, count = DOSES_PER_RUN) {
  const q = [];
  for (let i = 0; i < count; i++) q.push(drawLetter(rng, q[i - 1]));
  return q;
}
