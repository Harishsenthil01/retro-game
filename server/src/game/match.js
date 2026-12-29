// One whole game of Raja Rani: rounds, what everybody has earned so far, and who is where at the end. A single round is engine.js.
import { roundResults } from './engine.js';

/** `players`: [{ userId, username }] */
export function openGame(config, players, now = Date.now()) {
  return {
    id: now,
    config,
    totalRounds: config.rounds,
    totals: Object.fromEntries(players.map((p) => [p.userId, 0])),
    names: Object.fromEntries(players.map((p) => [p.userId, p.username])), // also of those who leave
    history: [],
    standings: null,
    startedAt: now,
    finishedAt: null,
  };
}

/** The round is over: everybody gets what they have earned in it. */
export function closeRound(game, round, nameOf, now = Date.now()) {
  const results = roundResults(round).map((r) => ({ ...r, username: nameOf(r.userId) }));
  for (const r of results) game.totals[r.userId] = (game.totals[r.userId] ?? 0) + r.earned;
  game.history.push({ number: round.number, results, finishedAt: now });
}

/** The game is over. Whoever left keeps their name and money, but comes after everybody who stayed: a winner played to the end. */
export function closeGame(game, { here, nameOf, reason = null, early = false, now = Date.now() }) {
  const sorted = Object.entries(game.totals)
    .map(([id, total]) => ({ userId: Number(id), username: nameOf(Number(id)) ?? 'Player', total, left: !here.has(Number(id)) }))
    .sort((a, b) => a.left - b.left || b.total - a.total);
  let rank = 0;
  game.standings = sorted.map((s, i) => {
    if (i === 0 || s.total < sorted[i - 1].total || s.left !== sorted[i - 1].left) rank = i + 1;
    return { ...s, rank };
  });
  Object.assign(game, { finishedAt: now, endReason: reason, early });
}
