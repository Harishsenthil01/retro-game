// Paper Bingo through the platform's eyes (platform/contract.js). A move is { number, turn }.
import { LIMITS } from './config.js';
import { advance, begin, callNumber, createMatch, endMatch, remaining, removePlayer, timeUp, viewMatch } from './engine.js';
import { tally } from './record.js';

export const play = {
  id: 'bingo',
  players: { min: LIMITS.minPlayers, max: LIMITS.maxPlayers },
  start: createMatch,
  turn: (m) => (m.phase === 'choose' ? m.callerId : null),
  moves: (m, userId) => (m.phase === 'choose' && m.callerId === userId ? remaining(m).map((number) => ({ number, turn: m.turn })) : []),
  move: (m, userId, move) => callNumber(m, { number: move?.number, turn: move?.turn, userId }), // not `cause`: that is the clock's
  step: (m) => (m.phase === 'start' ? begin(m) : advance(m)),
  timeUp,
  leave: removePlayer,
  stop: (m) => endMatch(m),
  over: (m) => m.phase === 'done',
  early: (m) => m.result?.reason === 'host',
  winners: (m) => m.result?.winnerIds ?? [],
  results: (m) => (m.result && m.log.length ? tally(m) : []), // nobody called a number: that was no match
  view: viewMatch,
};
