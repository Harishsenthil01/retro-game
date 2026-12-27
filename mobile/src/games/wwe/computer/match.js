/**
 * WWE Cards against the computer: how the shared match host (platform/computer/soloMatch.js) plays it. Cricket Cards
 * is played by the same rules and gets a host of its own (games/cricket/match.js).
 */
import { createSoloMatch } from '../../../platform/computer/soloMatch.js';
import { LIMITS, PACE, sanitizeConfig } from '../local/config.js';
import { advance, begin, callStat, createMatch, endMatch, timeUp, viewMatch } from '../local/engine.js';
import { PlayError } from '../local/host.js';
import { strengths, WWEAIAdapter } from './WWEAIAdapter.js';

const KEEP_LOG = 30;

/**
 * limits  those of the game (local/config.js, LIMITS)
 * readMs  how long you get to read your new card before a computer plays; 0: it plays straight away
 */
export const createSolo = (id, { limits = LIMITS, readMs = 0 } = {}) => createSoloMatch({
  id,
  minPlayers: limits.minPlayers,
  maxPlayers: limits.maxPlayers,
  adapter: new WWEAIAdapter(),
  grace: PACE.graceMs,
  /** `deck`: { id, name, attributes, cards } (see local/cards.js). */
  create({ ids, rules, deck }) {
    const { config, errors } = sanitizeConfig({ ...rules, maxPlayers: undefined }, limits);
    if (errors.length) throw new PlayError(errors[0]);
    const match = createMatch({ playerIds: ids, cards: deck.cards, attributes: deck.attributes, config, limits });
    const set = { id: deck.id, name: deck.name, format: deck.format };
    return { match, config, extra: { ...strengths(deck), set } };
  },
  step: (m) => (m.phase === 'deal' ? PACE.dealMs : m.phase === 'reveal' ? PACE.revealMs + m.showdown.plays.length * PACE.cardMs : null),
  readMs,
  // The card you hold, once for each comparison it can be used in.
  read: (m, id) => (readMs && m.phase === 'choose' && m.contenders.includes(id) ? `${m.round}.${m.tieBreak}.${m.decks[id][0]}` : null),
  go: (m) => (m.phase === 'deal' ? begin(m) : advance(m)),
  turnOf: (m) => (m.phase === 'choose' ? m.callerId : null),
  play: (m, id, move) => callStat(m, { userId: id, turn: m.turn, ...(typeof move === 'string' ? { stat: move } : move) }),
  timeUp: (m) => timeUp(m),
  seconds: (config) => config.turnSeconds,
  view: viewMatch,
  done: (m) => m.phase === 'done',
  out: (m, id) => m.out.some((o) => o.userId === id),
  end(m) {
    if (!m.log.length) return false;
    endMatch(m, 'host');
    return true;
  },
  won: (m, id) => m.result.winnerIds.includes(id),
  tidy(m) { if (m.log.length > KEEP_LOG * 2) m.log.splice(0, m.log.length - KEEP_LOG); },
  table: ({ me, view, players, config, level, extra, held, thinking, startedAt, finishedAt, match }) => ({
    game: id,
    solo: true,
    code: null,
    me,
    hostId: me,
    status: match.phase === 'done' ? 'finished' : 'playing',
    config,
    level,
    set: { ...extra.set, attributes: match.attributes },
    paused: held,
    thinking,
    minPlayers: limits.minPlayers,
    players: players.map((p) => ({ userId: p.id, username: p.name, computer: !!p.computer, hue: p.hue, ready: true, online: true })),
    waiting: null,
    match: { ...view, names: Object.fromEntries(players.map((p) => [p.id, p.name])), startedAt, finishedAt },
  }),
});

/** Before a computer plays you have this long to read your new card, on every level and with every clock (games/cricket/match.js has the same). */
export const READ_MS = 15_000;
export const solo = createSolo('wwe', { readMs: READ_MS });
