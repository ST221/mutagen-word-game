// The rules engine for one run of MUTAGEN: specimen, dose queue, vials, streak, lineage.
// No DOM here: ui.js draws whatever state this holds.

import { classify, neighbours, OPS } from './mutations.js';
import { makeRng, makeQueue, pickSeedWord, seedPool, drawLetter, DOSES_PER_RUN } from './doses.js';
import { scoreMutation, speedBonus, HINT_COST, rankFor, FUSE_SECONDS } from './scoring.js';
import { DIFFICULTIES, HINT_CAP, AUTO, autoFuse, ENDLESS, endlessFuse, depthRank } from './difficulty.js';

export const START_VIALS = 3;
/** A wild dose: any real one-step mutation will do (used only when the specimen is a dead end). */
export const WILD = '*';

export class Game {
  /** `opts.diff`: a key of DIFFICULTIES; `opts.level`: the AUTO lab level to open at. */
  constructor(lexicon, seed, opts = {}) {
    this.lex = lexicon;
    this.seed = seed;
    this.diff = DIFFICULTIES[opts.diff] || DIFFICULTIES.normal;
    this.level = this.diff.auto ? Math.max(0, Math.min(AUTO.maxLevel, opts.level || 0)) : 0;
    this.cleanRun = 0;
    this.levelShift = 0;
    this.maxVials = this.diff.vials;
    this.rng = makeRng(seed);
    this.word = pickSeedWord(this.rng, seedPool(lexicon));
    this.queue = makeQueue(this.rng, DOSES_PER_RUN);
    this.vialGain = false;
    this.turn = 0;
    this.vials = this.maxVials;
    this.score = 0;
    this.streak = 0;
    this.hints = 0;
    this.over = false;
    this.used = new Set([this.word]);
    this.lineage = [{ kind: 'seed', word: this.word }];
    this.note = '';
    this.hintText = '';
    this.hintShape = null;
    this.primeOpening();
    this.reveal(1);
    this.reveal(2);
    this.ensureViable();
  }

  /** Before anything is shown, redraw the first dose until it has at least 3 ways into the seed word. */
  primeOpening() {
    for (let i = 0; i < 40 && this.viable().length < 3; i++) {
      const c = drawLetter(this.rng, this.queue[1]);
      if (this.viable(c).length >= 3) this.queue[0] = c;
    }
  }

  get dose() { return this.queue[this.turn]; }
  get upcoming() { return this.queue.slice(this.turn + 1, this.turn + 3); }
  get dosesLeft() { return this.queue.length - this.turn; }

  /** Every legal answer this turn. */
  viable(dose = this.dose) {
    const raw = this.rawViable(dose);
    const floor = this.lengthFloor(dose, raw);
    return floor ? raw.filter((w) => w.length >= floor) : raw;
  }

  rawViable(dose = this.dose) {
    return neighbours(this.word, this.lex).filter((w) => (dose === WILD ? w.length >= 2 : w.includes(dose) && !this.used.has(w)));
  }

  /**
   * AUTO from level 3: the new word must have at least 3 + turn/3 letters (3 early, 6 by the last doses).
   * The lab never strands the player on it: if no legal word is that long, the floor drops to the longest one.
   */
  lengthFloor(dose = this.dose, raw = null) {
    if (!this.diff.auto || this.level < AUTO.growFrom) return 0;
    const words = raw || this.rawViable(dose);
    let m = 3 + Math.floor(this.turn / 3);
    while (m > 3 && !words.some((w) => w.length >= m)) m--;
    return m > 3 ? m : 0;
  }

  /** Seconds on this dose's fuse. */
  get fuseSeconds() { return this.diff.auto ? autoFuse(this.level) : this.diff.endless ? endlessFuse(this.turn) : this.diff.fuse; }

  /** ENDLESS: doses survived so far (purged ones don't count). */
  get depth() { return this.lineage.filter((l) => l.kind === 'mutation').length; }

  /** The speed bonus for `secondsLeft` on this fuse: the same share of the fuse earns the same bonus in every grade. */
  speedFor(secondsLeft) { return speedBonus(Math.ceil((secondsLeft * FUSE_SECONDS) / this.fuseSeconds)); }

