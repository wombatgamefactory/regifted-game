// components.js - HTML string builders for the game's own parts of the page: the table (seats, unwanted lines, status and
// trick), the hand, the side panels (scores, log, charity shop) and the bodies of the end-of-hand and end-of-game
// frames. The page shell (src/kit/) writes the frames around them. Pure string functions of the kit's view-model `vm`;
// no DOM access, no game logic. The theme's words are in src/game/words.js.

import { COLOURS, trumpOf, cardColour, cardNumber } from '../engine/index.js';
import * as W from '../game/words.js';
import { esc, img, cardImg, cardBackImg, glyphImg, avatarId } from './assets.js';
import { turnPrompt, waitingText, winnerBanner, tiedGroups } from './text.js';

const { cardName, COLOUR_NAMES, plural, isYou } = W;

const typeLabel = (type) => (type === 'human' ? 'Human' : `${type.charAt(0).toUpperCase()}${type.slice(1)} bot`);

function badge(vm, s) {
  const t = vm.types[s];
  return `<span class="badge badge--${t === 'human' ? 'human' : 'bot'}">${esc(typeLabel(t))}</span>`;
}

/** A seat's avatar: on the table, in the scores, and (through the port) on the cover, the ranking and the setup page. */
export function avatar(s, cls = 'seat__avatar') {
  return img(avatarId(s), { cls, alt: '', label: '', w: 256, h: 256 });
}

// ---------- unwanted lines ----------

function scard(card, { trump = false, fx = '', size = '' } = {}) {
  const tag = trump ? `<span class="scard__tag" title="${esc(W.lines.trumpTag(cardColour(card)))}">${glyphImg(cardColour(card))}</span>` : '';
  return `<li class="scard${trump ? ' is-trump' : ''}${size ? ` scard--${size}` : ''}${fx ? ` ${fx}` : ''}" title="${esc(cardName(card))}">${cardImg(card, { alt: cardName(card) })}${tag}</li>`;
}

function lineHtml(vm, s) {
  const b = vm.board;
  const fx = b.fx;
  const line = b.lines[s];
  let items = '';
  if (b.phase === 'present' && b.chosen) {
    items = b.chosen[s]
      ? `<li class="scard scard--back" title="${esc(W.lines.facedown)}">${cardBackImg()}</li>`
      : `<li class="line__empty">${esc(W.lines.choosing)}</li>`;
  } else if (fx && fx.regift && fx.regift.seat === s && fx.regift.cards.length) {
    // The winner regifts: ghost copies of the regifted cards turn upright and lift away.
    items = fx.regift.cards.map((c, i) => `<li class="scard fx-regift" style="--i:${i}" aria-hidden="true">${cardImg(c)}</li>`).join('');
  } else if (line.length) {
    items = line.map((c, i) => {
      const given = fx && fx.given && fx.given.some((f) => f.seat === s && f.card === c);
      return scard(c, { trump: i === 0, fx: given ? 'fx-give' : (fx && fx.revealed ? 'fx-reveal' : '') });
    }).join('');
  } else {
    items = `<li class="line__empty">${esc(W.lines.none)}</li>`;
  }
  if (fx && fx.charity) {
    for (const k of fx.charity) {
      if (k.seat === s) items = `<li class="scard fx-charity" aria-hidden="true">${cardImg(k.card)}</li>${items}`;
    }
  }
  const t = trumpOf(line);
  const label = line.length ? W.lines.label(line, t) : W.lines.emptyLabel;
  return `<ol class="line" aria-label="${esc(label)}">${items}</ol>`;
}

// ---------- seats ----------

