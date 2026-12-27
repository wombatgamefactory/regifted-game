// controller-game.mjs - this game's own decisions through the shared controller: the simultaneous first present in
// pass-and-play, the number of hands at each player count, the switches the page keeps out of reach, and the proof that a
// late answer from a bot's Worker can never be applied to another decision (the first-present phase has no trick to tell
// decisions apart by).
// The controller's shell behaviour is checked by tests/kit/controller.mjs.
// Semantics: PERMANENTLY GREEN. Exit 1 on any failure. Run: node tests/controller-game.mjs

import { suite, conservation } from './lib.mjs';
import { createController } from '../src/kit/controller.js';
import { rulesPanelHtml, defaultSetup, safeCode } from '../src/kit/landing.js';
import { game } from '../src/kit/adapter.js';
import { createBotDecider } from '../src/kit/bot-driver.js';
import { dealEndClosed } from '../src/kit/playback.js';
import { getBot } from '../src/bots/index.js';
import { makeRng, rngPick, startGame, applyAction, getValidActions, VARIANTS, DEFAULT_RULES } from '../src/engine/index.js';

const { check, done } = suite('controller-game');

// ---------- the simultaneous first present in pass-and-play ----------
for (const [label, seats, perHand, hands] of [
  ['three humans and a bot', [{ type: 'human', name: 'Jean' }, { type: 'human', name: 'Alan' }, { type: 'easy' }, { type: 'human', name: 'Charles' }], 3, 4],
  ['two humans', [{ type: 'human', name: 'Jean' }, { type: 'human', name: 'Alan' }], 2, 4],
]) {
  const ctl = createController({ seats, seed: label });
  const rng = makeRng(label);
  let presentHandoffs = 0; let leak = false; let guard = 0; let handsOver = 0;
  while (!ctl.isFinished() && guard++ < 1500) {
    ctl.runBots();
    // as the page does when the hand-end frame is dismissed: whoever played last must not read the next hand (kit)
    if (ctl.state.handLog.length > handsOver) { handsOver = ctl.state.handLog.length; dealEndClosed(ctl); }
    if (!ctl.isHumanTurn()) continue;
    const seat = ctl.toAct();
    if (ctl.needsHandoff()) {
      if (ctl.state.phase === 'present') presentHandoffs++;
      if (ctl.shownSeat() === seat) leak = true;
      ctl.reveal(seat);
    }
    ctl.play(rngPick(rng, ctl.legalActions()));
  }
  check(`${label}: every human gets a hand-off for the first present of every hand (${perHand * hands}), and no hand is shown before its owner confirms`, ctl.isFinished() && ctl.state.handLog.length === hands && presentHandoffs === perHand * hands && !leak, `${presentHandoffs} hand-offs on the first present`);
}

// ---------- the number of hands, and a card total that never changes ----------
for (const [n, hands] of [[2, 4], [3, 3], [4, 4], [5, 5]]) {
  const ctl = createController({ seats: Array.from({ length: n }, () => ({ type: 'medium' })), seed: `h${n}` });
  ctl.runBots();
  check(`${n} players: ${hands} hands, every card accounted for`, ctl.isFinished() && ctl.state.handLog.length === hands && conservation(ctl.state).ok && ctl.botRefusals === 0);
}
{
  const ctl = createController({ seats: Array.from({ length: 5 }, () => ({ type: 'easy' })), seed: 'bots', rules: { LINE_LIMIT: '2' } });
  ctl.runBots();
  check('a switch gives the game its rules code', ctl.isFinished() && ctl.state.rulesCode === 'line-2' && conservation(ctl.state).ok);
}

// ---------- the page offers no switches ----------
{
  const G = game();
  check('port: no Playtest rules are offered, so the panel is not drawn and every page game is coded std', G.engine.VARIANTS.length === 0 && rulesPanelHtml(defaultSetup()) === '' && safeCode({ players: 4, rules: { LINE_LIMIT: '2' } }) === 'std');
  const ctl = createController({ seats: [{ type: 'easy' }, { type: 'easy' }, { type: 'easy' }], seed: 'std', rules: defaultSetup().rules });
  check('port: the setup page\'s own rules start a standard game', ctl.state.rulesCode === 'std' && JSON.stringify(ctl.state.rules) === JSON.stringify(DEFAULT_RULES));
}