  /** If no real word can absorb the current dose, the lab swaps it for one that can. */
  ensureViable() {
    if (this.over || this.viable().length > 0) { this.note = ''; return; }
    const old = this.dose;
    // Swap the inert dose for a letter that leaves 2+ ways in, at least one a short word (5 letters or
    // fewer, so a purge or burn-out doesn't strand the player on the same hard word), and that doesn't
    // repeat the dose before or after it.
    const near = new Set([this.queue[this.turn - 1], this.queue[this.turn + 1], old]);
    const score = (c) => {
      const v = this.viable(c);
      if (!v.length) return -1;
      return (v.length >= 2 ? 4 : 2) + (v.some((w) => w.length <= 5) ? 2 : 0) + (near.has(c) ? 0 : 1);
    };
    let pick = null;
    let best = -1;
    const tried = new Set();
    const consider = (c) => {
      if (tried.has(c) || c === old) return;
      tried.add(c);
      const s = score(c);
      if (s > best) { best = s; pick = c; }
    };
    for (let i = 0; i < 60 && best < 7; i++) consider(drawLetter(this.rng, old));
    if (best < 7) for (const c of 'eaorstilndcpmhbgukywfvjxqz') consider(c);
    if (pick) {
      this.queue[this.turn] = pick;
      this.swapFrom = old;
      this.note = '';
      return;
    }
    // A dead end: no letter can be absorbed, so this dose is WILD (any real mutation).
    this.queue[this.turn] = WILD;
    if (this.viable().length === 0) {
      // Not even a wild dose can be absorbed: no real word is one mutation away. The run fails here.
      this.over = true;
      this.deadEnd = true;
      this.note = '';
      return;
    }
    this.note = 'Dead end: this dose is WILD. Any real one-step word counts; an old word is a 0-point rescue.';
  }

  /**
   * Judge a typed word without changing anything (drives the live preview).
   * Every attempt gets four checks, so the player sees which passed and which failed:
   * edit (exactly one mutation), real (in the lexicon), fresh (not used before), dose (contains it).
   */
  judge(text) {
    const t = text.toLowerCase();
    if (!t) return { status: 'empty' };
    const m = classify(this.word, t);
    const wild = this.dose === WILD;
    const checks = {
      edit: !!m.op,
      real: t.length >= 2 && this.lex.has(t),
      fresh: wild || !this.used.has(t),
      dose: wild || t.includes(this.dose),
    };
    const floor = this.lengthFloor();
    if (floor) checks.long = t.length >= floor;
    const base = { op: m.op, index: m.index, letter: m.letter, lost: m.lost, checks, floor };
    const W = t.toUpperCase();
    if (m.why === 'same') return { ...base, status: 'far', reason: `That is ${W} unchanged: make one edit.` };
    if (!checks.edit) return { ...base, status: 'far', reason: `More than one edit away from ${this.word.toUpperCase()}.` };
    if (!checks.real) return { ...base, status: 'bad', reason: `${W} is not a word in the lab's lexicon.` };
    if (!checks.fresh) return { ...base, status: 'bad', reason: `${W} is already in the lineage.` };
    if (!checks.dose) return { ...base, status: 'bad', reason: `Valid ${OPS[m.op].name.toLowerCase()} into a real word, but ${W} is missing the dose ${this.dose.toUpperCase()}.` };
    if (floor && !checks.long) return { ...base, status: 'bad', reason: `Lab level ${this.level}: the new word needs ${floor}+ letters.` };
    // Under a WILD dose an old word is allowed only as a rescue: it gets you out, but scores nothing.
    if (wild && this.used.has(t)) {
      return { ...base, status: 'ok', rescue: true, absorbed: false, points: { mass: 0, mult: 1, opMult: 1, total: 0 }, ahead: this.lookahead(t) };
    }
    const absorbed = (m.op === 'splice' || m.op === 'swap') && m.letter === this.dose;
    const pts = scoreMutation(t, m.op, this.streak + 1, absorbed);
    return { ...base, status: 'ok', points: pts, absorbed, ahead: this.lookahead(t) };
  }

  /** Planning aid: how many ways the NEXT dose could get into `word` (null on the last dose). */
  lookahead(word) {
    const next = this.queue[this.turn + 1];
    if (!next) return null;
    const used = new Set([...this.used, word]);
    return { next, ways: neighbours(word, this.lex).filter((w) => w.includes(next) && !used.has(w)).length };
  }

