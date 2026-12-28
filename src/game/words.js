// words.js - the words of this game's theme: every word the player reads that belongs to Regifted (its name, the presents,
// the unwanted line, the charity shop and so on) comes from this file. The code around it (src/ui/) decides WHICH sentence
// to show; what it says is written here. Words any card game would use (Total, Dealer, Your turn) stay where they are
// drawn.
//
// A colour is named by its present ("Socks 7", "your trump is Jumper"). Some presents read as singular and some as plural,
// so no sentence here may make a present's name the subject of a verb.
//
// Not here, on purpose:
//   * the sentences of the rules engine (src/engine/: the log lines and why a card may not be played);
//   * the static page (index.html), the README and the art files;
//   * the five stored names, which are literals in src/game/port.js.
//
// Pure: strings and functions of data, no DOM, so it runs in Node and in the bot Worker.

// The present names and card names are the engine's: one source, read through here.
import { COLOUR_NAMES, cardName, listCardNames } from '../engine/index.js';

export { COLOUR_NAMES, cardName, listCardNames };

// ---------- the game ----------

export const GAME_NAME = 'Regifted';
export const GAME_SLUG = 'regifted';
export const PUBLISH_URL = 'https://www.wombatgamefactory.com/regifted-game/';
export const RULEBOOK_URL = 'rules/regifted-rule-book-v5.pdf';
export const FOOTER = '© 2026 Dean Morris. All rights reserved. · Rule book v5';
/** The tag line: the first line under the title art, and at the top of the final result. */
export const TAGLINE = 'Every bad present is a future weapon.';
export const SUB_LINE = 'A Christmas trick-taking game. Every trick you lose leaves you holding an unwanted present, and your oldest one is your own personal trump. Win a trick and you regift the lot for points.';
export const HERO_ALT = 'Regifted: striped socks, a reindeer jumper, a fruitcake, a snow globe with a robin on it and a novelty tie, unwrapped under the Christmas tree.';
/** The at-a-glance strip: players, time, age. */
export const AT_A_GLANCE = { players: '2-5', minutes: '30-40', ages: '10+' };

/** The colour of each present's cards, and the present's full name: How to play gives the two side by side. */
export const PRESENTS = {
  red: { colour: 'Red', present: 'Woolly Socks' },
  gold: { colour: 'Gold', present: 'Fruitcake' },
  green: { colour: 'Green', present: 'Christmas Jumper' },
  blue: { colour: 'Blue', present: 'Snow Globe' },
  purple: { colour: 'Purple', present: 'Novelty Tie' },
};

// ---------- small grammar ----------

export const isYou = (name) => name === 'You' || name === 'you';
/** 'Charles' -> "Charles's", 'You' -> 'your'. */
export const poss = (name) => (isYou(name) ? 'your' : `${name}'s`);
const capital = (s) => `${s.charAt(0).toUpperCase()}${s.slice(1)}`;
/** Third-person verb to the form that agrees with the name ('wins' -> 'win' for You). */
export const verb = (name, third, second) => (isYou(name) ? (second || third.replace(/s$/, '')) : third);
export const plural = (k, one, many) => `${k} ${k === 1 ? one : many}`;
const suit = (c) => COLOUR_NAMES[c];

