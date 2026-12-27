// short-deck.mjs - the recorded games (tests/fixtures/recorded-*.json) were played with cards 1 to 11, hands of 11 (9 at five
// players) and a no-writing cap of 11. The engine reads those numbers from CONSTANTS when a game starts, so a test sets
// them for the length of a replay and puts the real ones back afterwards. The trick logic is the same at either size.

import { CONSTANTS } from '../src/engine/index.js';

const SHORT = { MAX_NUMBER: 11, HAND_SIZE_BY_COUNT: { 2: 11, 3: 11, 4: 11, 5: 9 }, SHRINKING_HAND_CAP: 11 };

export function withShortDeck(run) {
  const real = Object.fromEntries(Object.keys(SHORT).map((k) => [k, CONSTANTS[k]]));
  Object.assign(CONSTANTS, SHORT);
  try { return run(); } finally { Object.assign(CONSTANTS, real); }
}
