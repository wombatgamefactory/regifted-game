// describe.js - plain-English text for actions and events (log lines, button labels).
//
// Pure: takes data, returns strings. `names` is an optional per-seat label array supplied by
// the UI (e.g. ['You', 'Jean', 'Easy bot']); without it seats are 'Seat 1', 'Seat 2', ...

import { COLOUR_NAMES } from './rules.js';
import { cardName, listCardNames } from './cards.js';

export function seatName(seat, names) {
  return names && names[seat] ? names[seat] : `Seat ${seat + 1}`;
}

/** 'wins' -> 'win' when the subject is "You". */
function verb(subject, v) {
  if (!/^You\b/.test(subject)) return v;
  if (v === 'has') return 'have';
  return v.replace(/s$/, ''); // every verb used here takes a plain -s
}

function possessive(subject) {
  return /^You$/.test(subject) ? 'your' : `${subject}'s`;
}

function plural(k, one, many) {
  return `${k} ${k === 1 ? one : many}`;
}

export function describeAction(action) {
  if (!action) return '';
  if (action.type === 'present') return `Lay ${cardName(action.card)} as your first present`;
  if (action.type === 'play') return `Play ${cardName(action.card)}`;
  return JSON.stringify(action);
}

/**
 * One log line per event, or null for events not worth a line.
 * @param {object} ev
 * @param {string[]} [names]
 */
export function describeEvent(ev, names) {
  const who = (s) => seatName(s, names);
  switch (ev.type) {
    case 'game-started':
      return `New game for ${ev.players} players${ev.rulesCode === 'std' ? '' : ` (playtest rules: ${ev.rulesCode})`}.`;
    case 'hand-started': {
      const d = who(ev.dealer);
      const l = who(ev.leader);
      const of = ev.handsPerGame ? ` of ${ev.handsPerGame}` : '';
      return `Hand ${ev.handNo + 1}${of}: ${d} ${verb(d, 'deals')} ${ev.handSize} cards each; ${l} ${verb(l, 'leads')} first.`;
    }
    case 'present-chosen':
      return null; // secret and frequent; the reveal is logged
    case 'presents-revealed': {
      const parts = ev.presents.map((c, s) => `${possessive(who(s))} ${cardName(c)}`);
      return `First presents${ev.auto ? ' (first card dealt)' : ''}: ${parts.join(', ')}.`;
    }
    case 'card-played': {
      const s = who(ev.seat);
      if (ev.asLeader) return `${s} ${verb(s, 'leads')} ${cardName(ev.card)}.`;
      if (ev.trump) return `${s} ${verb(s, 'trumps')} with ${cardName(ev.card)}.`;
      return `${s} ${verb(s, 'plays')} ${cardName(ev.card)}.`;
    }
    case 'trick-won': {
      const s = who(ev.winner);
      const how = ev.byTrump ? ` (${possessive(s)} trump is ${COLOUR_NAMES[ev.trumpColour]})` : '';
      const bank = ev.bankSize ? `regifts ${plural(ev.bankSize, 'card', 'cards')}${ev.bonus ? ` plus a Christmas bonus of ${ev.bonus}` : ''}` : 'regifts nothing';
      const tie = ev.tie ? ' Equal trumps, so play order decides.' : '';
      const charity = ev.charity.length ? ` Sent to the charity shop: ${ev.charity.map((k) => `${possessive(who(k.seat))} ${cardName(k.card)}`).join(', ')}.` : '';
      return `${s} ${verb(s, 'wins')} trick ${ev.trickNo} with ${cardName(ev.card)}${how} and ${verb(s, bank.split(' ')[0])}${bank.slice(bank.indexOf(' '))}.${tie}${charity}`;
    }
    case 'hand-ended': {
      const scores = ev.scores.map((x, s) => `${who(s)} ${x}`).join(', ');
      const lostSeats = ev.lost.map((l, s) => (l.length ? `${possessive(who(s))} ${listCardNames(l)}` : null)).filter(Boolean);
      const lost = lostSeats.length ? ` Stuck with it: ${lostSeats.join('; ')}.` : '';
      return `Hand ${ev.handNo + 1} over. Scores: ${scores}.${lost}`;
    }
    case 'game-over': {
      const names2 = ev.winners.map(who);
      const tbName = ev.tiebreak === 'colours' ? 'most different presents' : 'fewest cards stuck';
      const tbWhy = ev.tiebreak === 'colours' ? 'with more different presents regifted' : 'stuck with fewer cards';
      const tbVal = (seat) => (ev.tiebreak === 'colours' ? ev.colourCounts[seat] : ev.leftCounts[seat]);
      if (ev.shared) return `Shared win: ${names2.join(' and ')} on ${ev.winningScore}${ev.tiebreakUsed ? `, level scores split by ${tbName} (${tbVal(ev.winners[0])} each)` : ''}.`;
      const w = names2[0];
      if (ev.tiebreakUsed) {
        const others = ev.tiedOnTotal.filter((s) => s !== ev.winners[0]).map(tbVal);
        return `${w} ${verb(w, 'wins')} on ${ev.winningScore}: level on points, but ${tbWhy} (${tbVal(ev.winners[0])} against ${others.join(', ')}).`;
      }
      return `${w} ${verb(w, 'wins')} with ${plural(ev.winningScore, 'point', 'points')}, ${ev.margin} ahead.`;
    }
    default:
      return null;
  }
}
