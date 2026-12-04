// Difficulty: four fixed grades and an adaptive AUTO lab. Calibrated by simulation (150 runs per player
// model: a casual player who knows common short words and leans on hints, and two all-knowing experts):
//   EASY    casual 100% / planner 100% survive      NORMAL  99% / 100%
//   HARD    casual  71% / planner  95%              EXPERT  35% /  75%
//   AUTO    by the 5th run: casual 88% at level ~2, planner 92% at level ~4 (both ~1.5-2 purges a run)
// The seed fixes the start word and dose draw in every grade; only the pressure changes.

export const DIFFICULTIES = {
  easy:   { id: 'easy',   name: 'Easy',   fuse: 60, vials: 4, hints: 'full',   preview: true,  blurb: '60 s fuse · 4 vials · full hints' },
  normal: { id: 'normal', name: 'Normal', fuse: 45, vials: 3, hints: 'full',   preview: true,  blurb: '45 s fuse · 3 vials · full hints' },
  hard:   { id: 'hard',   name: 'Hard',   fuse: 30, vials: 2, hints: 'method', preview: true,  blurb: '30 s fuse · 2 vials · hints name the method only' },
  expert: { id: 'expert', name: 'Expert', fuse: 30, vials: 1, hints: 'none',   preview: false, blurb: '30 s fuse · 1 vial · no hints, no next-dose forecast' },
  auto:   { id: 'auto',   name: 'Auto',   fuse: 45, vials: 3, hints: 'full',   preview: true,  auto: true,
    blurb: 'adapts: 2 clean doses = level up, a purge = 2 down; kept between runs' },
  endless: { id: 'endless', name: 'Endless', fuse: 45, vials: 3, hints: 'full', preview: true, endless: true,
    blurb: 'no last dose: the fuse shrinks 1 s a dose (to 20 s), +1 vial every 10 doses' },
};
export const DIFF_ORDER = ['easy', 'normal', 'hard', 'expert', 'auto', 'endless'];

/**
 * ENDLESS: doses keep coming until the vials run out. Simulated (150 runs each, vial back every 10):
 * a casual player reaches about dose 22, a planning expert about dose 33.
 */
export const ENDLESS = { fuseStep: 1, minFuse: 20, regainEvery: 10 };
export function endlessFuse(turn) { return Math.max(ENDLESS.minFuse, 45 - ENDLESS.fuseStep * turn); }

/** Endless is ranked by depth (doses survived), not score. */
export const DEPTH_RANKS = [
  [0, 'Inert Sludge'],
  [8, 'Twitching Spore'],
  [15, 'Curious Polyp'],
  [22, 'Stable Strain'],
  [30, 'Apex Organism'],
  [40, 'Lexical Leviathan'],
];
export function depthRank(depth) {
  let r = DEPTH_RANKS[0][1];
  for (const [min, name] of DEPTH_RANKS) if (depth >= min) r = name;
  return r;
}

/** Hint steps each grade allows per dose (full = all of them). */
export const HINT_CAP = { full: Infinity, method: 1, none: 0 };

/** AUTO lab levels 0-6: each level takes 5 s off the 45 s fuse; from level 3 new words must grow longer. */
export const AUTO = { maxLevel: 6, cleanToRise: 2, purgeDrop: 2, fuseStep: 5, minFuse: 15, growFrom: 3 };

export function autoFuse(level) { return Math.max(AUTO.minFuse, 45 - AUTO.fuseStep * level); }

export function autoBlurb(level) {
  const grow = level >= AUTO.growFrom ? ' · words must grow' : '';
  return `L${level}: ${autoFuse(level)} s fuse${grow}`;
}
