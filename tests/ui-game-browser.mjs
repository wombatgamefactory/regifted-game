// ui-game-browser.mjs - this game's own browser checks: the parts of the screen that are the game's (its setup-page words
// and snow, seats, unwanted lines, trick, hands per game, charity shop, dimmed cards and animations). The shell checks
// (landing, levels, bots, pass-and-play, responsive, keyboard ...) are in tests/kit/ui-browser.mjs, which runs this file
// when it has finished (tests/game-support.mjs GAME_BROWSER_SUITES).
// Needs Playwright (see tests/kit/browser-lib.mjs); prints SKIPPED without it, or exits 1 with --require.
// Run: node tests/ui-game-browser.mjs [--require]

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { suite } from './lib.mjs';
import { requireChromium, serveRepo } from './kit/browser-lib.mjs';
import { pageKit } from './kit/page-kit.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = fs.mkdtempSync(path.join(os.tmpdir(), 'regifted-ui-game-shots-'));
const { check, done } = suite('ui-game-browser');

const chromium = await requireChromium('ui-game-browser');
const { base: BASE, close } = await serveRepo(ROOT);
const browser = await chromium.launch();
const problems = [];
const K = pageKit({ browser, base: BASE, problems, shots: SHOTS });
const { newPage, shot, tryClick, overflow, setup, playHuman } = K;

/** Plays the game out, counting the first presents the humans chose (a hand's first decision). */
async function playCounting(page, limitMs = 170000) {
  let presents = 0;
  let hints = 0;
  const s = await playHuman(page, limitMs, {
    beforePlay: async (p) => {
      if ((await p.locator('.handbox__title').textContent()).includes('first present')) presents++;
      if (await p.locator('.hand .card__hint').count()) hints++;
      return null;
    },
  });
  return { ...s, presents, hints };
}
const logTricks = (page) => page.locator('.log__item--trick').count();
/** The snow is the body's two pseudo-elements. */
const snow = (page) => page.evaluate(() => ['::before', '::after'].map((p) => {
  const c = getComputedStyle(document.body, p);
  return { shown: c.content !== 'none' && c.display !== 'none', animation: c.animationName, clicks: c.pointerEvents, z: c.zIndex };
}));

// ---------- the setup page ----------
{
  const page = await newPage();
  await page.goto(`${BASE}?seed=1`);
  await page.waitForSelector('#setup-form');
  check('landing: the tag line is the hero hook, read before the sentence under it', (await page.textContent('.hero__hook')) === 'Every bad present is a future weapon.' && await page.evaluate(() => {
    const hook = document.querySelector('.hero__hook');
    const sub = document.querySelector('.hero__sub');
    return !!(hook.compareDocumentPosition(sub) & Node.DOCUMENT_POSITION_FOLLOWING) && hook.getBoundingClientRect().top < sub.getBoundingClientRect().top;
  }));
  check('landing: stat strip says 2-5 players, 30-40 minutes, ages 10+', /2-5[\s\S]*Players[\s\S]*30-40[\s\S]*Minutes[\s\S]*10\+[\s\S]*Ages/.test(await page.textContent('.stats')));
  check('landing: hero art loaded', await page.$eval('.hero__img', (i) => i.complete && i.naturalWidth > 100));
  check('landing: no Playtest rules panel', (await page.locator('#rules-panel, [name^="rule-"]').count()) === 0 && !/Playtest/.test(await page.textContent('body')));
  check('landing: the How to play text says everybody deals once, twice each with two players', /Everybody deals once \(twice each with two players\), so a game is 3 to 5 hands/.test(await page.textContent('#how')));
  check('landing: the description metas say 2 to 5 players', /2 to 5 players/.test(await page.$eval('meta[name=description]', (m) => m.content)) && /2 to 5 players/.test(await page.$eval('meta[property="og:description"]', (m) => m.content)));
  const s = await snow(page);
  check('snow: two layers drift down behind the setup page and let every click through', s.every((l) => l.shown && /^snow-/.test(l.animation) && l.clicks === 'none' && Number(l.z) < 0), JSON.stringify(s));
  await page.click('[data-action=open-rules]');
  check('landing: the How to play dialog teaches the first present', (await page.locator('.dialog').count()) === 1 && /First present/.test(await page.textContent('.dialog')) && (await page.locator('.dialog .how__steps > li').count()) === 6);
  await page.close();
  const still = await newPage(1280, 900, { reducedMotion: 'reduce' });
  await still.goto(`${BASE}?seed=1`);
  await still.waitForSelector('#setup-form');
  const r = await snow(still);
  check('snow: none with reduced motion', r.every((l) => !l.shown), JSON.stringify(r));
  await still.close();
}

