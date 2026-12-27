// game-support.mjs - what the shared tests (tests/kit/*.mjs) need to know about this game and the browser must never
// load. Game-owned; imported only by tests.

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { conservation as gameConservation } from './lib.mjs';

/** Node suites of this game's own, run after the shared ones (names under tests/). */
export const NODE_SUITES = ['rules.mjs', 'conformance.mjs', 'controller-game.mjs', 'bots.mjs', 'sim-check.mjs', 'ui-game.mjs', 'stats-game.mjs'];
/** The subset that needs only the engine and bots (run-all --engine). */
export const ENGINE_SUITES = ['rules.mjs', 'conformance.mjs', 'bots.mjs', 'sim-check.mjs'];

/** The game's own browser suites, run by the shared browser suites when they have finished. */
export const GAME_BROWSER_SUITES = { ui: ['ui-game-browser.mjs'], stats: ['stats-game-browser.mjs'], qa: ['qa/qa-game.mjs'] };

/** Every card must be in exactly one place: returns { ok, problem }. */
export const conservation = gameConservation;

/** An unwanted line never holds more than the line limit. */
export function invariants(state) {
  const over = state.lines.findIndex((l) => l.length > state.params.lineLimit);
  return over >= 0 ? `seat ${over} has ${state.lines[over].length} cards on a line of ${state.params.lineLimit}` : null;
}

/** Cards that the viewer at `seat` must never see: other hands, the set-aside cards and other seats' hidden first presents. */
export function hiddenCards(state, seat) {
  return [
    ...state.hands.flatMap((h, s) => (s === seat ? [] : h)),
    ...state.setAside,
    ...(state.pending ? state.pending.filter((c, s) => c !== null && s !== seat) : []),
  ];
}

/** The table model's equality, ignoring the fields that exist only while a frame is on screen. */
export { sameBoard } from '../src/ui/board.js';

/** The view-model holds the live state, so it is not scanned for hidden cards (the markup is). */
export const VM_IS_PUBLIC = false;

// The counts of the rules, written out here (never read from the engine or from the state being checked). `rules` is the
// whole rules object; without it the game is the standard one, which is all the page plays. Three switches change them:
//   HAND_SIZE ten       ten cards each at every player count
//   FIRST_PRESENT top   the first card dealt to each seat is laid down before anyone plays, so a hand starts one card short
//   FORMAT shrinking    regifted cards stay out of the deck: each hand deals as many as the rest allows, up to 12 (10 with
//                       ten-card hands), and the game ends when 4 each cannot be dealt
const deckOf = (n, rules) => (n === 3 && rules.DECK_3P === 'drop_purple' ? 48 : 60);
const capOf = (rules) => (rules.HAND_SIZE === 'ten' ? 10 : 12);
const takenFirst = (rules) => (rules.FIRST_PRESENT === 'top' ? 1 : 0);

/**
 * Cards each seat holds at the first decision of a hand. Only the no-writing format needs `state`: the cards regifted so
 * far (the piles) are what is no longer in the deck. Without a state it is the game's first hand.
 */
export function handSize(n, rules = {}, state = null) {
  if (rules.FORMAT === 'shrinking') {
    const out = state ? state.piles.reduce((a, pile) => a + pile.length, 0) : 0;
    return Math.min(capOf(rules), Math.floor((deckOf(n, rules) - out) / n)) - takenFirst(rules);
  }
  const standard = n === 5 ? 11 : 12;
  return (rules.HAND_SIZE === 'ten' ? 10 : standard) - takenFirst(rules);
}

/** Hands in a whole game: everyone deals once, twice each with two players. */
export const dealsPerGame = (n) => (n === 2 ? 4 : n);

/**
 * The fewest and most hands of a whole game. Fixed when scores are written down. With no writing: fewest when every hand
 * regifts all it can (all the cards dealt but one winning card a trick), most when each regifts only one (the winner of
 * the first trick has their first present on their line, so a hand always regifts at least one).
 */
export function dealsRange(n, rules = {}) {
  if (rules.FORMAT !== 'shrinking') return [dealsPerGame(n), dealsPerGame(n)];
  let left = deckOf(n, rules);
  let fewest = 0;
  while (Math.floor(left / n) >= 4) {
    const h = Math.min(capOf(rules), Math.floor(left / n));
    left -= n * h - (h - 1);
    fewest++;
  }
  return [fewest, deckOf(n, rules) - 4 * n + 1];
}

/** The smoke harness: games per run and a livelock cap (a 5-player game is under 300 decisions, a 2-player game about 100). */
export const SMOKE = { games: 1000, maxActions: 600, combos: [] };