  /**
   * Apply a typed word. Returns the judgement; on 'ok' the specimen has mutated.
   * `secondsLeft` on the dose fuse adds a speed bonus (none when omitted, e.g. in autoplay).
   */
  mutate(text, secondsLeft = 0) {
    if (this.over) return { status: 'bad', reason: 'The run is over.' };
    const j = this.judge(text);
    if (j.status !== 'ok') return j;
    const word = text.toLowerCase();
    j.speed = j.rescue ? 0 : this.speedFor(secondsLeft);
    this.levelShift = 0;
    const total = j.points.total + j.speed;
    if (!j.rescue) this.streak += 1; // a rescue keeps the streak where it was
    this.score += total;
    this.lineage.push({ kind: 'mutation', word, from: this.word, op: j.op, index: j.index, letter: j.letter, lost: j.lost, dose: this.dose, points: total, speed: j.speed, mult: j.points.mult, opMult: j.points.opMult, mass: j.points.mass, absorbed: j.absorbed, rescue: !!j.rescue });
    this.used.add(word);
    this.word = word;
    if (!j.rescue) this.clean();
    this.advance();
    return j;
  }

  /** Skip the dose (by choice, or because its fuse burned out): costs a vial and the streak. */
  purge(timeout = false) {
    if (this.over) return;
    this.vials -= 1;
    this.streak = 0;
    this.levelShift = 0;
    if (this.diff.auto) {
      const was = this.level;
      this.level = Math.max(0, this.level - AUTO.purgeDrop);
      this.levelShift = this.level - was;
      this.cleanRun = 0;
    }
    this.lineage.push({ kind: 'purge', word: this.word, dose: this.dose, points: 0, timeout });
    this.advance();
  }

  /** AUTO: every few clean doses in a row raise the lab level (shorter fuse, then longer words). */
  clean() {
    if (!this.diff.auto) return;
    this.cleanRun += 1;
    if (this.cleanRun >= AUTO.cleanToRise && this.level < AUTO.maxLevel) {
      this.level += 1;
      this.levelShift = 1;
      this.cleanRun = 0;
    }
  }

  /** Hint steps this grade allows per dose. */
  get hintCap() { return HINT_CAP[this.diff.hints]; }

  /** The word this turn's hints walk towards (picked once per turn, kept while it stays legal). */
  hintTarget() {
    const options = this.viable();
    if (this.hintWord && options.includes(this.hintWord)) return this.hintWord;
    if (!options.length) return null;
    // Look ahead like the solver: first prefer words the NEXT dose can still get into, then plain dictionary
    // words over inflections, then simple edits over scrambles.
    const bases = this.lex.bases || new Set();
    const ways = new Map(options.map((w) => [w, this.lookahead(w)?.ways ?? 1]));
    const rank = (w) => (this.used.has(w) ? 8 : 0) + (ways.get(w) > 0 ? 0 : 4) + (bases.has(w) ? 0 : 2) + (classify(this.word, w).op === 'scramble' ? 1 : 0);
    this.hintWord = [...options].sort((a, b) => rank(a) - rank(b) || ways.get(b) - ways.get(a) || a.length - b.length || a.localeCompare(b))[0];
    this.hintDeadEnd = ways.get(this.hintWord) === 0;
    this.hintLevel = 0;
    return this.hintWord;
  }

  /** How many hint steps this turn's answer has: the method, then the slot, then the letter. */
  hintSteps(word = this.hintTarget()) {
    if (!word) return 0;
    const op = classify(this.word, word).op;
    return op === 'snip' ? 2 : op === 'scramble' ? word.length : op ? 3 : 0;
  }

  get hintsLeft() { return this.over || !this.hintCap ? 0 : Math.max(0, Math.min(this.hintCap, this.hintSteps()) - (this.hintLevel || 0)); }

  /** Buy the next hint step (each costs HINT_COST): first the method, then where, then the letter itself. */
  hint() {
    if (this.over) return '';
    const pick = this.hintTarget();
    if (!pick || this.hintLevel >= Math.min(this.hintCap, this.hintSteps(pick))) return '';
    const m = classify(this.word, pick);
    if (!m.op) return '';
    this.hintLevel += 1;
    this.hints += 1;
    this.score -= HINT_COST; // hints always cost: the score can go below zero
    const L = this.hintLevel;
    const W = [...this.word.toUpperCase()].map((c) => ({ c }));
    const P = [...pick.toUpperCase()];
    const last = L === this.hintSteps(pick);
    let cells;
    let how;
    // Step 1 never repeats the current word (that reads as "mutate into the same word"): it shows only
    // empty slots for the answer's length, with the method in the text.
    const blanks = P.map(() => ({ c: '' }));
    if (L === 1 && m.op !== 'scramble') {
      cells = blanks;
      how = { splice: 'add one letter', swap: 'swap one letter', snip: 'snip one letter' }[m.op];
    } else if (m.op === 'splice') {
      cells = L === 1 ? W : P.map((c, i) => (i === m.index ? { c: L >= 3 ? c : '?', mark: true } : { c }));
      how = L === 1 ? 'add one letter' : L === 2 ? 'add at the ?' : 'answer shown';
    } else if (m.op === 'swap') {
      cells = W.map((x, i) => (L >= 2 && i === m.index ? { c: L >= 3 ? P[i] : '?', mark: true } : x));
      how = L === 1 ? 'swap one letter' : L === 2 ? 'swap the ?' : 'answer shown';
    } else if (m.op === 'snip') {
      cells = W.map((x, i) => (L >= 2 && i === m.index ? { c: '✕', mark: true } : x));
      how = L === 1 ? 'snip one letter' : 'snip the ✕';
    } else {
      cells = P.map((c, i) => (i < L ? { c, mark: i === L - 1 && L > 1 } : { c: '' }));
      how = L === 1 ? 'scramble it' : last ? 'answer shown' : `${L} letters shown`;
    }
    this.hintText = `Hint ${L}/${Math.min(this.hintCap, this.hintSteps(pick))} · ${how}${this.hintDeadEnd ? ' (the lab will swap the next dose)' : ''}`;
    this.hintShape = cells;
    return this.hintText;
  }