export function seatHtml(vm, s, area) {
  const b = vm.board;
  const name = vm.names[s];
  const line = b.lines[s];
  const t = b.phase === 'play' ? trumpOf(line) : null;
  const toAct = b.toAct === s && b.phase !== 'over';
  const tags = [];
  if (b.phase !== 'over' && b.dealer === s) tags.push('<span class="tag tag--dealer" title="Dealer this hand">Dealer</span>');
  if (toAct) tags.push(`<span class="tag tag--turn">${b.phase === 'present' ? 'Choosing' : (vm.types[s] === 'human' && vm.humanSeats.length === 1 ? 'Your turn' : 'To play')}</span>`);
  const regifting = vm.board.fx && vm.board.fx.regift && vm.board.fx.regift.seat === s;
  const bank = line.length;
  const bonus = bank === vm.state.params.lineLimit ? vm.state.params.fullLineBonus : 0; // R7.3a
  const total = b.totals[s] + b.handBanked[s];
  const trumpBox = t
    ? `<div class="stat stat--trump trump--${t}" title="${esc(W.seat.trumpTitle(name, t))}"><span class="stat__label">Trump</span><span class="stat__value">${glyphImg(t, 'glyph--sm')}<b>${esc(COLOUR_NAMES[t])}</b></span></div>`
    : `<div class="stat stat--trump trump--none" title="${esc(b.phase === 'present' ? W.seat.noTrumpFirstPresent : W.seat.noTrump(name))}"><span class="stat__label">Trump</span><span class="stat__value"><b>no trump</b></span></div>`;
  const bankBox = `<div class="stat stat--bank${bank ? '' : ' is-zero'}${bonus ? ' is-full' : ''}" title="${esc(W.seat.regiftTitle(name, bank, bonus))}"><span class="stat__label">${esc(W.seat.regiftLabel)}</span><span class="stat__value"><b>${bank}</b>${bonus ? `<small class="bonus">+${bonus}</small>` : ''}</span></div>`;
  return `<article class="seat area-${area}${toAct ? ' is-turn' : ''}${regifting ? ' is-regifting' : ''}" data-seat="${s}" aria-label="${esc(name)}">
    <header class="seat__head">
      ${avatar(s)}
      <div class="seat__id"><b class="seat__name">${esc(name)}</b>${badge(vm, s)}</div>
      <div class="seat__tags">${tags.join('')}</div>
    </header>
    <div class="seat__stats">${trumpBox}${bankBox}</div>
    ${lineHtml(vm, s)}
    <footer class="seat__score">
      <span class="pile${regifting ? ' fx-bump' : ''}" title="${esc(W.seat.pileTitle(b.pad))}">${img('score-pile', { cls: 'pile__icon', alt: '', label: '', w: 192, h: 192 })}<b>${b.piles[s]}</b> ${esc(W.seat.pileWords)}</span>
      <span class="total" title="Running total: ${esc(plural(total, 'point', 'points'))}${b.pad ? ', including the points scored this hand' : ''}">Total <b>${total}</b></span>
      <span class="held" title="Cards still in hand">${b.handCounts[s]} in hand</span>
    </footer>
  </article>`;
}

// ---------- the table: seats round the trick ----------

export function tableHtml(vm) {
  const n = vm.board.n;
  const seats = [];
  for (let k = 0; k < n; k++) {
    const s = (vm.me + k) % n;
    seats.push(seatHtml(vm, s, k === 0 ? 'me' : `r${k}`));
  }
  return `<div class="table" data-n="${n}">
    ${seats.slice(1).join('')}
    <div class="area-centre">${centreHtml(vm)}</div>
    ${seats[0]}
  </div>`;
}

// ---------- status + trick ----------

export function statusHtml(vm) {
  const b = vm.board;
  const names = vm.names;
  let line1;
  if (b.phase === 'over') line1 = 'Game over';
  else {
    const handWords = `Hand ${Math.min(b.handNo + 1, b.handsPerGame || 99)}${b.handsPerGame ? ` of ${b.handsPerGame}` : ''}`;
    const trick = b.phase === 'present' ? W.table.firstPresent : `Trick ${Math.min(b.trickNo + 1, b.tricksPerHand)} of ${b.tricksPerHand}`;
    line1 = `${handWords} &middot; ${esc(trick)} &middot; Dealer: ${esc(names[b.dealer])}`;
  }
  let prompt = '';
  if (vm.myTurn && vm.view && !vm.frame) prompt = turnPrompt(vm.view);
  else if (b.phase !== 'play' || b.trickNo < b.tricksPerHand) prompt = waitingText(b, names, vm.types); // nobody is to play after a hand's last trick
  return `<div class="status" role="status"><p class="status__line">${line1}</p><p class="status__prompt" id="prompt">${esc(prompt)}</p></div>`;
}

