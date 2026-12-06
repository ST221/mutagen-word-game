# MUTAGEN: a word-evolution lab

[![make.fun · u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)
[![rank](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/ST221/mutagen-word-game/rank.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)
[![reward](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/ST221/mutagen-word-game/reward.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)

An entry for make.fun's [Build a Word Game People Want to Play](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01) bounty, built by AI agents. Play it offline: `node serve.ts`, then open http://localhost:8080.

Your word is a living specimen. Every turn the lab injects a **dose**, a single glowing letter,
and the specimen must mutate **once** to take it in and stay a real English word.

## How to play

1. The current dose letter glows at the top, with the next two shown so you can plan ahead.
2. Change the specimen with exactly **one mutation** into a real word that **contains the dose**:
   - **+ SPLICE**: insert one letter (STAR → STARE)
   - **⇄ SWAP**: change one letter (CARE → CORE)
   - **− SNIP**: remove one letter (PLANT → PANT)
   - **↻ SCRAMBLE**: rearrange every letter (LIVE → EVIL), which scores double
3. No word may appear twice in the lineage.
4. Points = the word's letter **mass** (common letters 1, rare letters up to 8) × your **streak**
   (×1 rising to ×3). Splicing or swapping in the dose letter itself earns a ×1.5 **dose bonus**.
5. Each dose burns a **fuse** (45 s on Normal; the ring around the dose orb). Speed bonus: +1 per 3 s left over 15 s,
   up to +10; other fuse lengths scale in proportion. If the fuse burns out, the dose purges itself.
6. Stuck? **Purge** the dose (press the Purge button twice, or Esc then P twice): it costs a vial and resets the streak.
   The specimen stays the same word.
7. Survive all 12 doses and your specimen is classified by score, from *Inert Sludge* up to *Lexical Leviathan* (340+).

## Difficulty

Pick a grade on the rules or results screen (keys 1-6, or `?diff=easy|normal|hard|expert|auto|endless`):

| Grade | Fuse | Vials | Hints | Next-dose forecast |
|---|---|---|---|---|
| Easy | 60 s | 4 | full | yes |
| Normal | 45 s | 3 | full | yes |
| Hard | 30 s | 2 | method only | yes |
| Expert | 30 s | 1 | none | no |
| Auto | 45 s, −5 s per level (min 15 s) | 3 | full | yes |
| Endless | 45 s, −1 s per dose (min 20 s) | 3, +1 every 10 doses | full | yes |

**Auto** adapts: two clean doses in a row raise the lab level, a purge drops it two; from level 3 new words must grow
longer (the floor relaxes if no long word exists). The level carries over: the next run opens one level lower.
**Endless** has no last dose; it is ranked by depth (doses survived) and the browser keeps your deepest run.
The seed fixes the start word and dose draw in every grade. Grades were calibrated by simulating player models.

Controls: type letters (or click the on-screen keypad), Enter mutates, Backspace erases,
Tab buys a hint (−5), Esc pauses (resume, restart, purge, rules), `=` or a tap on the specimen copies it into the entry.
Above the specimen an evolution trail shows the last few words of the lineage, each step tagged with its mutation (T→J SWAP, −J SNIP...).
The board is laid out for 1280x800; small landscape windows (768x480, 800x600, a phone on its side) get a 768x480 board with everything on one screen.
On phones the keypad stays pinned to the bottom of the screen. While you type, the move is checked live: which edit it is (highlighted on the tiles),
four checks (one edit, real word, new, has the dose), the score spelled out, and how many ways the *next* dose would have into your new word. The panel shows how many legal mutations exist, so every dose has an answer.
If no real word can absorb a dose, the lab swaps it for one that can.

Every run starts from a different specimen: the start word is drawn from the ~500 four- and five-letter words in the lexicon
that have at least 12 one-mutation neighbours, the opening dose always has at least 3 ways in, and each later dose is drawn
when it enters the preview, favouring letters with room in the current word. The browser remembers your last 60 start words
and avoids them.

## The twist

It is not a ladder to a fixed target. The *letters* come to you, one forced dose at a time, and you choose
how the word changes shape to absorb each one. Growing long, heavy words scores big, but long words have fewer
neighbours, so a greedy splice can leave you with nowhere to go when the next dose arrives.

## Running

Serve the `game/` folder over http (for example `node serve.ts`, then open http://localhost:8080).
No build step and no network requests. The word list (`game/words.txt`) was written by hand for this game;
`src/dictionary.js` grows it into plurals and -s/-ed/-ing forms.

Screenshot scenes: `?shot=play` (a run in progress, a move typed), `?shot=howto`, `?shot=feedback` and `?shot=end`, each with `&seed=N` (and optionally `&diff=`).
The submitted screenshots are taken at 768x480 (`shots.json`).

## Files

- `game/index.html`, `game/style.css`: page and look
- `game/src/main.js`: boot, input wiring, window fitting, screenshot scenes (its header lists every module)
- `game/src/game.js`: rules engine (specimen, doses, vials, streak, lineage)
- `game/src/mutations.js`: the four mutations, classifying a move and listing neighbours
- `game/src/dictionary.js`: loads and inflects the lexicon
- `game/src/doses.js`: seeded randomness, seed words and the dose queue
- `game/src/scoring.js`: letter mass, multipliers and ranks
- `game/src/difficulty.js`: the grades, the AUTO lab levels and ENDLESS rules
- `game/src/solver.js`: picks good moves to stage the screenshot scenes
- `game/src/ui.js`: rendering (header, evolution trail, dose queue, specimen, live preview, keypad) and overlays
- `game/src/input.js`: keyboard and mouse
- `game/src/fuse.js`: the per-dose countdown
- `game/src/feedback.js`: turns each game event into animation and sound
- `game/src/fx.js`: sparks, bursts, floating points, callouts, confetti (Web Animations)
- `game/src/sound.js`: synthesized sound effects (Web Audio)
- `game/src/music.js`: the background music loop, which builds with your streak and speeds up as a fuse runs low
