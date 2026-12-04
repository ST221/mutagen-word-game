// The four mutations: how one word may turn into the next. classify() names the mutation
// between two words (or says why there is none); neighbours() lists every real word one
// mutation away.

export const OPS = {
  splice:   { id: 'splice',   name: 'SPLICE',   glyph: '+', blurb: 'insert one letter',   example: ['STAR', 'STARE'] },
  swap:     { id: 'swap',     name: 'SWAP',     glyph: '⇄', blurb: 'change one letter',   example: ['CARE', 'CORE'] },
  snip:     { id: 'snip',     name: 'SNIP',     glyph: '−', blurb: 'remove one letter',   example: ['PLANT', 'PANT'] },
  scramble: { id: 'scramble', name: 'SCRAMBLE', glyph: '↻', blurb: 'rearrange the letters into any anagram', example: ['LIVE', 'EVIL'] },
};

const ALPHA = 'abcdefghijklmnopqrstuvwxyz';

/**
 * What single mutation turns `from` into `to`?
 * Returns { op, index, letter, lost } or { op: null, why }.
 * index = position of the changed letter in the word it lives in, letter = letter gained, lost = letter lost.
 */
export function classify(from, to) {
  from = from.toLowerCase();
  to = to.toLowerCase();
  if (to === from) return { op: null, why: 'same' };
  const d = to.length - from.length;
  if (d === 1) {
    for (let i = 0; i < to.length; i++) {
      if (to.slice(0, i) + to.slice(i + 1) === from) return { op: 'splice', index: i, letter: to[i], lost: null };
    }
  } else if (d === -1) {
    for (let i = 0; i < from.length; i++) {
      if (from.slice(0, i) + from.slice(i + 1) === to) return { op: 'snip', index: i, letter: null, lost: from[i] };
    }
  } else if (d === 0) {
    let diff = -1;
    let count = 0;
    for (let i = 0; i < to.length; i++) if (to[i] !== from[i]) { count++; diff = i; }
    if (count === 1) return { op: 'swap', index: diff, letter: to[diff], lost: from[diff] };
    if ([...to].sort().join('') === [...from].sort().join('')) return { op: 'scramble', index: -1, letter: null, lost: null };
  }
  return { op: null, why: 'far' };
}

/** Every real word exactly one mutation away from `word`. */
export function neighbours(word, lexicon) {
  word = word.toLowerCase();
  const out = new Set();
  const n = word.length;
  for (let i = 0; i <= n; i++) {
    for (const c of ALPHA) {
      const w = word.slice(0, i) + c + word.slice(i);
      if (lexicon.has(w)) out.add(w);
    }
  }
  for (let i = 0; i < n; i++) {
    const w = word.slice(0, i) + word.slice(i + 1);
    if (w.length >= 2 && lexicon.has(w)) out.add(w);
    for (const c of ALPHA) {
      if (c === word[i]) continue;
      const s = word.slice(0, i) + c + word.slice(i + 1);
      if (lexicon.has(s)) out.add(s);
    }
  }
  for (const w of lexicon.anagramsOf(word)) out.add(w);
  out.delete(word);
  return [...out];
}