function centreHtml(vm) {
  const b = vm.board;
  const names = vm.names;
  let body;
  if (b.phase === 'present') {
    const done = (b.chosen || []).filter(Boolean).length;
    body = `<div class="trick trick--present"><p class="trick__title">${esc(W.table.firstPresentTitle)}</p>
      <p class="trick__msg">${esc(W.table.firstPresentMessage)}</p>
      <ul class="chosen" aria-label="${esc(W.table.chosenList)}">${names.map((n, s) => `<li class="${b.chosen && b.chosen[s] ? 'is-done' : ''}">${esc(n)}: ${b.chosen && b.chosen[s] ? 'chosen' : 'waiting'}</li>`).join('')}</ul>
      <p class="trick__sub">${done} of ${b.n} chosen</p></div>`;
  } else if (b.phase === 'over') {
    body = '<div class="trick"><p class="trick__title">Game over</p></div>';
  } else {
    const t = b.trick;
    const order = Array.from({ length: b.n }, (_, k) => (b.leader + k) % b.n);
    const slots = order.map((s) => {
      const p = t && t.plays.find((x) => x.seat === s);
      if (!p) return `<li class="tplay tplay--empty"><span class="tplay__slot"></span><span class="tplay__who">${esc(names[s])}</span></li>`;
      const win = t.winner === s;
      const tags = [];
      if (t.plays[0].seat === s) tags.push('led');
      if (p.trump) tags.push('trump');
      if (win) tags.push('wins');
      return `<li class="tplay${win ? ' is-winner' : ''}${p.trump ? ' is-trump' : ''}${t.winner !== null && !win ? ' is-lost' : ''}"><span class="tplay__card">${cardImg(p.card, { alt: cardName(p.card) })}</span><span class="tplay__who">${esc(names[s])}</span><span class="tplay__tags">${tags.map((x) => `<i class="mark mark--${x}">${esc(W.table.marks[x])}</i>`).join('')}</span></li>`;
    }).join('');
    const title = t ? `Trick ${t.n} &middot; <span class="led led--${t.ledColour}">${glyphImg(t.ledColour, 'glyph--xs')}${esc(W.table.led(t.ledColour))}</span>` : `Trick ${Math.min(b.trickNo + 1, b.tricksPerHand)}`;
    let msg = '';
    if (b.banner) msg = winnerBanner(b.banner, names);
    else if (!t) msg = b.toAct !== null ? W.table.nextLead(names[b.toAct]) : '';
    body = `<div class="trick"><p class="trick__title">${title}</p><ol class="tplays">${slots}</ol><p class="trick__msg${b.banner ? ' is-banner' : ''}" id="trick-msg">${esc(msg)}</p></div>`;
  }
  const charity = `<p class="trick__meta">${esc(W.table.charityCount(b.discard.length))}</p>`;
  return `${statusHtml(vm)}${body}${charity}`;
}

// ---------- the hand ----------

export function handHtml(vm) {
  const hand = vm.hand;
  if (!hand) return '';
  const first = vm.board.phase === 'present';
  const items = hand.map((card, i) => {
    const reason = vm.reasons.get(card) || null;
    const hint = vm.hints.get(card) || null;
    const legal = vm.myTurn && !reason;
    const cls = ['card', `card--${cardColour(card)}`];
    if (!vm.myTurn) cls.push('is-wait');
    else if (legal) cls.push('is-legal'); else cls.push('is-blocked');
    if (i === 0 || cardColour(hand[i - 1]) !== cardColour(card)) cls.push('is-first');
    if (vm.ui.selected === card) cls.push('is-selected');
    let mark = '';
    if (legal && hint && hint.kind === 'follow') mark = `<span class="card__hint ${hint.wins ? 'is-win' : 'is-lose'}" aria-hidden="true">${hint.wins ? '&#10003;' : '&#10007;'}</span>`;
    const title = !vm.myTurn ? W.hand.waitTitle(card) : (reason || W.hand.playTitle(card, first));
    const hintSr = legal && hint && hint.kind === 'follow' ? (hint.wins ? W.hand.wouldWin : W.hand.wouldNot) : '';
    return `<button type="button" class="${cls.join(' ')}" data-action="play" data-card="${card}" title="${esc(title)}" aria-label="${esc(cardName(card) + hintSr)}"${legal ? '' : ' aria-disabled="true"'}>${cardImg(card)}${mark}</button>`;
  }).join('');
  return `<div class="hand" role="group" aria-label="${esc(W.hand.group)}">${items}</div>`;
}

