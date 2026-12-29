// The games on Retro Game. To add one: put its rules, rooms and routes in a folder of its own and add
// it to GAMES. Accounts, sign-in, live connections, saved rooms and totals are shared, and no
// existing game has to change.
//
// A game module is { id, name, play, create(ctx) }. `play` is what the game can do, for the platform (platform/contract.js); a game
// that is missing something can't be registered. create() returns:
//   rooms                 a GameRooms (platform/rooms.js)
//   meta                  whatever the app needs to know about the game's options
//   publicRoutes, routes  (api, wrap) => adds web requests under /api/<id>/
//   events                (user) => { 'id:event': (payload) => reply }
//   summary               (userId) => { played, wins, winRate, details: [{ label, value }] }
//   sweep                 () => clears away what is old in the database, twice a day, if there is anything of the kind
// Voice chat comes with the platform: app.js gives every game's rooms their own voice line.
//
// Raja Rani was here first: it keeps its own rooms and routes exactly as they were (rooms.js and app.js). It fulfils the same
// contract (game/play.js), and shares accounts, the profile, ratings and results with the others.

import { register } from '../platform/contract.js';
import { play as rajaRani } from '../game/play.js';
import { ace } from './ace/index.js';
import { bingo } from './bingo/index.js';
import { cricket } from './cricket/index.js';
import { wwe } from './wwe/index.js';

export const GAMES = [wwe, bingo, ace, cricket];
/** What every game can do, by its id. */
export const PLAYS = Object.fromEntries([rajaRani, ...GAMES.map((g) => g.play)].map((p) => [p.id, register(p)]));

export async function createGames(ctx, list = GAMES) {
  const games = [];
  for (const g of list) games.push({ id: g.id, name: g.name, ...(await g.create({ ...ctx, timing: ctx.timing?.[g.id] })) });
  return games;
}

/** Raja Rani's own statistics in the shape every other game reports. */
export async function rajaRaniSummary(totals, userId) {
  const s = await totals.profile(userId);
  const guesses = s.correct + s.wrong;
  const rupees = (n) => `₹${Number(n).toLocaleString('en-IN')}`;
  return {
    played: s.games,
    wins: s.wins,
    draws: s.draws,
    winRate: s.win_rate,
    details: [
      { label: 'Money earned', value: rupees(s.earned) },
      { label: 'Best game', value: rupees(s.best_game) },
      { label: 'Rounds played', value: s.rounds },
      { label: 'Right guesses', value: guesses ? `${Math.round((s.correct / guesses) * 100)}%` : '–' },
    ],
  };
}
