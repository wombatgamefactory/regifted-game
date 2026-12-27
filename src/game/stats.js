// stats.js - this game's stats spec (the port's `stats`): the stored record's own fields, the CSV columns, the "By rules"
// table and the sentence about level scores. The kit writes the record's head (v, id, date, players, seed, rules,
// rules_code, seats) and tail (seconds), the seat columns, the common tables, the store and the exports.
//
// Once the game is public the record's key order and the CSV header stay as they are: a changed one would split every
// player's saved results.

import { resultFields, RESULT_COLUMNS, scoresCell, joinCell } from '../kit/stats-fields.js';
import { STATS_LEVEL_TITLE, STATS_LEVEL_RULE, STATS_LEVEL_DECIDED } from './words.js';

const regiftCell = (k) => (r) => (r.regift_sizes || [])[k];
// the shared columns, with level scores called "level": "tie" is one of the five presents
const resultColumns = RESULT_COLUMNS.map(([name, cell]) => [name === 'tied_on_total' ? 'level_on_total' : name, cell]);

export const stats = {
  keys: { scores: 'hand_scores', deals: 'hands' },

  recordFields(state, result) {
    const m = state.measures;
    return {
      hand_scores: state.handLog.map((h) => [...h.scores]),
      totals: [...result.totals],
      ...resultFields(result, 'colours'),
      hands: state.handLog.length,
      tricks: m.tricks,
      trump_tricks: m.trumpTricks,
      regift_sizes: [...m.regiftSizes],
      stuck_cards: [...m.leftover],
      charity_cards: [...m.toCharity],
    };
  },

  csvColumns: [
    ['hands', (r) => r.hands],
    ['hand_scores', (r) => scoresCell(r.hand_scores)],
    ['totals', (r) => joinCell(r.totals)],
    ...resultColumns,
    ['tricks', (r) => r.tricks],
    ['trump_tricks', (r) => r.trump_tricks],
    ['regift_0', regiftCell(0)],
    ['regift_1', regiftCell(1)],
    ['regift_2', regiftCell(2)],
    ['regift_3', regiftCell(3)],
    ['stuck', (r) => joinCell(r.stuck_cards)],
    ['charity_shop', (r) => joinCell(r.charity_cards)],
  ],

  columns: {
    rules: [['Rules', (r, h) => h.esc(h.codeLabel(r.code))], ['Games', (r) => r.games], ['Avg score per hand', (r, h) => h.per(r.scoreSum, r.seatDeals)],
      ['Avg margin', (r, h) => h.per(r.marginSum, r.games)], ['Level on top', (r, h) => h.pct(r.tied, r.games)],
      [STATS_LEVEL_DECIDED, (r, h) => h.pct(r.tiebreak, r.games)], ['Shared win', (r, h) => h.pct(r.shared, r.games)]],
  },

  tiebreak: { title: STATS_LEVEL_TITLE, rule: STATS_LEVEL_RULE, decided: STATS_LEVEL_DECIDED },
};