// ---------- hands dealt and games finished under every switch value ----------
// The page plays the standard rules only, so the shared tests never flip a switch: every value is played here and the deals
// are counted from the rules. The deal sizes and the number of hands change with three of the switches: ten-card hands, a
// first present taken from the top of the deal, and the no-writing game (as many as the cards left allow, at most 12 or
// 10, never fewer than 4; the game ends when 4 each cannot be dealt).
{
  const standard = { 2: 12, 3: 12, 4: 12, 5: 11 };
  let games = 0; let badDeal = 0; let unfinished = 0; let badEnd = 0; let first = '';
  const cases = [{}, ...VARIANTS.flatMap((v) => v.values.filter((x) => x !== v.default).map((x) => ({ [v.name]: x }))),
    Object.fromEntries(VARIANTS.map((v) => [v.name, v.values.find((x) => x !== v.default)]))];
  for (const rules of cases) {
    for (let n = 2; n <= 5; n++) {
      for (let seed = 1; seed <= 15; seed++) {
        const { state } = startGame({ seed: `sw-${seed}-${n}`, players: n, rules });
        const rng = makeRng(`sw${seed}${n}`);
        const deck = rules.DECK_3P === 'drop_purple' && n === 3 ? 48 : 60;
        const shrinking = rules.FORMAT === 'shrinking';
        const sizeNow = () => {
          if (!shrinking) return rules.HAND_SIZE === 'ten' ? 10 : standard[n];
          return Math.min(rules.HAND_SIZE === 'ten' ? 10 : 12, Math.floor((deck - state.piles.reduce((a, p) => a + p.length, 0)) / n));
        };
        let dealt = -1;
        for (let k = 0; k < 6000 && state.phase !== 'over'; k++) {
          if (state.handNo !== dealt) {
            dealt = state.handNo;
            const want = sizeNow() - (rules.FIRST_PRESENT === 'top' ? 1 : 0);
            if (state.hands.some((h) => h.length !== want)) { badDeal++; first = first || `${JSON.stringify(rules)} ${n}p: ${state.hands.map((h) => h.length)} not ${want}`; }
          }
          applyAction(state, rngPick(rng, getValidActions(state)));
        }
        games++;
        if (state.phase !== 'over' || !state.result) unfinished++;
        else if (shrinking ? sizeNow() >= 4 : state.handLog.length !== (n === 2 ? 4 : n)) badEnd++;
      }
    }
  }
  check('under every switch value: every hand is dealt at the size the rules give', badDeal === 0 && games === cases.length * 4 * 15, `${badDeal} of ${games} games; ${first}`);
  check('under every switch value: every game finishes, after 4, 3, 4 or 5 hands on the pad, or when the shrinking deck cannot deal 4 each', unfinished === 0 && badEnd === 0, `${unfinished} unfinished, ${badEnd} ended at the wrong point`);
}

// ---------- a late answer can never be applied to another decision ----------
// The page asks one question at a time and keeps the answer only for the same controller. The controller itself refuses
// an answer whose stamp (hand, phase, trick, cards down, seat) is not that of the decision now open. So it is enough that
// no two decisions of a game share a stamp, and that an old answer is refused at every later one.
{
  const CONFIGS = [{}, { FIRST_PRESENT: 'top' }, { FORMAT: 'shrinking' }, { LINE_LIMIT: '2' }, { HAND_SIZE: 'ten' }];
  let decisions = 0; let presentDecisions = 0; let repeats = 0; let notStale = 0; let changed = 0; let games = 0; let lateChecks = 0;
  for (const rules of CONFIGS) {
    for (let n = 2; n <= 5; n++) {
      for (let seed = 1; seed <= 3; seed++) {
        const ctl = createController({ seats: Array.from({ length: n }, () => ({ type: 'easy' })), seed: `stamp-${seed}-${n}`, rules });
        games++;
        const seen = new Set();
        const earlier = []; // { task, answer } of the decisions already made
        for (let k = 0; k < 4000 && !ctl.isFinished(); k++) {
          const task = JSON.parse(JSON.stringify(ctl.botTask()));
          decisions++;
          if (task.view.phase === 'present') presentDecisions++;
          if (seen.has(task.stamp)) repeats++;
          seen.add(task.stamp);
          // every earlier first-present answer, and the last few of any kind, offered at this decision
          const before = JSON.stringify(ctl.state);
          for (const old of [...earlier.filter((e) => e.task.view.phase === 'present'), ...earlier.slice(-6)]) {
            lateChecks++;
            if (ctl.applyBotResult(old.task, old.answer) !== 'stale') notStale++;
          }
          if (JSON.stringify(ctl.state) !== before) changed++;
          const rng = { s: task.rng.s };
          const answer = { action: getBot(task.level).chooseAction(task.view, rng), rng };
          ctl.applyBotResult(task, answer);
          earlier.push({ task, answer });
        }
      }
    }
  }
  check('no two decisions of a game share a stamp, the first present included, under every format', repeats === 0 && presentDecisions > 400 && decisions > 4000, `${decisions} decisions (${presentDecisions} first presents) in ${games} games, ${repeats} repeats`);
  check('a late answer is refused as stale at every later decision and changes nothing', notStale === 0 && changed === 0 && lateChecks > 20000, `${lateChecks} late answers offered, ${notStale} accepted`);
}
{
  // Leaving a game: the page drops the question (cancelAll), so a Worker's answer that arrives afterwards reaches nobody,
  // even though the new game's first question has the same stamp as the old one's.
  const posted = [];
  class FakeWorker { postMessage(m) { posted.push({ worker: this, m }); } terminate() {} }
  globalThis.Worker = FakeWorker;
  const decider = createBotDecider();
  const seats = [{ type: 'hard' }, { type: 'hard' }, { type: 'hard' }];
  const first = createController({ seats, seed: 'old', firstDealer: 0 });
  const second = createController({ seats, seed: 'new', firstDealer: 0 });
  const oldTask = first.botTask();
  let oldAnswered = 0; let newAnswer = null;
  decider.decide(oldTask).then(() => { oldAnswered++; });
  decider.cancelAll(); // Quit, Change setup or Play again
  const newTask = second.botTask();
  const p = decider.decide(newTask).then((r) => { newAnswer = r; });
  const answer = (i, action) => posted[i].worker.onmessage({ data: { id: posted[i].m.id, action, rng: posted[i].m.rng } });
  answer(0, first.legalActions()[0]); // the old Hard search finishes late
  answer(1, second.legalActions()[0]);
  await p;
  check('after a game is left, the late Worker answer is dropped and the new game gets only its own', oldTask.stamp === newTask.stamp && posted.length === 2 && posted[0].m.id !== posted[1].m.id && oldAnswered === 0
    && JSON.stringify(newAnswer.action) === JSON.stringify(second.legalActions()[0]), `${oldTask.stamp} / ${newTask.stamp}, old answered ${oldAnswered}`);
  delete globalThis.Worker;
}

done();