/** The page offers no Playtest switches, so the shared tests flip none; tests/rules.mjs and tests/controller-game.mjs play them. */
export const SWITCH = null;

/** What the log says when the lone human acts. */
export const YOU_PATTERN = /^You (win|lead|play)/;

/** A card id that is outside the deck (the shared tests play it and expect a refusal). */
export const NEVER_LEGAL = 'red-0';

/** A human decision other than "play a card": none. The first present is a card click. */
export const humanStepNode = null;
export const humanStep = null;

/**
 * The stored names, as LITERALS (never read from the port: a test that reads the port cannot catch a moved key). Once the
 * game is public they never change, or its players lose their saved results.
 */
export const STORED_NAMES = {
  storeKey: 'regifted-stats-v1',
  archiveKey: 'regifted-bugreports-v1',
  exportPrefix: 'regifted',
  reportIdPrefix: 'regifted',
  analyticsName: 'regifted',
};

// ---------- the publication sweep (tests/kit/qa/sweep.mjs) ----------
// Words that must never be published are listed outside this repository, so that it does not hold them either. The list
// is found beside the checkout, or through REGIFTED_SWEEP_WORDS (which sweep-plant.mjs's scratch copy inherits from
// here). A copy of the game without the list has nothing to check those words against, and says so.

const w = (...parts) => parts.join('');
const LIST = process.env.REGIFTED_SWEEP_WORDS || fileURLToPath(new URL(w('../../web-game-', 'docs/sweep-words.json'), import.meta.url));
const found = fs.existsSync(LIST);
if (found) process.env.REGIFTED_SWEEP_WORDS = LIST;
const list = found ? JSON.parse(fs.readFileSync(LIST, 'utf8')) : { titles: [], words: [], plants: [], fileNamePlants: [] };
const running = path.basename(process.argv[1] || '');
if (!found && /^sweep(-plant)?\.mjs$/.test(running)) console.log('sweep: the private word list is not beside this copy, so its word rules are off.');

/** The sweep searches file contents; this searches the names of the files that would be published, when the sweep runs. */
function checkFileNames(root) {
  const git = (...a) => execFileSync('git', a, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).split('\n').filter(Boolean);
  const walk = (dir) => fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((e) => {
    const rel = dir ? `${dir}/${e.name}` : e.name;
    if (!e.isDirectory()) return [rel];
    return ['.git', 'node_modules'].includes(e.name) || rel === 'tests/tmp' ? [] : walk(rel);
  });
  let files;
  try {
    if (path.resolve(git('rev-parse', '--show-toplevel')[0]).toLowerCase() !== root.toLowerCase()) throw new Error('not a checkout of its own');
    files = [...new Set([...git('ls-files'), ...git('ls-files', '-o', '--exclude-standard')])].filter((f) => fs.existsSync(path.join(root, f)));
  } catch {
    files = walk('');
  }
  const rules = [...list.titles, ...list.words].map((r) => new RegExp(r, 'i'));
  const bad = files.filter((f) => rules.some((re) => re.test(f) || re.test(f.replace(/[/_.-]+/g, ' '))));
  if (!bad.length) return;
  for (const f of bad) console.log(`  ${f}  [old-title] a word that must not be published, in a file name`);
  console.log('\nsweep: FAILED (file names)');
  process.exit(1);
}

if (running === 'sweep.mjs') {
  const arg = process.argv.find((a) => a.startsWith('--root='));
  checkFileNames(path.resolve(arg ? arg.slice(7) : fileURLToPath(new URL('..', import.meta.url))));
}

const append = (file, text) => ({ file, apply: (t) => `${t}\n${text}\n` });
const KIT_FILES = '^((src|tests)/kit/|kit\\.css$)';

/** This game's side of the publication sweep. */
export const SWEEP = {
  internalDocs: [w('regifted-web-', 'game'), w('sweep-', 'words'), w('logic-', 'proof')],
  // The font licence must carry each family's copyright line as its authors wrote it, and one of them holds an address.
  skipPaths: [{ rule: 'email', path: '^assets/fonts/licence\\.txt$' }],
  oldTitles: list.titles,
  retiredWords: list.words.map((word) => ({ word, skipPath: KIT_FILES })),
  taskLabels: ['\\bQ[0-9]{1,2}\\b'],
  plants: [
    { name: 'a question number', rule: 'task-label', ...append('src/ui/text.js', w('// see Q', '7')) },
    ...list.plants.map((p) => ({ name: p.name, rule: p.rule, ...append(p.file, p.text) })),
    ...list.fileNamePlants.map((file, i) => ({ name: `a forbidden word in a file name (${i + 1})`, rule: 'old-title', make: () => ({ file, data: '// nothing\n' }) })),
  ],
};