  advance() {
    this.turn += 1;
    this.hintText = '';
    this.hintShape = null;
    this.hintWord = null;
    this.hintLevel = 0;
    this.swapFrom = null;
    this.vialGain = false;
    if (this.vials <= 0 || (!this.diff.endless && this.turn >= this.queue.length)) {
      this.over = true;
      this.note = '';
      return;
    }
    if (this.diff.endless) {
      // No last dose: keep two doses of preview ahead, and hand back a vial every few doses.
      while (this.queue.length < this.turn + 3) this.queue.push(drawLetter(this.rng, this.queue.at(-1)));
      if (this.turn % ENDLESS.regainEvery === 0 && this.vials < this.maxVials) { this.vials += 1; this.vialGain = true; }
    }
    this.reveal(this.turn + 2);
    this.ensureViable();
  }

  /**
   * A dose is drawn when it first appears in the preview (two turns ahead), not at the start of the run.
   * The draw is still random, but it favours letters with at least 3 ways into the current specimen,
   * so previewed doses rarely turn out inert by the time they arrive.
   */
  reveal(i) {
    if (i >= this.queue.length) return;
    // Look where the specimen can actually be when dose i arrives (every word reachable through the doses
    // before it), and pick a letter that leaves most of those words several ways in.
    const front = this.frontier(i).map((w) => neighbours(w, this.lex).filter((x) => !this.used.has(x)));
    if (!front.length) return;
    const fit = (c) => front.filter((ns) => ns.reduce((n, x) => n + x.includes(c), 0) >= 3).length / front.length;
    let best = this.queue[i];
    let bestFit = best === this.queue[i - 1] ? -1 : fit(best);
    for (let k = 0; k < 14 && bestFit < 0.75; k++) {
      const c = drawLetter(this.rng, this.queue[i - 1]);
      const f = fit(c);
      if (f > bestFit) { best = c; bestFit = f; }
    }
    this.queue[i] = best;
  }

  /** A sample (at most 60) of the words the specimen could be just before dose i lands. */
  frontier(i) {
    let words = [this.word];
    for (let t = this.turn; t < i && words.length; t++) {
      const d = this.queue[t];
      const next = new Set();
      for (const w of words) for (const x of neighbours(w, this.lex)) if ((d === WILD || x.includes(d)) && !this.used.has(x)) next.add(x);
      const all = [...next];
      const step = Math.max(1, Math.ceil(all.length / 60));
      words = all.filter((_, k) => k % step === 0);
    }
    return words;
  }

  summary() {
    const muts = this.lineage.filter((l) => l.kind === 'mutation');
    const tally = { splice: 0, swap: 0, snip: 0, scramble: 0 };
    for (const m of muts) tally[m.op]++;
    const longest = this.lineage.reduce((a, l) => (l.word.length > a.length ? l.word : a), '');
    const best = muts.reduce((a, m) => (!a || m.points > a.points ? m : a), null);
    const purges = this.lineage.filter((l) => l.kind === 'purge').length;
    return {
      score: this.score, rank: this.diff.endless ? depthRank(muts.length) : rankFor(this.score),
      survived: !this.diff.endless && this.vials > 0 && !this.deadEnd, deadEnd: !!this.deadEnd, endless: !!this.diff.endless,
      mutations: muts.length, purges, tally, longest, best, vials: this.vials, maxVials: this.maxVials,
      diff: this.diff.id, level: this.level,
    };
  }
}
