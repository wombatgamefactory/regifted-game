// stats-game-browser.mjs - what is this game's own in the stored record, the stats screen, the analytics events and the
// bug report of the real page. The shared checks (the store, exports, events, bug report, blocked storage) are in
// tests/kit/stats-browser.mjs, which runs this file when it has finished (tests/game-support.mjs GAME_BROWSER_SUITES).
// Needs Playwright; prints SKIPPED without it, or exits 1 with --require. Run: node tests/stats-game-browser.mjs [--require]

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { suite } from './lib.mjs';
import { SWEEP } from './game-support.mjs';
import { requireChromium, serveRepo } from './kit/browser-lib.mjs';
import { pageKit } from './kit/page-kit.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { check, done } = suite('stats-game-browser');

const chromium = await requireChromium('stats-game-browser');
const { base: BASE, close } = await serveRepo(ROOT);
const browser = await chromium.launch();
const problems = [];
const K = pageKit({ browser, base: BASE, problems });
const { newPage, setup, playHuman, tryClick } = K;
const events = (page) => page.evaluate(() => (window.dataLayer || []).map((a) => Array.from(a)).filter((a) => a[0] === 'event'));
const blockOutside = (page) => page.context().route(/cdn-cookieyes\.com|googletagmanager\.com|google-analytics\.com/, (r) => r.abort());
// no word the publication sweep refuses may turn up in anything a player can save or send either
const banned = [...SWEEP.oldTitles, ...SWEEP.retiredWords.map((r) => r.word)].map((r) => new RegExp(r, 'i'));
const found = (text) => banned.filter((re) => re.test(text)).map((re) => (text.match(new RegExp(`.{0,30}(${re.source}).{0,10}`, 'i')) || [re.source])[0]);

{
  const page = await newPage(1280, 900);
  await blockOutside(page);
  await setup(page, { players: 2, types: ['easy', 'easy'], q: 'seed=71', delay: 0 });
  await page.waitForSelector('.end--game', { timeout: 90000 });
  await page.click('.end [data-action=open-stats]');
  await page.waitForSelector('.dialog .st');
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('regifted-stats-v1')).games);
  const g = stored[0];
  check('2p store: one record, 4 hands of 2 scores, 44 tricks, standard rules', stored.length === 1 && g.players === 2 && g.hands === 4 && g.hand_scores.length === 4 && g.hand_scores.every((h) => h.length === 2) && g.tricks === 44 && g.seats.length === 2 && g.rules_code === 'std' && Array.isArray(g.regift_sizes) && g.stuck_cards.length === 2 && g.charity_cards.length === 2, JSON.stringify(g).slice(0, 200));
  const text = await page.textContent('.dialog');
  check('2p stats: a "2 players" row, the sentence about level scores, its own label and no NaN', /2 players/.test(text) && /stuck with the fewest cards/.test(text) && /Stuck cards decided it/.test(text) && !/NaN|undefined/.test(text));
  const calls = await events(page);
  const ge = calls.filter((c) => c[1] === 'game_end').map((c) => c[2]);
  const gs = calls.filter((c) => c[1] === 'game_start').map((c) => c[2]);
  check('2p analytics: game_start sends player_count 2, no humans, two bots and standard rules', gs.length === 1 && gs[0].player_count === 2 && gs[0].human_players === 0 && gs[0].bot_players === 2 && gs[0].rules_code === 'std', JSON.stringify(gs));
  const he = calls.filter((c) => c[1] === 'hand_end').map((c) => c[2]);
  check('2p analytics: four hand_end events of 11 tricks, then game_end with hands 4, tricks 44 and the trump share', he.length === 4 && he.every((h) => h.tricks === 11) && ge.length === 1 && ge[0].player_count === 2 && ge[0].hands === 4 && ge[0].tricks === 44 && ge[0].winning_score === g.winning_score && Number.isInteger(ge[0].trump_trick_pct) && ge[0].trump_trick_pct >= 0 && ge[0].trump_trick_pct <= 100 && ge[0].game_name === 'regifted', JSON.stringify(ge));
  const [csv] = await Promise.all([page.waitForEvent('download'), page.click('.dialog [data-action=export-csv]')]);
  const exported = fs.readFileSync(await csv.path(), 'utf8');
  check('2p: the stored record, the CSV, the events and the stats screen use the game\'s own words', exported.startsWith('date,') && found(JSON.stringify([stored, calls]) + exported + text).length === 0, found(JSON.stringify([stored, calls]) + exported + text).slice(0, 3).join(' | '));
  await page.close();
}

// ---------- a game in progress: the bug report, then leaving it ----------
{
  const page = await newPage(1280, 900);
  await blockOutside(page);
  await setup(page, { players: 4, q: 'seed=21', delay: 0 });
  await page.waitForSelector('.hand .card.is-legal');
  await playHuman(page, 90000, { until: (s) => s.plays >= 5 });
  await page.waitForSelector('.hand .card.is-legal');
  await page.click('#bug-button');
  await page.waitForSelector('#bug-form');
  await page.fill('#bug-form [name=title]', 'Test report');
  const [download] = await Promise.all([page.waitForEvent('download'), tryClick(page.locator('#bug-form button[type=submit]'))]);
  await download.path();
  const reports = await page.evaluate(() => JSON.parse(localStorage.getItem('regifted-bugreports-v1')));
  const rep = reports[0];
  const json = JSON.stringify(rep);
  const hasError = (x) => !!x && typeof x === 'object' && (Object.keys(x).includes('error') || Object.values(x).some(hasError));
  check('mid-game bug report: saved, with state, diagnostics and the plays, and no "error" section', reports.length === 1 && rep.id.startsWith('regifted-') && !!rep.diagnostics && rep.diagnostics.legalCards.length > 0 && rep.actionLog.some((e) => e.kind === 'present-chosen') && rep.actionLog.some((e) => e.kind === 'trick-won') && !hasError(rep), json.slice(0, 300));
  check('mid-game bug report: in the game\'s own words throughout', banned.length > 0 && found(json).length === 0, found(json).slice(0, 3).join(' | '));
  await page.keyboard.press('Escape');
  page.once('dialog', (d) => d.accept()); // "Leave this game and go back to setup?"
  await page.click('.topbar [data-action=quit]');
  await page.waitForSelector('#setup-form');
  const calls = await events(page);
  const left = calls.filter((c) => c[1] === 'game_abandoned').map((c) => c[2]);
  check('leaving a game in progress: one game_abandoned, with its tricks and no trump share', left.length === 1 && left[0].game_name === 'regifted' && left[0].tricks >= 4 && !('trump_trick_pct' in left[0]) && !calls.some((c) => c[1] === 'game_end'), JSON.stringify(left));
  await page.close();
}

check('no page errors or console errors', problems.filter((p) => !/fonts\.|googletagmanager|cookieyes|Failed to load resource|request failed/.test(p)).length === 0, problems.slice(0, 3).join(' | '));
await browser.close();
close();
done();