// ---------- a computer's window: the trick, your own line and your hand are all in view at the start, with no scrolling ----------
for (const [w, h, n] of [[1440, 900, 4], [1440, 900, 5], [1280, 800, 4], [1280, 800, 2], [1100, 800, 4], [1100, 800, 5]]) {
  const page = await newPage(w, h);
  await setup(page, { players: n, q: 'seed=7', delay: 0 });
  await page.waitForSelector('.hand .card.is-legal');
  const m = await page.evaluate(() => {
    const box = (s) => { const r = document.querySelector(s).getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom) }; };
    return { scrolled: window.scrollY, height: window.innerHeight, centre: box('.area-centre'), me: box('.area-me'), hand: box('.hand'), handbox: box('.handbox') };
  });
  check(`${w} x ${h}, ${n} players: the trick, your own line and every card of your hand are in view without scrolling, and none covers another`,
    m.scrolled === 0 && m.centre.top >= 0 && m.centre.bottom <= m.me.top && m.me.bottom <= m.handbox.top + 1 && m.hand.bottom <= m.height, JSON.stringify(m));
  await page.close();
}

// ---------- 4 players: the seats, the first present, the log ----------
{
  const page = await newPage();
  await setup(page, { players: 4, names: ['Jean'] });
  await page.waitForSelector('.hand .card.is-legal');
  check('snow: none on the game screen', (await snow(page)).every((l) => !l.shown));
  check('4p: seats round the table with trump and regift readable for all', (await page.locator('.seat').count()) === 4 && (await page.locator('.seat .stat--trump').count()) === 4 && (await page.locator('.seat .stat--bank').count()) === 4);
  check('4p: the first present is a clear step', /choose your first present/i.test(await page.textContent('.handbox__title')) && /first present/i.test(await page.textContent('#prompt')));
  check('4p: bots show as waiting before the human chooses', /Choosing a first present/.test(await page.textContent('.table')));
  await shot(page, 'present-1280');
  const s = await playCounting(page);
  check('4p: 4 first presents, at least 20 card plays, the game ends', s.presents === 4 && s.plays >= 4 + 4 * 5 && (await page.locator('.end--game').count()) === 1, JSON.stringify(s));
  check('4p: every hand end showed a summary (4)', s.summaries === 4, `${s.summaries}`);
  check('4p: legal cards carry a would-win hint', s.hints > 5, `${s.hints}`);
  check('4p: the typed name is used in the ranking', /Jean/.test(await page.textContent('.ranking')));
  check('4p: the log has one trick line per trick (44)', (await logTricks(page)) === 44, `${await logTricks(page)}`);
  await shot(page, 'end-1280');
  check('4p: no horizontal scroll at the end', (await overflow(page)) <= 0);
  await page.click('.end--game [data-action=again]');
  await page.waitForSelector('.hand .card.is-legal');
  check('play again starts a new game with the same seats and an empty log', (await page.locator('.seat').count()) === 4 && (await logTricks(page)) === 0);
  await page.close();
}

// ---------- 2, 3 and 5 players: hands, cards and tricks ----------
for (const [n, cards, hands, tricks] of [[2, 12, 4, 11], [3, 12, 3, 11], [5, 11, 5, 10]]) {
  const page = await newPage();
  await setup(page, { players: n, types: ['human', 'easy', 'easy', 'easy', 'easy'].slice(0, n), q: `seed=${n + 10}` });
  await page.waitForSelector('.hand .card.is-legal');
  check(`${n}p: ${n} seats with trump and regift, ${cards} cards in hand`, (await page.locator('.seat').count()) === n && (await page.locator('.seat .stat--trump').count()) === n && (await page.locator('.seat .stat--bank').count()) === n && (await page.locator('.hand .card').count()) === cards && (await page.getAttribute('.table', 'data-n')) === String(n));
  check(`${n}p: the status line says Hand 1 of ${hands} and the scores have ${hands} rows`, new RegExp(`Hand 1 of ${hands}`).test(await page.textContent('.status__line')) && (await page.locator('.side .pad tbody tr').count()) === hands);
  const s = await playCounting(page);
  check(`${n}p: ${hands} first presents, ${hands} hand summaries, the game ends`, s.presents === hands && s.summaries === hands && (await page.locator('.end--game').count()) === 1, JSON.stringify(s));
  check(`${n}p: the end screen ranks everyone and its scores have ${hands} hands`, (await page.locator('.ranking .rank').count()) === n && (await page.locator('.ranking .badge').count()) === n && (await page.locator('.rank.is-winner').count()) >= 1 && (await page.locator('.pad--end tbody tr').count()) === hands);
  check(`${n}p: the log has ${hands * tricks} trick lines`, (await logTricks(page)) === hands * tricks, `${await logTricks(page)}`);
  await page.close();
}

