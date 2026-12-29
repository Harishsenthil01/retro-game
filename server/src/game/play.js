// Raja Rani through the platform's eyes (platform/contract.js). A move is { accusedId, turn }: "you are the Rani".
import { randomInt } from 'node:crypto';
import { LIMITS, defaultConfig } from './config.js';
import { GameError, applyGuess, applyTimeout, candidates, dealRound, removePlayer, turnOf, viewRound } from './engine.js';
import { closeGame, closeRound, openGame } from './match.js';
import { tally } from './totals.js';

const dice = () => randomInt(2 ** 32) / 2 ** 32;
const nameOf = (s) => (id) => s.game.names[id];
const deal = (s, rng) => { s.round = dealRound({ number: s.game.history.length + 1, playerIds: s.here, config: s.game.config, rng }); };

/** What follows when a round may be over. */
function after(s) {
  if (s.round.phase === 'done') {
    closeRound(s.game, s.round, nameOf(s));
    if (s.here.length < LIMITS.minPlayers || s.game.history.length >= s.game.totalRounds) end(s);
  }
}
function end(s, early = false) {
  s.done = true;
  if (s.game.history.length) closeGame(s.game, { here: new Set(s.here), nameOf: nameOf(s), early });
}

export const play = {
  id: 'raja-rani',
  players: { min: LIMITS.minPlayers, max: LIMITS.maxRoles },
  /** `rng`: a number from 0 to 1, as in engine.js. */
  start({ playerIds, config = defaultConfig(), names = {}, rng = dice }) {
    const s = { game: openGame(config, playerIds.map((userId) => ({ userId, username: names[userId] ?? `Player ${userId}` }))), here: [...playerIds], round: null, done: false };
    deal(s, rng);
    return s;
  },
  turn: (s) => (!s.done && s.round.phase === 'seeking' ? s.round.seekerId : null),
  moves: (s, userId) => (play.turn(s) === userId ? candidates(s.round).map((accusedId) => ({ accusedId, turn: turnOf(s.round) })) : []),
  move(s, userId, move, { rng = dice } = {}) {
    if (s.done) throw new GameError('It is not time to guess.');
    applyGuess(s.round, { seekerId: userId, accusedId: Number(move?.accusedId), config: s.game.config, turn: Number(move?.turn), rng });
    after(s);
  },
  step(s, { rng = dice } = {}) {
    if (s.done) return;
    if (s.round.phase === 'reveal') s.round.phase = 'seeking';
    else if (s.round.phase === 'done') deal(s, rng);
  },
  timeUp(s) { applyTimeout(s.round); after(s); },
  leave(s, userId) {
    if (s.done || !s.here.includes(userId)) return;
    s.here = s.here.filter((id) => id !== userId);
    const running = s.round.phase !== 'done';
    if (running) removePlayer(s.round, userId);
    if (s.here.length < LIMITS.minPlayers) end(s); // a round that wasn't played to its end doesn't count
    else if (running) after(s);
  },
  stop: (s) => { if (!s.done) end(s, true); },
  over: (s) => s.done,
  early: (s) => !!s.game.early,
  winners: (s) => (s.game.standings ?? []).filter((x) => x.rank === 1).map((x) => x.userId),
  results: (s) => (s.game.standings ? tally(s.game) : []),
  view: (s, userId) => ({ round: viewRound(s.round, userId), totals: s.game.totals, history: s.game.history, standings: s.game.standings }),
};
