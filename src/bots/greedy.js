// greedy.js - the "greedy" bot, a simulator ARCHETYPE (id 'greedy'). Not offered in the UI menus
// (offered: false) but registered, so the simulator can seat it: --seats=greedy,timed,... uses ids from botLevels().
//
// Greedy is timed.js with one change: it wants to regift as soon as it has any card in its line, instead of
// waiting for a full line or the end of the hand (the "does timing your regift matter?" test).
// Everything else (first present, leading, what to lose with, order among equals) is shared with the timed bot.

import { chooseTimedFromView } from './timed.js';

export const greedyBot = {
  id: 'greedy',
  label: 'Greedy',
  offered: false,
  chooseAction(view) {
    return chooseTimedFromView('greedy', view);
  },
};
