// WWE Cards through the platform's eyes (platform/contract.js), and every other game at the same table. A move is { stat, turn }.
import { LIMITS } from './config.js';
import { advance, begin, callStat, callable, createMatch, endMatch, removePlayer, timeUp, viewMatch } from './engine.js';
import { tally } from './record.js';

export const tableOf = (id, limits = LIMITS) => ({
  id,
  players: { min: limits.minPlayers, max: limits.maxPlayers },
  start: (how) => createMatch({ limits, ...how }), // with the `cards` of a set and what they are compared by (`attributes`)
  turn: (m) => (m.phase === 'choose' ? m.callerId : null),
  moves: (m, userId) => (m.phase === 'choose' && m.callerId === userId ? callable(m, userId).map((stat) => ({ stat, turn: m.turn })) : []),
  move: (m, userId, move) => callStat(m, { userId, stat: String(move?.stat ?? ''), turn: Number(move?.turn) }),
  step: (m) => (m.phase === 'deal' ? begin(m) : advance(m)),
  timeUp,
  leave: removePlayer,
  stop: (m) => endMatch(m),
  over: (m) => m.phase === 'done',
  early: (m) => m.result?.reason === 'host',
  winners: (m) => m.result?.winnerIds ?? [],
  results: (m) => (m.result && m.log.length ? tally(m) : []), // everybody left before a single card was compared
  view: viewMatch,
});
export const play = tableOf('wwe');
