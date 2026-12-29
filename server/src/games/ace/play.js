// Ace in Cards through the platform's eyes (platform/contract.js). A move is { card, turn }.
import { LIMITS } from './config.js';
import { playable } from './deck.js';
import { advance, begin, createMatch, endMatch, leadSuit, playCard, removePlayer, timeUp, viewMatch } from './engine.js';
import { tally } from './record.js';

export const play = {
  id: 'ace',
  players: { min: LIMITS.minPlayers, max: LIMITS.maxPlayers },
  start: createMatch,
  turn: (m) => (m.phase === 'play' ? m.turnId : null),
  moves: (m, userId) => (m.phase === 'play' && m.turnId === userId ? playable(m.hands[userId], leadSuit(m)).map((card) => ({ card, turn: m.turn })) : []),
  move: (m, userId, move) => playCard(m, { ...move, userId }),
  step: (m, { rng } = {}) => (m.phase === 'deal' ? begin(m) : advance(m, { rng })),
  timeUp,
  leave: removePlayer,
  stop: (m) => endMatch(m),
  over: (m) => m.phase === 'done',
  early: (m) => m.result?.reason === 'host',
  winners: (m) => m.result?.winnerIds ?? [],
  results: (m) => (m.result && m.log.length ? tally(m) : []), // not one round was played to its end: that was no match
  view: viewMatch,
};