// ---------- pass and play: the first present in secret ----------
for (const [label, players, types, names, humans, hands] of [
  ['2 humans', 2, ['human', 'human'], ['Jean', 'Alan'], 2, 4],
  ['3 humans and a bot', 4, ['human', 'human', 'easy', 'human'], ['Jean', 'Alan', '', 'Charles'], 3, 4],
]) {
  const page = await newPage();
  await setup(page, { players, types, names, q: 'seed=2' });
  await page.waitForSelector('.cover');
  check(`${label}: the cover offers nothing but the button that reveals the hand`, (await page.locator('.cover button').count()) === 1 && (await page.locator('.cover [data-action=reveal]').count()) === 1);
  const s = await playCounting(page);
  check(`${label}: every human chooses every first present behind a cover (${humans * hands}), and nothing leaks behind one`, s.presents === humans * hands && s.covers >= humans * hands * 5 && s.coverLeaks === 0 && (await page.locator('.rank').count()) === players, JSON.stringify(s));
  await page.close();
}

// ---------- a dimmed card explains itself to the keyboard ----------
// (The first turn of a hand is the first present, where every card is legal, so play on until a card is dimmed.)
{
  const page = await newPage();
  await setup(page, { players: 4, q: 'seed=4' });
  await page.waitForSelector('.hand .card.is-legal');
  const blocked = page.locator('.hand .card.is-blocked');
  for (let i = 0; i < 80 && !(await blocked.count()); i++) {
    if (await page.locator('#continue').count()) await tryClick(page.locator('#continue'));
    else if (await page.locator('.hand .card.is-legal').count()) await tryClick(page.locator('.hand .card.is-legal').first());
    await page.waitForFunction(() => document.querySelector('.hand .card.is-legal, #continue'), null, { timeout: 30000 }).catch(() => {});
  }
  const found = await blocked.count();
  check('dimmed card: one turns up once a suit has to be followed', found > 0, `${found}`);
  if (found) {
    const held = await page.locator('.hand .card').count();
    const why = await blocked.first().getAttribute('title');
    await blocked.first().focus();
    await page.keyboard.press('Enter');
    await page.waitForTimeout(150);
    const note = (await page.textContent('#note')).trim();
    check('dimmed card: Enter on it says why it cannot be played', note.length > 0 && note === why && /^You must follow /.test(note), JSON.stringify({ note, why }));
    check('dimmed card: Enter on it plays nothing', (await page.locator('.hand .card').count()) === held, `${held} -> ${await page.locator('.hand .card').count()}`);
  }
  await page.close();
}

// ---------- the charity shop ----------
{
  const page = await newPage();
  await setup(page, { players: 4, q: 'seed=11' });
  await page.waitForSelector('.hand .card.is-legal');
  const panel = page.locator('details[data-panel=charity]');
  check('charity shop: the table says how big it is, and the panel at the side starts closed', (await page.textContent('.trick__meta')) === 'The charity shop: 0' && !(await panel.evaluate((d) => d.open)));
  await page.click('details[data-panel=charity] summary');
  await playHuman(page, 120000, { until: (s) => s.plays >= 5 });
  await page.waitForSelector('.hand .card.is-legal');
  const n = Number((await page.textContent('.trick__meta')).replace(/\D/g, ''));
  check('charity shop: after some tricks the opened panel stays open and lists exactly that many cards', n > 0 && await panel.evaluate((d) => d.open) && (await page.locator('details[data-panel=charity] .numchip').count()) === n, `${n}`);
  await shot(page, 'charity');
  await page.close();
}

// ---------- giving and regifting are shown ----------
{
  const page = await newPage(1280, 900);
  await setup(page, { players: 4, q: 'seed=11', delay: 800 });
  await page.waitForSelector('.hand .card.is-legal');
  await page.locator('.hand .card.is-legal').first().click();
  let sawGive = false; let sawRegift = false; let sawDecided = false;
  const t0 = Date.now();
  for (let i = 0; i < 12 && Date.now() - t0 < 60000;) {
    if (await page.locator('.fx-give').count()) sawGive = true;
    if (await page.locator('.fx-regift').count()) sawRegift = true;
    if (await page.locator('.tplay.is-winner').count()) sawDecided = true;
    const legal = page.locator('.hand .card.is-legal');
    if (await legal.count()) { await tryClick(legal.first()); i++; } else await page.waitForTimeout(40);
    if (sawGive && sawRegift && sawDecided) break;
  }
  check('animation: the trick winner is marked, the losers are given theirs, the winner regifts', sawGive && sawRegift && sawDecided, `give ${sawGive} regift ${sawRegift} winner ${sawDecided}`);
  await page.close();
}

const real = problems.filter((p) => !/fonts\.(googleapis|gstatic)\.com/.test(p));
check('console is clean (no errors, warnings, failed requests)', real.length === 0, real.slice(0, 5).join(' || '));

await browser.close();
close();
console.log(`screenshots: ${SHOTS}`);
done();