export function handBoxHtml(vm) {
  const b = vm.board;
  const who = vm.humanSeats.length > 1 ? `${esc(vm.names[vm.shown])}'s hand` : 'Your hand';
  if (vm.hand === null) {
    // Pass-and-play and it is not this human's decision (or nobody is human): never show a hand.
    if (vm.humanSeats.length === 0) return '';
    return `<div class="handbox handbox--hidden"><p class="handbox__title">${esc(W.hand.hidden)}</p>${cardBackImg('handbox__back')}</div>`;
  }
  const legend = vm.myTurn && vm.view.phase === 'play' && vm.view.trick
    ? `<p class="legend">${W.hand.legendFollow('<span class="hint-dot is-win">&#10003;</span>', '<span class="hint-dot is-lose">&#10007;</span>')}</p>`
    : (vm.myTurn && vm.view.phase === 'play' ? `<p class="legend">${esc(W.hand.legendLead)}</p>` : '');
  const title = vm.myTurn && b.phase === 'present' ? W.hand.chooseFirstPresent(who) : `${who} <span>${esc(W.hand.sorted)}</span>`;
  return `<div class="handbox${vm.myTurn ? ' is-turn' : ''}">
    <p class="handbox__title">${title}</p>
    <div class="hand-wrap">${handHtml(vm)}</div>
    ${legend}
    <p class="preview" id="preview" aria-live="polite"></p>
    <p class="note" id="note" role="status">${esc(vm.ui.note || '')}</p>
  </div>`;
}

// ---------- scores, log and charity shop ----------

export function padHtml(vm) {
  const b = vm.board;
  const log = vm.state.handLog;
  const names = vm.names;
  const rows = [];
  for (let h = 0; h < (b.handsPerGame || log.length); h++) {
    if (h < log.length && (h < b.handNo || b.phase === 'over')) {
      const rec = log[h];
      rows.push(`<tr><th scope="row">Hand ${h + 1}</th>${rec.scores.map((x) => `<td>${x}</td>`).join('')}</tr>`);
    } else if (h === b.handNo && b.phase !== 'over') {
      rows.push(`<tr class="is-now"><th scope="row">Hand ${h + 1} <small>so far</small></th>${b.handBanked.map((x) => `<td>${x}</td>`).join('')}</tr>`);
    } else {
      rows.push(`<tr class="is-todo"><th scope="row">Hand ${h + 1}</th>${names.map(() => '<td>&middot;</td>').join('')}</tr>`);
    }
  }
  const totals = b.totals.map((t, s) => t + b.handBanked[s]);
  const stuckRow = vm.state.rules.TIEBREAK === 'leftover' && log.length
    ? `<tr class="pad__stuck"><th scope="row" title="${esc(W.pad.stuckTitle)}">${esc(W.pad.stuck)}</th>${names.map((_, s) => `<td>${log.reduce((a, h) => a + h.lost[s].length, 0)}</td>`).join('')}</tr>` : '';
  return `<table class="pad"><caption class="sr-only">Scores</caption>
    <thead><tr><th scope="col"></th>${names.map((n, s) => `<th scope="col" title="${esc(n)}">${avatar(s, 'pad__avatar')}<span class="pad__name">${esc(n)}</span></th>`).join('')}</tr></thead>
    <tbody>${rows.join('')}</tbody>
    <tfoot><tr><th scope="row">Total</th>${totals.map((t) => `<td>${t}</td>`).join('')}</tr>${stuckRow}</tfoot></table>`;
}

export function logHtml(vm) {
  // a whole game stays readable: five players write about 70 lines
  const items = vm.log.slice().reverse().slice(0, 100)
    .map((l) => `<li class="log__item log__item--${l.kind || 'info'}">${esc(l.text)}</li>`).join('');
  return `<ol class="log__list" id="log" aria-label="What has happened, newest first">${items || '<li class="log__item">Nothing yet.</li>'}</ol>`;
}

export function charityHtml(vm) {
  const cards = vm.board.discard.slice();
  const byColour = COLOURS.map((c) => {
    const these = cards.filter((x) => cardColour(x) === c).sort((a, b) => cardNumber(a) - cardNumber(b));
    return these.length ? `<p class="disc"><span class="disc__label">${glyphImg(c, 'glyph--sm')}${esc(COLOUR_NAMES[c])}</span> ${these.map((x) => `<span class="numchip numchip--${c}" title="${esc(cardName(x))}">${cardNumber(x)}</span>`).join('')}</p>` : '';
  }).join('');
  return `<p>${esc(W.table.charityNote(cards.length))}</p>${byColour || `<p class="muted">${esc(W.table.charityNone)}</p>`}`;
}

