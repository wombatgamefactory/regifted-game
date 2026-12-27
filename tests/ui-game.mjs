// ui-game.mjs - Node checks of this game's own parts of the page: the table model and its frames (walking the events
// lands exactly on the live state under every switch), the sentences, the clone-and-apply hints, the setup page's words,
// the screens' markup and the art faces. The page shell's own behaviour is checked by tests/kit/ui-node.mjs.
// Semantics: PERMANENTLY GREEN. Exit 1 on any failure. Run: node tests/ui-game.mjs

import fs from 'node:fs';
import { suite, position, play } from './lib.mjs';
import { createController } from '../src/kit/controller.js';
import { makeVm } from '../src/kit/viewmodel.js';
import { landingHtml, rulesPanelHtml, defaultSetup, safeCode } from '../src/kit/landing.js';
import { coverHtml, dealEndFrameHtml, gameEndFrameHtml, endBarHtml } from '../src/kit/overlays.js';
import { boardFromState, buildFrames, sameBoard, chosenPresent } from '../src/ui/board.js';
import { trickSentence, tiebreakText, turnPrompt, previewText, winnerBanner, tiedGroups } from '../src/ui/text.js';
import { previewCard } from '../src/ui/preview.js';
import { tableHtml, handBoxHtml, sideHtml, charityHtml, statusHtml } from '../src/ui/components.js';
import { useManifest, assetUrl, resetAssets } from '../src/ui/assets.js';
import * as W from '../src/game/words.js';
import { ui as portUi, engine as portEngine } from '../src/game/port.js';
import { botLevels } from '../src/bots/index.js';
import {
  startGame, applyAction, getValidActions, describeEvent, getPlayBlockReason, makeRng, rngPick, DEFAULT_RULES, fullDeck, COLOURS,
} from '../src/engine/index.js';

