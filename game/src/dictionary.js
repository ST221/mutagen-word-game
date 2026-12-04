// The lexicon: loads words.txt (hand-written for this game) and grows each base word into the
// forms players naturally type: plurals, -s, -ed and -ing, following ordinary English spelling.

const MIN_LEN = 2;
const MAX_LEN = 9;

const isVowel = (c) => 'aeiou'.includes(c);

/** cat -> cats, box -> boxes, city -> cities */
export function pluralOf(w) {
  if (/(^|[^aeiou])[aeiou]z$/.test(w) || /^qu[aeiou]z$/.test(w)) return w + 'zes'; // quiz -> quizzes, fez -> fezzes
  if (/(s|x|z|ch|sh)$/.test(w)) return w + 'es';
  if (/[^aeiou]y$/.test(w)) return w.slice(0, -1) + 'ies';
  return w + 's';
}

// Two-syllable verbs stressed on the last syllable also double the final consonant (prefer -> preferred).
// Spelling can't see stress, so they are listed.
const DOUBLE_FINAL = new Set(['prefer', 'refer', 'occur', 'admit', 'commit', 'permit', 'submit', 'omit', 'regret', 'control', 'compel', 'equip', 'transfer']);

/** One-vowel words ending vowel+consonant double it: stop -> stopped, quiz -> quizzed (qu counts as a consonant). */
function doubles(w) {
  if (DOUBLE_FINAL.has(w)) return true;
  const core = w.startsWith('qu') ? 'q' + w.slice(2) : w;
  return /^[^aeiou]*[aeiou][^aeiouwxy]$/.test(core);
}

export function pastOf(w) {
  if (w.endsWith('e')) return w + 'd';
  if (/[^aeiou]y$/.test(w)) return w.slice(0, -1) + 'ied';
  if (doubles(w)) return w + w.at(-1) + 'ed';
  return w + 'ed';
}

export function gerundOf(w) {
  if (/(ee|ye|oe)$/.test(w)) return w + 'ing'; // see -> seeing, dye -> dyeing, hoe -> hoeing
  if (w.endsWith('e') && w.length > 2) return w.slice(0, -1) + 'ing';
  if (doubles(w)) return w + w.at(-1) + 'ing';
  return w + 'ing';
}

/** Build the lexicon object from the text of words.txt. */
export function buildLexicon(text) {
  const words = new Set();
  const bases = new Set(); // words exactly as written in words.txt (before inflection)
  let section = 'plain';
  const add = (w) => {
    if (w.length >= MIN_LEN && w.length <= MAX_LEN && /^[a-z]+$/.test(w)) words.add(w);
  };
  for (const raw of text.split('\n')) {
    const line = raw.trim().toLowerCase();
    if (!line || line.startsWith('#')) continue;
    const m = line.match(/^\[(\w+)\]$/);
    if (m) { section = m[1]; continue; }
    for (const w of line.split(/\s+/)) {
      add(w);
      if (/^[a-z]+$/.test(w)) bases.add(w);
      if (section === 'noun' || section === 'verb') add(pluralOf(w));
      if (section === 'verb') { add(pastOf(w)); add(gerundOf(w)); }
    }
  }
  // Anagram index: sorted letters -> words, used by the SCRAMBLE mutation.
  const anagrams = new Map();
  for (const w of words) {
    const key = sortKey(w);
    if (!anagrams.has(key)) anagrams.set(key, []);
    anagrams.get(key).push(w);
  }
  return {
    size: words.size,
    has: (w) => words.has(String(w).toLowerCase()),
    anagramsOf: (w) => (anagrams.get(sortKey(w)) || []).filter((x) => x !== w),
    words,
    bases,
  };
}

export function sortKey(w) {
  return [...w].sort().join('');
}

/** Fetch words.txt next to index.html (no network beyond the game's own folder). */
export async function loadLexicon(url = 'words.txt') {
  const res = await fetch(url);
  if (!res.ok) throw new Error('could not load the lexicon');
  return buildLexicon(await res.text());
}
