// landing.js - the game's parts of the setup page: the hero art, the at-a-glance strip and How to play (the page shell,
// src/kit/landing.js, writes the page, the tag line and the setup form round them). The words are in src/game/words.js.
// Pure string builders: no DOM.

import { COLOURS } from '../engine/index.js';
import * as W from '../game/words.js';
import { assetUrl, img, glyphImg, esc } from './assets.js';

const ICON_PLAYERS = '<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="13" cy="12" r="6" fill="#1F422D"/><path d="M3 34c0-7 4.5-12 10-12s10 5 10 12z" fill="#1F422D"/><circle cx="28" cy="12" r="6" fill="#A3262E"/><path d="M18 34c0-7 4.5-12 10-12s10 5 10 12z" fill="#A3262E"/></svg>';
const ICON_TIME = '<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="15" fill="none" stroke="#1F422D" stroke-width="3"/><path d="M20 10v10l7 4" stroke="#A3262E" stroke-width="3.2" stroke-linecap="round" fill="none"/></svg>';
const ICON_AGE = '<svg viewBox="0 0 40 40" aria-hidden="true"><rect x="7" y="5" width="20" height="28" rx="3" fill="#1F422D" transform="rotate(-10 17 19)"/><rect x="14" y="8" width="20" height="28" rx="3" fill="#A3262E" stroke="#D49628" stroke-width="1.5" transform="rotate(8 24 22)"/></svg>';

export const STRIP = [
  { icon: ICON_PLAYERS, value: W.AT_A_GLANCE.players, label: 'Players' },
  { icon: ICON_TIME, value: W.AT_A_GLANCE.minutes, label: 'Minutes' },
  { icon: ICON_AGE, value: W.AT_A_GLANCE.ages, label: 'Ages' },
];

/** The hero art: the wide picture from tablet widths up, the box cover on a phone. */
export function heroHtml() {
  const wide = assetUrl('hero-wide');
  const source = wide ? `<source media="(min-width: 700px)" srcset="${wide}">` : '';
  const fallback = img('key-art-main', { alt: W.HERO_ALT, cls: 'hero__img', label: W.GAME_NAME, w: 1000, h: 747 });
  return `<div class="hero__art"><picture>${source}${fallback}</picture></div>`;
}

export function howToPlayHtml() {
  const presents = COLOURS.map((c) => `<li>${glyphImg(c, 'how__glyph')}<span><b>${esc(W.PRESENTS[c].present)}</b> <small>${esc(W.PRESENTS[c].colour)}</small></span></li>`).join('');
  return W.howToPlayHtml(presents, W.RULEBOOK_URL);
}