const { check, done } = suite('ui-game');
const uiFlags = () => ({ frame: null, modal: null, selected: null, note: '', panels: {}, options: {} });
const BAD = /undefined|NaN|\[object/;
/** The frame context the port builds, for a state the test drives itself. */
const frameCtx = (names, state, events) => ({ names, describe: describeEvent, trickText: trickSentence, liveHands: (s) => state.hands[s], present: chosenPresent(events, state) });

// ---------- art ids ----------
{
  const manifest = JSON.parse(fs.readFileSync(new URL('../assets/manifest.json', import.meta.url), 'utf8'));
  const ids = new Set(manifest.assets.map((a) => a.id));
  check('assets: all 60 card faces are known', fullDeck(COLOURS).length === 60 && fullDeck(COLOURS).every((c) => ids.has(`card-${c}`)));
  useManifest(manifest);
  check('assets: assetUrl resolves a face and a glyph', assetUrl('card-gold-7') === 'assets/cards/card-gold-7.webp' && assetUrl('glyph-blue') === 'assets/glyph-blue.webp');
  resetAssets();
}

// ---------- sentences ----------
{
  const names = ['Jean', 'Alan', 'Loretta', 'Charles'];
  // Jean leads Snow Globe 7. Alan (trump Fruitcake, line 3) has none, trumps with Fruitcake 4 and wins, regifting 3.
  const g = position({
    hands: [['blue-7', 'red-1'], ['gold-4', 'red-2'], ['blue-2', 'red-3'], ['blue-9', 'red-4']],
    lines: [[], ['gold-1', 'red-5', 'red-6'], [], []], leader: 0, tricksLeft: 9,
  });
  const ev = play(g, 'blue-7', 'gold-4', 'blue-2', 'blue-9');
  const won = ev.find((e) => e.type === 'trick-won');
  const s = trickSentence(g.tricks[0], won, names);
  check('sentence: trump win names the trump, the winner, the regift and the Christmas bonus', s === "Jean led Snow Globe 7; Alan trumped with Fruitcake 4 (Alan's trump is Fruitcake) and wins, regifting 3 cards with a Christmas bonus of 2; Loretta followed with Snow Globe 2; Charles followed with Snow Globe 9.", s);
  check('banner: says who won with what and what was regifted', winnerBanner({ winner: 1, card: 'gold-4', bankSize: 3, byTrump: true, trumpColour: 'gold' }, names) === 'Alan wins with Fruitcake 4 (trump) and regifts 3 cards');
  check('banner: the bonus, regifting nothing, and second person', winnerBanner({ winner: 1, card: 'gold-4', bankSize: 3, bonus: 2 }, names) === 'Alan wins with Fruitcake 4 and regifts 3 cards +2 bonus'
    && winnerBanner({ winner: 0, card: 'red-9', bankSize: 0 }, ['You', 'Alan']) === 'You win with Socks 9 and regift nothing'
    && winnerBanner({ winner: 1, card: 'purple-9', bankSize: 1 }, names) === 'Alan wins with Tie 9 and regifts 1 card');
}
{
  const names = ['You', 'Alan', 'Loretta'];
  const g = position({ players: 3, hands: [['red-9', 'red-1'], ['blue-2', 'blue-3'], ['red-3', 'red-4']], lines: [[], ['red-5'], []], leader: 0, tricksLeft: 9 });
  const ev = play(g, 'red-9', 'blue-2', 'red-3');
  const won = ev.find((e) => e.type === 'trick-won');
  const s = trickSentence(g.tricks[0], won, names);
  check('sentence: second person for You, a card of another colour explained, regifting nothing', /^You led Socks 9 and win, regifting nothing; Alan had no Socks and threw Snow Globe 2; Loretta followed with Socks 3\./.test(s), s);
}
{
  const g = position({ players: 3, hands: [['red-9', 'red-1'], ['red-2', 'red-3'], ['red-4', 'red-5']], lines: [[], ['gold-1', 'gold-2', 'gold-3'], []], leader: 0, tricksLeft: 9 });
  const ev = play(g, 'red-9', 'red-2', 'red-4');
  const won = ev.find((e) => e.type === 'trick-won');
  const s = trickSentence(g.tricks[0], won, ['Jean', 'Alan', 'Loretta']);
  check('sentence: a full line says what went to the charity shop', /Sent to the charity shop: Alan's Fruitcake 1\.$/.test(s), s);
}
{
  const names = ['Alan', 'Charles', 'Jean'];
  const mk = (tied, winners, shared, used, counts, tiebreak = 'colours') => ({ tiedOnTotal: tied, winners, shared, tiebreakUsed: used, winningScore: 14, colourCounts: counts, leftCounts: counts, tiebreak, ranking: [] });
  check('level text: different presents decide, level players only', tiebreakText(mk([0, 1], [0], false, true, [5, 4, 2]), names) === 'Alan and Charles are level on 14. Most different presents regifted wins. Kinds of present regifted: Alan (5), Charles (4). Alan wins.', tiebreakText(mk([0, 1], [0], false, true, [5, 4, 2]), names));
  const lt = tiebreakText(mk([0, 1], [1], false, true, [3, 1, 0], 'leftover'), names);
  check('level text: fewest stuck decides (the standard rule), level players only', lt === 'Alan and Charles are level on 14. Fewest cards stuck wins. Cards stuck over the game: Alan (3), Charles (1). Charles wins.', lt);
  check('level text: a shared win says shared', /the win is shared\.$/i.test(tiebreakText(mk([0, 1], [0, 1], true, false, [4, 4, 1], 'leftover'), names)) && /The win is shared\.$/.test(tiebreakText(mk([0, 1], [0, 1], true, false, [4, 4, 1], 'shared'), names)));
  check('level text: nobody level at the top says nothing', tiebreakText(mk([0], [0], false, false, [3, 2, 1]), names) === '');
  check('tied groups: only groups of two or more', JSON.stringify(tiedGroups({ ranking: [{ seat: 0, total: 9 }, { seat: 1, total: 9 }, { seat: 2, total: 4 }] })) === '[[0,1]]');
}

// ---------- clone-and-apply hints ----------
{
  let checks = 0; let mutated = 0; let finalMismatch = 0; let openMismatch = 0; let leads = 0;
  for (let seed = 1; seed <= 25; seed++) {
    const players = 3 + (seed % 3);
    const { state } = startGame({ seed, players });
    const rng = makeRng(`p${seed}`);
    while (state.phase !== 'over') {
      const before = JSON.stringify(state);
      for (const a of getValidActions(state)) {
        const pv = previewCard(state, a.card);
        if (JSON.stringify(state) !== before) mutated++;
        if (!pv) continue;
        if (pv.kind === 'lead') leads++;
        if (pv.kind === 'follow') {
          checks++;
          const copy = JSON.parse(before);
          const events = applyAction(copy, a);
          const won = events.find((e) => e.type === 'trick-won' && e.trickNo === state.trick.n && e.handNo === state.handNo);
          if (pv.final) {
            if (!won || (won.winner === state.toAct) !== pv.wins || won.winner !== pv.winnerSeat || (pv.wins && won.bankSize !== pv.bankSize)) finalMismatch++;
          } else if (won || pv.remaining < 1) openMismatch++;
        }
      }
      applyAction(state, rngPick(rng, getValidActions(state)));
    }
  }
  check('hints: clone-and-apply never mutates the state', mutated === 0);
  check('hints: a decided trick agrees with the engine (winner, bank)', checks > 500 && finalMismatch === 0, `${checks} checks, ${finalMismatch} mismatches`);
  check('hints: an open trick reports who leads it for now', openMismatch === 0 && leads > 50);
  const h = position({ hands: [['blue-7', 'red-1'], ['gold-4', 'red-2'], ['blue-2', 'red-3'], ['blue-9', 'red-4']], leader: 0, tricksLeft: 9 });
  play(h, 'blue-7');
  check('hints: a card the engine would refuse (not in hand) gives null', previewCard(h, 'blue-11') === null);
  check('hints: a playable follow card gives a hint', previewCard(h, 'gold-4') !== null);
  // a losing card with a full line says what would go to the charity shop
  const f = position({ hands: [['blue-7', 'red-1'], ['blue-4', 'blue-3'], ['blue-2', 'red-3'], ['blue-9', 'red-4']], lines: [[], ['gold-1', 'gold-2', 'gold-3'], [], []], leader: 0, tricksLeft: 9 });
  play(f, 'blue-7');
  const pv = previewCard(f, 'blue-4');
  check('hints: losing with a full line says which card would go to the charity shop', pv && !pv.wins && /It would be yours to keep\.|would not win as it stands/.test(previewText(pv, ['Jean', 'Alan', 'Loretta', 'Charles'])) && /Your unwanted line is full, so Fruitcake 1 would go to the charity shop\.$/.test(previewText(pv, ['Jean', 'Alan', 'Loretta', 'Charles'])), previewText(pv, ['Jean', 'Alan', 'Loretta', 'Charles']));
  const short = position({ hands: [['blue-7', 'red-1'], ['blue-4', 'blue-3'], ['blue-2', 'red-3'], ['blue-9', 'red-4']], leader: 0, tricksLeft: 9 });
  play(short, 'blue-7');
  check('hints: losing with a short line says nothing about the charity shop', !/charity shop/.test(previewText(previewCard(short, 'blue-4'), ['Jean', 'Alan', 'Loretta', 'Charles'])));
  check('port: a card click sends the first present in its phase and a play after it', (() => {
    const { state } = startGame({ seed: 3, players: 4 });
    const card = state.hands[state.toAct][0];
    const inFirst = portEngine.cardAction(state, state.toAct, card);
    const inPlay = portEngine.cardAction(h, h.toAct, 'gold-4');
    return inFirst.type === 'present' && inFirst.card === card && inPlay.type === 'play' && JSON.stringify(portEngine.CARD_PHASES) === '["present","play"]';
  })());
}

// ---------- the table model: events land exactly on the live state ----------
{
  const CONFIGS = [
    { rules: {} }, { rules: { FIRST_PRESENT: 'top' } }, { rules: { FORMAT: 'shrinking' } }, { rules: { LINE_LIMIT: '2', LEFTOVER: 'minus1' } },
    { rules: { LINE_LIMIT: 'scaled', HAND_SIZE: 'ten', TRUMP_TIES: 'last', TIEBREAK: 'shared' } }, { rules: { DECK_3P: 'drop_purple' } },
  ];
  let actions = 0; let drift = 0; let firstDrift = ''; let framesBad = 0; let modals = 0; let handEnds = 0; let decided = 0; let tricks = 0; let games = 0;
  for (const cfg of CONFIGS) {
    for (let seed = 1; seed <= 12; seed++) {
      for (const players of [2, 3, 4, 5]) {
        for (const humans of [[0], [0, 2], [0, 1], []]) {
          if (humans.some((h) => h >= players)) continue;
          if (!(seed <= 4 || humans.length === 1)) continue;
          const { state } = startGame({ seed: seed * 7 + players, players, rules: cfg.rules });
          games++;
          const names = Array.from({ length: players }, (_, i) => `P${i + 1}`);
          let board = boardFromState(state, humans);
          const rng = makeRng(`b${seed}${players}`);
          while (state.phase !== 'over') {
            const action = rngPick(rng, getValidActions(state));
            const events = applyAction(state, action);
            const frames = buildFrames(board, events, frameCtx(names, state, events));
            actions++;
            if (frames.length) board = frames[frames.length - 1].board;
            const live = boardFromState(state, humans);
            if (!sameBoard(board, live)) { drift++; if (!firstDrift) firstDrift = `${JSON.stringify(cfg.rules)} seed ${seed} p${players}: ${diffKeys(board, live)}`; board = live; }
            // frame sanity
            for (const f of frames) {
              if (f.hold === Infinity && !f.modal) framesBad++;
              if (f.modal) modals++;
              if (f.kind === 'decided') { decided++; if (f.board.trick.winner === null || !f.board.banner) framesBad++; }
              if (f.kind === 'resolve') { tricks++; if (!f.log || !/\.$/.test(f.log)) framesBad++; }
            }
            const he = events.filter((e) => e.type === 'hand-ended').length;
            handEnds += he;
            if (frames.filter((f) => f.modal).length !== he) framesBad++;
            if (events.some((e) => e.type === 'trick-won' && !frames.some((f) => f.kind === 'decided'))) framesBad++;
          }
        }
      }
    }
  }
  check('board: walking the events lands exactly on the live state, every action, every variant', drift === 0, `${actions} actions in ${games} games, ${drift} drifts, first: ${firstDrift}`);
  check('board: frames are well formed (decided beat per trick, one modal per hand end)', framesBad === 0 && modals === handEnds && handEnds > 40 && decided === tricks && tricks > 500, `bad ${framesBad}, modals ${modals}, hand ends ${handEnds}, decided ${decided}, tricks ${tricks}`);
}
function diffKeys(a, b) {
  const keys = Object.keys(a).filter((k) => !['fx', 'last', 'banner'].includes(k) && JSON.stringify(a[k]) !== JSON.stringify(b[k]));
  return keys.map((k) => `${k}: ${JSON.stringify(a[k])} vs ${JSON.stringify(b[k])}`).join(' | ');
}
{
  // The last trick of a hand plays itself, so ONE action can end the hand and deal the next: the
  // frames must still show that trick, the summary, and then the new hand.
  let seen = 0; let ok = true;
  for (let seed = 1; seed <= 6; seed++) {
    const { state } = startGame({ seed, players: 4 });
    let board = boardFromState(state, [0]);
    const rng = makeRng(`z${seed}`);
    while (state.phase !== 'over') {
      const action = rngPick(rng, getValidActions(state));
      const events = applyAction(state, action);
      const frames = buildFrames(board, events, frameCtx(['A', 'B', 'C', 'D'], state, events));
      if (frames.length) board = frames[frames.length - 1].board;
      if (events.some((e) => e.type === 'hand-ended')) {
        seen++;
        const kinds = frames.map((f) => f.kind);
        const iEnd = kinds.indexOf('hand-end');
        const iNext = kinds.indexOf('deal');
        if (!(iEnd > kinds.lastIndexOf('resolve') && (state.phase === 'over' ? iNext === -1 : iNext > iEnd))) ok = false;
        if (state.phase !== 'over' && frames[iEnd].board.lines.every((l) => l.length === 0) && events.find((e) => e.type === 'hand-ended').lost.flat().length > 0) ok = false;
      }
    }
  }
  check('board: a hand end shows the last trick, then the summary (lines still hold the stuck cards), then the deal', seen >= 20 && ok, `${seen} hand ends`);
}
{
  // The shown human's first present leaves their hand on screen at once, whether or not it was the last choice.
  let chosen = 0; let bad = 0;
  for (let seed = 1; seed <= 8; seed++) {
    const { state } = startGame({ seed, players: 3 });
    let board = boardFromState(state, [0, 1, 2]);
    for (let k = 0; k < 3; k++) {
      const seat = state.toAct;
      const card = state.hands[seat][k];
      const events = applyAction(state, { type: 'present', card });
      const frames = buildFrames(board, events, frameCtx(['A', 'B', 'C'], state, events));
      board = frames[frames.length - 1].board;
      chosen++;
      if (frames[0].board.hands[seat].includes(card)) bad++;
    }
  }
  check('board: a first present leaves the chooser\'s hand in its own frame, every choice including the last', chosen === 24 && bad === 0, `${bad} of ${chosen}`);
}

// ---------- the setup page's words ----------
{
  const levels = botLevels();
  const setup = defaultSetup();
  const html = landingHtml(levels, setup, '');
  check('landing: the tag line is the hero hook, the sentence under it follows, then the stat strip', html.includes('<p class="hero__hook">Every bad present is a future weapon.</p>') && html.indexOf('class="hero__hook"') < html.indexOf('class="hero__sub"') && html.includes(W.SUB_LINE) && /2-5<\/b><span>Players[\s\S]*30-40<\/b><span>Minutes[\s\S]*10\+<\/b><span>Ages/.test(html));
  check('landing: the rule book link points at the v4 PDF (and the PDF is bundled)', W.RULEBOOK_URL === 'rules/regifted-rule-book-v4.pdf' && fs.existsSync(new URL(`../${W.RULEBOOK_URL}`, import.meta.url)) && html.includes(`href="${W.RULEBOOK_URL}"`));
  check('landing: seats for 2, 3, 4 and 5 players; the page opens on 4', ['2', '3', '4', '5'].every((n) => html.includes(`name="players" value="${n}"`)) && !['1', '6'].some((n) => html.includes(`name="players" value="${n}"`)) && /name="players" value="4" checked/.test(html) && setup.players === 4);
  check('landing: the text says 2 to 5 players and that everybody deals once (twice each with two)', /Everybody deals once \(twice each with two players\), so a game is 3 to 5 hands\./.test(html) && !/3-5|3 to 5 players/.test(html));
  check('landing: How to play has its six steps, the five presents with their colours and the rule book link', (html.match(/<li><h3>/g) || []).length >= 6 && [['Woolly Socks', 'Red'], ['Fruitcake', 'Gold'], ['Christmas Jumper', 'Green'], ['Snow Globe', 'Blue'], ['Novelty Tie', 'Purple']].every(([p, c]) => html.includes(`<span><b>${p}</b> <small>${c}</small></span>`)) && /Read the full rule book \(PDF\)/.test(html));
  check('landing: How to play states the deal and the hand length', /Everyone gets 12 cards \(11 with five players\)/.test(html) && /11 tricks, or 10 with five players/.test(html));
  check('setup: "Play forced cards for me" is ticked when the setup asks for it', /id="autoPlayForced" checked/.test(landingHtml(levels, { ...setup, autoPlayForced: true }, '')) && !/id="autoPlayForced" checked/.test(html));
  check('setup: no Playtest rules panel on the page, and the setup is coded std', rulesPanelHtml(setup) === '' && !/Playtest|rules-panel|name="rule-/.test(html) && safeCode(setup) === 'std');
}

// ---------- pass-and-play ----------
{
  const ctl = createController({ seats: [{ type: 'human', name: 'Jean' }, { type: 'human', name: 'Alan' }, { type: 'easy' }, { type: 'human', name: 'Charles' }], seed: 'pp-ui' });
  const rng = makeRng('pp-ui');
  let covers = 0; let firstCovers = 0; let guard = 0; let leaks = 0;
  while (!ctl.isFinished() && guard++ < 2000) {
    ctl.runBots();
    if (ctl.isFinished()) break;
    if (ctl.needsHandoff()) {
      covers++;
      if (ctl.state.phase === 'present') firstCovers++;
      if (/data-card|cardimg|class="hand/.test(coverHtml({ names: ctl.names }, ctl.state.toAct))) leaks++;
      ctl.reveal(ctl.state.toAct);
      continue;
    }
    const board = boardFromState(ctl.state, ctl.humanSeats);
    if (/data-card/.test(handBoxHtml(makeVm({ ctl, ui: { ...uiFlags(), frame: { board } }, board, log: [] })))) leaks++;
    ctl.play(rngPick(rng, ctl.legalActions()));
  }
  check('pass-and-play: a cover before every human decision, the first present included', ctl.isFinished() && covers >= 20 && firstCovers >= 3 && leaks === 0, `${covers} covers, ${firstCovers} on the first present, ${leaks} leaks`);
}

// ---------- the game screen's markup ----------
{
  // A lone human: their hand is always there, with a reason on every card they may not play and a hint on the rest.
  const ctl = createController({ seats: [{ type: 'human' }, { type: 'easy' }, { type: 'easy' }, { type: 'easy' }], seed: 31 });
  const rng = makeRng('lone');
  let blocked = 0; let blockedWithReason = 0; let hinted = 0; let legalSeen = 0; let guard = 0; let htmlBad = 0; let turns = 0;
  while (!ctl.isFinished() && guard++ < 2000) {
    ctl.runBots();
    if (ctl.isFinished()) break;
    const board = boardFromState(ctl.state, ctl.humanSeats);
    const vm = makeVm({ ctl, ui: uiFlags(), board, log: [{ text: 'x', kind: 'info' }] });
    turns++;
    for (const c of vm.hand) {
      if (vm.reasons.get(c)) { blocked++; if (/must follow/.test(vm.reasons.get(c))) blockedWithReason++; } else { legalSeen++; if (vm.hints.get(c)) hinted++; }
    }
    const out = [tableHtml(vm), handBoxHtml(vm), sideHtml(vm), statusHtml(vm)].join('');
    if (BAD.test(out)) htmlBad++;
    if (!vm.myTurn || !vm.hand.length) htmlBad++;
    ctl.play(rngPick(rng, ctl.legalActions()));
  }
  check('lone human: illegal cards carry the must-follow reason, legal cards a hint', blocked > 5 && blockedWithReason === blocked && hinted === legalSeen, `${blocked} blocked, ${hinted}/${legalSeen} hinted`);
  check('screens render without undefined/NaN at every human decision', htmlBad === 0 && turns > 20);

  const end = createController({ seats: [{ type: 'easy' }, { type: 'easy' }, { type: 'easy' }], seed: 8 });
  end.runBots();
  const vm = makeVm({ ctl: end, ui: uiFlags(), board: boardFromState(end.state, []), log: [] });
  const html = gameEndFrameHtml(vm);
  check('end screen: ranking rows with seat badges, points, the tag line, the closing line, the scores, play again', /<ol class="ranking"/.test(html) && /badge/.test(html) && /<span class="rank__total">(?:(?!<\/li>).)*<b>\d+<\/b> pts<\/span>/s.test(html) && html.includes('<p class="end__kicker">Every bad present is a future weapon.</p>') && html.includes('<p class="end__line" id="end-line">Same time next Christmas?</p>') && /<table class="pad pad--end">/.test(html) && /data-action="again"/.test(html) && !/Playtest|Standard rules/.test(html) && !BAD.test(html));
  check('end screen: the bar under "Look at the table" says "Game over.", not the tag line', /<b>Game over\.<\/b>/.test(endBarHtml({ ...vm, ui: { ...vm.ui, endClosed: true } })) && !/bad present/.test(endBarHtml({ ...vm, ui: { ...vm.ui, endClosed: true } })));
  const rec = end.state.handLog[0];
  const modal = { kind: 'hand', handNo: 0, event: { handNo: 0, scores: rec.scores, lost: rec.lost, penalties: rec.penalties, bonuses: rec.bonuses, totals: end.state.totals } };
  const summary = dealEndFrameHtml(vm, modal);
  check('end screen: a hand summary and the charity shop render', /Hand 1 of 3 is over/.test(summary) && /Stuck with/.test(summary) && /<th scope="row"><span class="summary__who">/.test(summary) && /data-action="continue" id="continue">Deal the next hand/.test(summary) && !BAD.test(summary) && !BAD.test(charityHtml(vm)));
  check('the last hand\'s summary leads to the final result', /See the final result/.test(dealEndFrameHtml(vm, { ...modal, handNo: end.state.handLog.length - 1 })));
  check('port: phase-less deal end, so without a modal there is no frame', portUi.dealEndPanel(vm, null) === null);
  // players level on points see what split them, in their ranking row
  const level = { ...vm, state: { ...vm.state, result: { ...vm.state.result, tiebreak: 'leftover', leftCounts: [3, 5, 1], ranking: [{ seat: 0, total: 9, rank: 1 }, { seat: 1, total: 9, rank: 2 }, { seat: 2, total: 4, rank: 3 }] } } };
  check('ranking: players level on points show their cards stuck; the others only their points', /3 stuck/.test(portUi.rankTotalHtml(level, level.state.result.ranking[0])) && portUi.rankTotalHtml(level, level.state.result.ranking[2]) === '<b>4</b> pts');
}

// ---------- the charity shop panel ----------
{
  const ctl = createController({ seats: [{ type: 'human' }, { type: 'easy' }, { type: 'easy' }], seed: 5 });
  ctl.runBots();
  const vm = makeVm({ ctl, ui: uiFlags(), board: boardFromState(ctl.state, ctl.humanSeats), log: [] });
  const side = sideHtml(vm);
  check('side: the charity shop is its own panel, closed until opened, and the table says how big it is', /<details class="panel panel--charity" data-panel="charity"><summary>The charity shop: 0<\/summary>/.test(side) && /Nothing has gone to the charity shop yet/.test(side) && /<p class="trick__meta">The charity shop: 0<\/p>/.test(tableHtml(vm)));
  check('side: a panel the player opened stays open', /data-panel="charity" open/.test(sideHtml({ ...vm, ui: { ...vm.ui, panels: { charity: true } } })));
}

// ---------- prompts ----------
{
  const ctl = createController({ seats: [{ type: 'human' }, { type: 'easy' }, { type: 'easy' }], seed: 5 });
  ctl.runBots();
  const v = ctl.view(0);
  check('prompt: the first present is explained', /first present/i.test(turnPrompt(v)) && /trump/.test(turnPrompt(v)));
  check('hint text: a first present names the trump it would set', /would be your first present: your trump would be /.test(previewText(previewCard(ctl.state, v.hand[0]), ctl.names)));
  const pv = (hand, led) => ({ phase: 'play', seat: 0, hand, trick: { ledColour: led, plays: [] }, trumps: [null, null, null] });
  check('prompt: a single card of the led colour is named as the only playable card', /Socks 4 is your only Socks card, so it is the only card you can play/.test(turnPrompt(pv(['red-4', 'blue-2', 'gold-9'], 'red'))));
  check('prompt: the last card in hand is named', /Snow Globe 2 is your last card/.test(turnPrompt(pv(['blue-2'], 'red'))));
  check('prompt: two cards of the led colour still say "must follow"', turnPrompt(pv(['red-4', 'red-6', 'gold-9'], 'red')) === 'The lead is Socks. You hold Socks, so you must follow.');
}

// ---------- two players ----------
{
  const ctl = createController({ seats: [{ type: 'human', name: 'Jean' }, { type: 'human', name: 'Alan' }], seed: 'pp-two' });
  const rng = makeRng('pp-two');
  let covers = 0; let htmlBad = 0; let guard = 0;
  while (!ctl.isFinished() && guard++ < 2000) {
    ctl.runBots();
    if (ctl.isFinished()) break;
    if (ctl.needsHandoff()) { covers++; ctl.reveal(ctl.state.toAct); continue; }
    const vm = makeVm({ ctl, ui: uiFlags(), board: boardFromState(ctl.state, ctl.humanSeats), log: [] });
    const out = [tableHtml(vm), handBoxHtml(vm), sideHtml(vm), statusHtml(vm)].join('');
    if (BAD.test(out) || (out.match(/class="seat /g) || []).length !== 2 || !/data-n="2"/.test(out)) htmlBad++;
    ctl.play(rngPick(rng, ctl.legalActions()));
  }
  check('2p pass-and-play: a cover before every human decision, two seats on the table', ctl.isFinished() && covers >= 10 && htmlBad === 0, `${covers} covers, ${htmlBad} bad`);
  check('2p: four hands of scores and "Hand n of 4" in the status line', ctl.state.handLog.length === 4 && ctl.state.params.handsPerGame === 4);
  const vsBot = createController({ seats: [{ type: 'human', name: 'Loretta' }, { type: 'hard' }], seed: 'two-vs-bot' });
  vsBot.runBots();
  const vm0 = makeVm({ ctl: vsBot, ui: uiFlags(), board: boardFromState(vsBot.state, vsBot.humanSeats), log: [] });
  check('2p v a bot: the first hand reads "Hand 1 of 4", the scores have four rows, nothing is undefined', /Hand 1 of 4/.test(statusHtml(vm0)) && (sideHtml(vm0).match(/Hand \d/g) || []).length >= 4 && !BAD.test(tableHtml(vm0) + sideHtml(vm0)));
  const done2 = createController({ seats: [{ type: 'easy' }, { type: 'medium' }], seed: 3 });
  done2.runBots();
  const vmEnd = makeVm({ ctl: done2, ui: uiFlags(), board: boardFromState(done2.state, []), log: [] });
  const end = gameEndFrameHtml(vmEnd);
  check('2p end screen: two ranked rows, four hands of scores', (end.match(/<li class="rank/g) || []).length === 2 && (end.match(/Hand \d/g) || []).length === 4 && !BAD.test(end));
}

// ---------- every sentence, with every present ----------
{
  // Some presents read as singular and some as plural, so a suit name must never be the subject of a verb: "Socks led"
  // (led is the one exception, a heading) and "a Tie card can win" are fine, "Tie is your trump" is not.
  const names = ['You', 'Alan', 'Jean'];
  const sentences = [];
  for (const c of COLOURS) {
    const other = COLOURS[(COLOURS.indexOf(c) + 1) % 5];
    const view = (hand, trump) => ({ phase: 'play', seat: 0, hand, trick: { ledColour: c, plays: [] }, trumps: [trump, null, null] });
    sentences.push(turnPrompt(view([`${c}-4`, `${other}-2`], null)), turnPrompt(view([`${c}-4`], null)), turnPrompt(view([`${c}-4`, `${c}-6`], null)),
      turnPrompt(view([`${other}-2`, `${other}-3`], c)), turnPrompt(view([`${other}-2`, `${other}-3`], other)), turnPrompt(view([`${other}-2`, `${other}-3`], null)));
    for (const seat of [0, 1]) {
      const pv = (kind, extra) => ({ kind, seat: 0, card: `${c}-5`, trump: true, wins: false, final: false, remaining: 1, winnerSeat: seat, winnerCard: `${c}-9`, bankSize: 2, bonus: 0, lineNote: '', ...extra });
      for (const x of [pv('present'), pv('lead'), pv('follow'), pv('follow', { final: true }), pv('follow', { wins: true }), pv('follow', { wins: true, final: true, bankSize: 3, bonus: 2 }), pv('follow', { wins: true, bankSize: 0 }), pv('follow', { lineNote: W.hint.pushesOut(`${c}-1`) })]) sentences.push(previewText(x, names));
      sentences.push(W.seat.trumpTitle(names[seat], c), winnerBanner({ winner: seat, card: `${c}-5`, bankSize: 2, byTrump: true }, names), W.lines.label([`${c}-1`, `${other}-2`], c), W.lines.trumpTag(c), W.table.led(c));
      sentences.push(trickSentence({ ledColour: c, plays: [{ seat: 0, card: `${c}-2` }, { seat: 1, card: `${other}-3`, trump: true }, { seat: 2, card: `${other}-4`, trump: false }] }, { winner: seat, bankSize: 1, bonus: 0, tie: true, charity: [{ seat: 2, card: `${c}-1` }] }, names));
    }
    sentences.push(describeEvent({ type: 'trick-won', trickNo: 1, winner: 0, card: `${c}-5`, byTrump: true, trumpColour: c, bankSize: 2, bonus: 0, tie: false, charity: [] }, names),
      describeEvent({ type: 'trick-won', trickNo: 1, winner: 1, card: `${c}-5`, byTrump: true, trumpColour: c, bankSize: 3, bonus: 2, tie: true, charity: [{ seat: 0, card: `${c}-1` }] }, names),
      describeEvent({ type: 'hand-ended', handNo: 0, scores: [1, 2, 3], lost: [[`${c}-1`], [`${c}-2`, `${other}-3`], []] }, names),
      getPlayBlockReason({ phase: 'play', toAct: 0, hands: [[`${c}-4`, `${other}-2`]], trick: { ledColour: c } }, 0, `${other}-2`));
  }
  const subject = /\b(Socks|Fruitcake|Jumper|Snow Globe|Tie) (is|are|was|were|has|have|leads|wins|beats|can|would|will)\b/;
  const bad = sentences.filter((s) => !s || BAD.test(s) || subject.test(s) || /\b(Red|Gold|Green|Blue|Purple)\b/.test(s));
  check('every sentence, with every present: no present is the subject of a verb, no colour name, nothing empty', bad.length === 0 && sentences.length > 150, `${sentences.length} sentences, ${bad.length} bad: ${bad.slice(0, 3).join(' | ')}`);
}

// ---------- every sentence, with every present ----------
{
  // Some presents read as singular and some as plural, so a suit name must never be the subject of a verb: "Socks led"
  // (a heading) and "a Tie card can win" are fine, "Tie is your trump" is not.
  const names = ['You', 'Alan', 'Jean'];
  const sentences = [];
  for (const c of COLOURS) {
    const other = COLOURS[(COLOURS.indexOf(c) + 1) % 5];
    const view = (hand, trump) => ({ phase: 'play', seat: 0, hand, trick: { ledColour: c, plays: [] }, trumps: [trump, null, null] });
    sentences.push(turnPrompt(view([`${c}-4`, `${other}-2`], null)), turnPrompt(view([`${c}-4`], null)), turnPrompt(view([`${c}-4`, `${c}-6`], null)),
      turnPrompt(view([`${other}-2`, `${other}-3`], c)), turnPrompt(view([`${other}-2`, `${other}-3`], other)), turnPrompt(view([`${other}-2`, `${other}-3`], null)));
    for (const seat of [0, 1]) {
      const pv = (kind, extra) => ({ kind, seat: 0, card: `${c}-5`, trump: true, wins: false, final: false, remaining: 1, winnerSeat: seat, winnerCard: `${c}-9`, bankSize: 2, bonus: 0, lineNote: '', ...extra });
      for (const x of [pv('present'), pv('lead'), pv('follow'), pv('follow', { final: true }), pv('follow', { wins: true }), pv('follow', { wins: true, final: true, bankSize: 3, bonus: 2 }), pv('follow', { wins: true, bankSize: 0 }), pv('follow', { lineNote: W.hint.pushesOut(`${c}-1`) })]) sentences.push(previewText(x, names));
      sentences.push(W.seat.trumpTitle(names[seat], c), winnerBanner({ winner: seat, card: `${c}-5`, bankSize: 2, byTrump: true }, names), W.lines.label([`${c}-1`, `${other}-2`], c), W.lines.trumpTag(c), W.table.led(c));
      sentences.push(trickSentence({ ledColour: c, plays: [{ seat: 0, card: `${c}-2` }, { seat: 1, card: `${other}-3`, trump: true }, { seat: 2, card: `${other}-4`, trump: false }] }, { winner: seat, bankSize: 1, bonus: 0, tie: true, charity: [{ seat: 2, card: `${c}-1` }] }, names));
    }
    sentences.push(describeEvent({ type: 'trick-won', trickNo: 1, winner: 0, card: `${c}-5`, byTrump: true, trumpColour: c, bankSize: 2, bonus: 0, tie: false, charity: [] }, names),
      describeEvent({ type: 'trick-won', trickNo: 1, winner: 1, card: `${c}-5`, byTrump: true, trumpColour: c, bankSize: 3, bonus: 2, tie: true, charity: [{ seat: 0, card: `${c}-1` }] }, names),
      describeEvent({ type: 'hand-ended', handNo: 0, scores: [1, 2, 3], lost: [[`${c}-1`], [`${c}-2`, `${other}-3`], []] }, names),
      getPlayBlockReason({ phase: 'play', toAct: 0, hands: [[`${c}-4`, `${other}-2`]], trick: { ledColour: c } }, 0, `${other}-2`));
  }
  const subject = /\b(Socks|Fruitcake|Jumper|Snow Globe|Tie) (is|are|was|were|has|have|leads|wins|beats|can|would|will)\b/;
  const bad = sentences.filter((s) => !s || BAD.test(s) || subject.test(s) || /\b(Red|Gold|Green|Blue|Purple)\b/.test(s));
  check('every sentence, with every present: no present is the subject of a verb, no colour name, nothing empty', bad.length === 0 && sentences.length > 150, `${sentences.length} sentences, ${bad.length} bad: ${bad.slice(0, 3).join(' | ')}`);
}

done();