/** "Socks", "Socks and Tie", "Socks, Jumper and Tie"; 'no presents' for none. */
export function colourList(colours) {
  const names = colours.map(suit);
  if (names.length <= 1) return names.join('') || 'no presents';
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

// ---------- the seats and their unwanted lines ----------

export const lines = {
  trumpTag: (colour) => `Trump: ${suit(colour)}`,
  facedown: 'First present chosen, face down',
  choosing: 'Choosing a first present',
  none: 'No unwanted presents',
  label: (cards, trump) => `Unwanted line, oldest first: ${cards.map(cardName).join(', ')}. Trump: ${suit(trump)}. A win now regifts ${plural(cards.length, 'card', 'cards')}.`,
  emptyLabel: 'The unwanted line is empty. No trump.',
};

export const seat = {
  trumpTitle: (name, colour) => `${capital(poss(name))} trump is ${suit(colour)}: the oldest unwanted present, on the left of the line`,
  noTrumpFirstPresent: 'Trumps are set once the first presents are turned over',
  noTrump: (name) => `${name} ${isYou(name) ? 'have' : 'has'} no unwanted presents, so no trump`,
  regiftLabel: 'A win regifts',
  regiftTitle: (name, count, bonus) => (count
    ? `${name} would regift ${plural(count, 'card', 'cards')} by winning a trick now: the whole unwanted line goes on the regifted pile${bonus ? `, with a Christmas bonus of ${bonus}` : ''}`
    : `${name} would regift nothing by winning a trick now: the unwanted line is empty`),
  pileTitle: (thisHandOnly) => `Regifted pile: cards regifted ${thisHandOnly ? 'this hand' : 'so far'} (Christmas bonuses are in the total)`,
  pileWords: 'regifted',
};

// ---------- the status line and the centre of the table ----------

export const table = {
  firstPresent: 'first present',
  firstPresentTitle: 'First present',
  firstPresentMessage: 'Everyone lays one card face down. They are turned over together.',
  chosenList: 'Who has chosen',
  led: (colour) => `${suit(colour)} led`,
  marks: { led: 'led', trump: 'trump', wins: 'wins' },
  nextLead: (name) => `${name} ${verb(name, 'leads')} the next trick.`,
  charityCount: (n) => `The charity shop: ${n}`,
  charityNote: (n) => `Everything sent to the charity shop this hand (${n}): winning cards, cards pushed off full unwanted lines and cards anyone was stuck with. Everyone saw them, so you may look.`,
  charityNone: 'Nothing has gone to the charity shop yet.',
};

// ---------- the hand ----------

export const hand = {
  waitTitle: (card) => `${cardName(card)}: wait for your turn`,
  playTitle: (card, first) => `${first ? 'Lay down' : 'Play'} ${cardName(card)}`,
  wouldWin: ' (would win the trick as it stands)',
  wouldNot: ' (would not win)',
  group: 'Your hand, sorted by present',
  sorted: 'sorted by present',
  chooseFirstPresent: (who) => `${who}: choose your first present`,
  hidden: 'Hands are hidden',
  legendFollow: (win, lose) => `${win} would win the trick as it stands; ${lose} would not. Dimmed cards cannot be played: hover or tap one to see why.`,
  legendLead: 'You lead: any card may be played. Dimmed cards cannot be played.',
};

// ---------- the scores, the end of a hand, the end of the game ----------

export const pad = {
  title: 'Scores',
  stuck: 'Stuck',
  stuckTitle: 'Stuck: cards left in the unwanted line at the ends of hands. Level scores go to the fewest.',
};

export const handEnd = {
  title: (no, of) => `Hand ${no}${of ? ` of ${of}` : ''} is over`,
  lead: (bonus, stuckCounts) => `Everyone scores the cards they regifted this hand${bonus ? `, plus ${bonus} for each Christmas bonus` : ''}. Presents you are stuck with score nothing${stuckCounts ? ' and count against you if scores are level' : ''}. No receipts.`,
  columns: ['Player', 'Scored', 'Stuck with', 'Total'],
  bonus: (n) => `(incl. +${n} bonus)`,
  penalty: (n) => `(${n} off for being stuck)`,
  none: 'nothing',
};

export const gameEnd = {
  line: 'Same time next Christmas?',
  coloursTitle: 'Different presents regifted over the game',
  colourCount: (n) => plural(n, 'kind of present', 'kinds of present'),
  stuckCount: (n) => `${n} stuck`,
};

/** One-line summary of a hand for the log. */
export function handEndText(ev, names) {
  const scores = ev.scores.map((x, s) => `${names[s]} (${x})`).join(', '); // in brackets: names may end in a number
  return `Hand ${ev.handNo + 1} scores: ${scores}.`;
}

/**
 * One plain-English line for a finished trick, e.g.
 * "Jean led Snow Globe 7; Alan trumped with Fruitcake 4 (Alan's trump is Fruitcake) and wins, regifting 3 cards;
 * Loretta followed with Snow Globe 2."
 * @param {{ledColour:string, plays:{seat:number, card:string, trump:boolean}[]}} trick
 * @param {object} ev  the trick-won event
 */
export function trickSentence(trick, ev, names) {
  const led = trick.ledColour;
  const colourOf = (card) => card.slice(0, card.indexOf('-'));
  const parts = trick.plays.map((p, i) => {
    const who = i && isYou(names[p.seat]) ? 'you' : names[p.seat]; // "you" keeps its small letter inside the sentence
    const win = p.seat === ev.winner;
    let clause;
    if (i === 0) clause = `${who} ${verb(who, 'led')} ${cardName(p.card)}`;
    else if (p.trump) clause = `${who} ${verb(who, 'trumped')} with ${cardName(p.card)} (${poss(who)} trump is ${suit(colourOf(p.card))})`;
    else if (colourOf(p.card) === led) clause = `${who} ${verb(who, 'followed')} with ${cardName(p.card)}`;
    else clause = `${who} had no ${suit(led)} and ${verb(who, 'threw')} ${cardName(p.card)}`;
    if (win) clause += ` and ${verb(who, 'wins')}, ${ev.bankSize ? `regifting ${plural(ev.bankSize, 'card', 'cards')}${ev.bonus ? ` with a Christmas bonus of ${ev.bonus}` : ''}` : 'regifting nothing'}`;
    return clause;
  });
  let s = `${parts.join('; ')}.`;
  if (ev.tie) s += ' Equal trumps, so play order decides.';
  if (ev.charity.length) s += ` Sent to the charity shop: ${ev.charity.map((k) => `${poss(names[k.seat])} ${cardName(k.card)}`).join(', ')}.`;
  return s;
}

/** The short banner under the trick: "Alan wins with Fruitcake 4 (trump) and regifts 3 cards". */
export function winnerBanner(banner, names) {
  const who = names[banner.winner];
  const what = banner.bankSize ? `${plural(banner.bankSize, 'card', 'cards')}${banner.bonus ? ` +${banner.bonus} bonus` : ''}` : 'nothing';
  const how = banner.byTrump ? ' (trump)' : '';
  return `${who} ${verb(who, 'wins')} with ${cardName(banner.card)}${how} and ${verb(who, 'regifts')} ${what}`;
}

// ---------- the prompt and the status line ----------

export const prompt = {
  firstPresent: 'Choose a card to lay down as your first present. Everyone chooses in secret and the cards are turned over together. It sets your first trump.',
  lead: 'You lead. Play any card: everyone else must follow it if they can.',
  onlyOfColour: (led, card) => `The lead is ${suit(led)}. ${cardName(card)} is your only ${suit(led)} card, so it is the only card you can play.`,
  lastCard: (led, card) => `The lead is ${suit(led)}. ${cardName(card)} is your last card, so you play it.`,
  mustFollow: (led) => `The lead is ${suit(led)}. You hold ${suit(led)}, so you must follow.`,
  trumpIsLed: (led, trump) => `The lead is ${suit(led)} and you have no ${suit(led)}. Play anything; your trump is also ${suit(trump)}, so you cannot trump this trick.`,
  mayTrump: (led, trump) => `The lead is ${suit(led)} and you have no ${suit(led)}. Play anything; your trump is ${suit(trump)}, so a ${suit(trump)} card can win.`,
  noTrump: (led) => `The lead is ${suit(led)} and you have no ${suit(led)}. Play anything; you have no trump, so you cannot win this trick.`,
};

export const waiting = {
  over: 'Game over.',
  choosing: (who) => `${who} ${isYou(who) ? 'are' : 'is'} choosing a first present.`,
  turn: (who, bot) => `${who} ${isYou(who) ? 'are' : 'is'} ${bot ? 'thinking' : 'to play'}.`,
};

// ---------- hover / tap hints ----------

export const hint = {
  firstPresent: (card, colour) => `${cardName(card)} would be your first present: your trump would be ${suit(colour)}.`,
  lead: (card, colour) => `${cardName(card)}: you would lead ${suit(colour)}. Everyone else must follow if they can.`,
  trumpNote: (card) => ` ${cardName(card)} is a trump for you, so it beats the led colour.`,
  regift: (size, bonus) => (size ? `regift ${plural(size, 'card', 'cards')}${bonus ? ` with a Christmas bonus of ${bonus}` : ''}` : 'regift nothing (your unwanted line is empty)'),
  winsFinal: (card, what) => `${cardName(card)} wins the trick, and you ${what}.`,
  winsSoFar: (card, remaining, what) => `${cardName(card)} would win the trick as it stands; ${remaining} still to play. If it holds, you ${what}.`,
  loses: (card, winner, winnerCard) => `${cardName(card)} loses: ${winner} ${verb(winner, 'wins')} with ${cardName(winnerCard)}. It would be yours to keep.`,
  behind: (card, winner, winnerCard, remaining) => `${cardName(card)} would not win as it stands (${winner} ${isYou(winner) ? 'are' : 'is'} ahead with ${cardName(winnerCard)}; ${remaining} still to play).`,
  pushesOut: (card) => `Your unwanted line is full, so ${cardName(card)} would go to the charity shop.`,
};

// ---------- level scores ----------

export const tiebreak = {
  join: (items) => (items.length === 1 ? items[0] : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`),
  head: (who, score) => `${who} are level on ${score}.`,
  colours: (list) => `Kinds of present regifted: ${list}.`,
  stuck: (list) => `Cards stuck over the game: ${list}.`,
  shared: 'The win is shared.',
  stillShared: 'Still level, so the win is shared.',
  ruleColours: 'Most different presents regifted wins.',
  ruleStuck: 'Fewest cards stuck wins.',
  decided: (head, rule, counts, who, winners) => `${head} ${rule} ${counts} ${who} ${winners.length > 1 ? 'share the win' : (isYou(winners[0]) ? 'win' : 'wins')}.`,
};

/** The stats screen's heading and sentence about level scores (never "tie": that is a present), and the label of the count beside them. */
export const STATS_LEVEL_TITLE = 'Level scores';
export const STATS_LEVEL_RULE = 'When players are level on the top total, the one stuck with the fewest cards over the whole game wins; still level, the win is shared.';
export const STATS_LEVEL_DECIDED = 'Stuck cards decided it';

// ---------- How to play (on the setup page and in the dialog) ----------

/**
 * @param {string} presentItems  one <li> per present, drawn by the page (icon, colour and name)
 * @param {string} rulebookUrl
 */
export function howToPlayHtml(presentItems, rulebookUrl) {
  return `<div class="how">
    <p class="how__lead">Lose a trick and the card you played stays in front of you: an unwanted present. Win a trick and you regift the lot for points. The art is knowing when to stop accepting them.</p>
    <ol class="how__steps">
      <li><h3>First present</h3><p>Everyone gets 12 cards (11 with five players). All at once, each player secretly picks one card and lays it face up, sideways, in front of them. That starts your <b>unwanted line</b>. The present on its <b>leftmost card</b>, your oldest, is your own <b>personal trump</b>.</p>
        <ul class="how__colours" aria-label="The five presents">${presentItems}</ul></li>
      <li><h3>Lead and follow</h3><p>The player left of the dealer leads any card. Everyone else plays in turn and <b>must follow the led colour</b> if they can. If they cannot, they may play any card.</p></li>
      <li><h3>Win the trick</h3><p>The highest card of the led colour wins, unless someone <b>trumps</b>. You trump only when you cannot follow and you play a card of your own trump colour. The highest trump wins; two trumps of the same number go to the one played first.</p></li>
      <li><h3>Keep it or regift</h3><p>Every <b>loser</b> is given an unwanted present: the card they played goes sideways at the right-hand end of their line. A line holds three cards: a fourth sends the leftmost to <b>the charity shop</b>, and your trump changes. The <b>winner regifts their whole line</b> onto their regifted pile, sends the winning card to the charity shop and leads next, with an empty line and no trump. <b>Regift a full line of three for a Christmas bonus of 2 points.</b></p></li>
      <li><h3>Scoring</h3><p>A hand lasts until the cards run out (11 tricks, or 10 with five players). Presents you are stuck with score nothing. You score 1 point for each card you regifted, plus your Christmas bonuses. Everybody deals once (twice each with two players), so a game is 3 to 5 hands.</p></li>
      <li><h3>Winning</h3><p>The highest total wins. If players are level, the one stuck with the fewest cards over the whole game wins; still level, the win is shared.</p></li>
    </ol>
    <p class="how__link"><a href="${rulebookUrl}" target="_blank" rel="noopener" data-action="rulebook">Read the full rule book (PDF)</a></p>
  </div>`;
}