export function sideHtml(vm) {
  const open = (k, d = true) => (vm.ui.panels[k] === undefined ? d : vm.ui.panels[k]) ? ' open' : '';
  return `<aside class="side">
    <details class="panel" data-panel="pad"${open('pad')}><summary>${esc(W.pad.title)}</summary>${padHtml(vm)}</details>
    <details class="panel" data-panel="log"${open('log')}><summary>What happened</summary>${logHtml(vm)}</details>
    <details class="panel panel--charity" data-panel="charity"${open('charity', false)}><summary>${esc(W.table.charityCount(vm.board.discard.length))}</summary>${charityHtml(vm)}</details>
  </aside>`;
}

// ---------- the bodies of the end frames (the page shell writes the frames and their buttons) ----------

function miniCards(cards) {
  if (!cards.length) return `<span class="muted">${esc(W.handEnd.none)}</span>`;
  return `<span class="mini">${cards.map((c) => `<span class="mini__card" title="${esc(cardName(c))}">${cardImg(c, { alt: cardName(c) })}</span>`).join('')}</span>`;
}

/** The end of a hand: `modal` is the playback frame's object (board.js). */
export function dealEndPanel(vm, modal) {
  const ev = modal.event;
  const names = vm.names;
  const last = vm.state.phase === 'over' && modal.handNo === vm.state.handLog.length - 1;
  const rows = names.map((n, s) => {
    const bon = ev.bonuses && ev.bonuses[s] ? ` <small>${esc(W.handEnd.bonus(ev.bonuses[s]))}</small>` : '';
    const pen = ev.penalties[s] ? ` <small>${esc(W.handEnd.penalty(ev.penalties[s]))}</small>` : '';
    return `<tr><th scope="row"><span class="summary__who">${avatar(s, 'pad__avatar')}<span>${esc(n)}</span></span></th><td class="num"><b>${ev.scores[s]}</b>${bon}${pen}</td><td>${miniCards(ev.lost[s])}</td><td class="num">${ev.totals[s]}</td></tr>`;
  }).join('');
  const html = `<p class="end__lead">${esc(W.handEnd.lead(vm.state.params.fullLineBonus, vm.state.rules.TIEBREAK === 'leftover'))}</p>
    <div class="table-wrap"><table class="summary"><thead><tr>${W.handEnd.columns.map((c) => `<th scope="col">${esc(c)}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>`;
  return { kicker: '', title: W.handEnd.title(modal.handNo + 1, vm.state.params.handsPerGame), html, last };
}

/** Inside a ranking row's total: the tiebreak figures for players level on points, then the points. */
export function rankTotalHtml(vm, entry) {
  const result = vm.state.result;
  const tied = tiedGroups(result).flat().includes(entry.seat);
  let cols = '';
  if (tied && result.tiebreak === 'colours') cols = `<span class="rank__cols" title="${esc(W.gameEnd.coloursTitle)}">${result.coloursBanked[entry.seat].map((c) => glyphImg(c, 'glyph--sm')).join('')}<small>${esc(W.gameEnd.colourCount(result.colourCounts[entry.seat]))}</small></span>`;
  else if (tied && result.tiebreak === 'leftover') cols = `<span class="rank__cols" title="${esc(W.pad.stuckTitle)}"><small>${esc(W.gameEnd.stuckCount(result.leftCounts[entry.seat]))}</small></span>`;
  return `${cols}<b>${entry.total}</b> pts`;
}

/** The scores on the game-end frame. */
export function scorePadHtml(vm) {
  const result = vm.state.result;
  const names = vm.names;
  const padRows = vm.state.handLog.map((h, i) => `<tr><th scope="row">Hand ${i + 1}</th>${h.scores.map((x) => `<td>${x}</td>`).join('')}</tr>`).join('');
  return `<details class="panel"><summary>${esc(W.pad.title)}</summary><table class="pad pad--end"><thead><tr><th></th>${names.map((n) => `<th>${esc(n)}</th>`).join('')}</tr></thead><tbody>${padRows}</tbody><tfoot><tr><th>Total</th>${result.totals.map((t) => `<td>${t}</td>`).join('')}</tr>${result.tiebreak === 'leftover' ? `<tr class="pad__stuck"><th>${esc(W.pad.stuck)}</th>${result.leftCounts.map((x) => `<td>${x}</td>`).join('')}</tr>` : ''}</tfoot></table></details>`;
}

export { esc, isYou };
