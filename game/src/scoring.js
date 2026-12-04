// Points: a word's MASS (sum of letter weights) x the STREAK multiplier,
// x2 for a SCRAMBLE, x1.5 for an ABSORB (splicing or swapping in the dose letter itself).

export const LETTER_MASS = {
  a: 1, e: 1, i: 1, o: 1, u: 1, l: 1, n: 1, r: 1, s: 1, t: 1,
  d: 2, g: 2, h: 2, m: 2,
  b: 3, c: 3, p: 3, f: 3, w: 3, y: 3,
  k: 4, v: 4,
  j: 6, x: 6, q: 8, z: 8,
};

export const HINT_COST = 5;

/** Each dose burns for this long; a quick answer earns a speed bonus. */
export const FUSE_SECONDS = 45;
export const MAX_SPEED_BONUS = 10;

/** +1 for every 3 seconds left beyond the last 15 (so +10 with 45 s left, nothing in the last 15 s). */
export function speedBonus(secondsLeft = 0) {
  return Math.min(MAX_SPEED_BONUS, Math.max(0, Math.ceil((secondsLeft - 15) / 3)));
}
export const MAX_STREAK = 5;

export function massOf(word) {
  let m = 0;
  for (const c of word.toLowerCase()) m += LETTER_MASS[c] || 0;
  return m;
}

/** Streak 1 -> x1, 2 -> x1.5, 3 -> x2, 4 -> x2.5, 5+ -> x3 */
export function streakMultiplier(streak) {
  return 1 + 0.5 * (Math.min(Math.max(streak, 1), MAX_STREAK) - 1);
}

export function scoreMutation(word, op, streak, absorbed = false) {
  const mass = massOf(word);
  const mult = streakMultiplier(streak);
  const opMult = op === 'scramble' ? 2 : absorbed ? 1.5 : 1;
  return { mass, mult, opMult, total: Math.round(mass * mult * opMult) };
}

// Calibrated against the built-in solver (perfect vocabulary, plans one dose ahead) over 300 seeds:
// it scores p10 264 / p50 336 / p90 425 with no speed bonus, and p50 396 answering with 30 s left.
// A strong human sits below that bot, so Apex is about the bot's no-speed median. Leviathan (340) is
// a strong human's best game: playtests found 380 reachable only by the bot.
export const RANKS = [
  [0, 'Inert Sludge'],
  [50, 'Twitching Spore'],
  [120, 'Curious Polyp'],
  [200, 'Stable Strain'],
  [290, 'Apex Organism'],
  [340, 'Lexical Leviathan'],
];

export function rankFor(score) {
  let r = RANKS[0][1];
  for (const [min, name] of RANKS) if (score >= min) r = name;
  return r;
}
