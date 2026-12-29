// What is saved for the games on Retro Game: the rooms that are open, how matches ended, and what every player has done and how
// good they are (rating.js). Every game shares these tables and is told apart by its id, so a new game needs no new ones, and
// gets its own numbers, rating, places and results without doing anything for it. The course of a match isn't kept.
import { randomUUID } from 'node:crypto';
import { AGAIN, START, outcome, rate } from './rating.js';

/** How two numbers of the same name go together: under `max:…` the higher one stays, under `min:…` the lower one, all others are added. */
const TOGETHER = `(SELECT coalesce(jsonb_object_agg(k, CASE left(k, 4) WHEN 'max:' THEN greatest(a, b) WHEN 'min:' THEN least(a, b) ELSE coalesce(a, 0) + coalesce(b, 0) END), '{}'::jsonb)
  FROM (SELECT coalesce(o.key, n.key) AS k, o.value::numeric AS a, n.value::numeric AS b FROM jsonb_each_text(t.stats) o FULL JOIN jsonb_each_text(excluded.stats) n ON o.key = n.key) z)`;

/** The same for one player's matches in a list. */
function addUp(all) {
  const sum = {};
  for (const stats of all) {
    for (const [k, v] of Object.entries(stats)) sum[k] = !(k in sum) ? v : k.startsWith('max:') ? Math.max(sum[k], v) : k.startsWith('min:') ? Math.min(sum[k], v) : sum[k] + v;
  }
  return sum;
}
const numbersOnly = (stats) => Object.fromEntries(Object.entries(stats ?? {}).filter(([, v]) => Number.isFinite(v)));

export function createGameStore(sql, game) {
  const { query, one, many } = sql;

  /** One statement: all of it is written, or nothing. `once`: only if this has never been done before. */
  const write = (rows, once) => query(
    `${once ? `WITH first AS (INSERT INTO app_meta (key, value) VALUES ('totals:' || $1, 'done') ON CONFLICT (key) DO NOTHING RETURNING key)` : ''}
     INSERT INTO player_totals AS t (user_id, game, played, wins, best, stats)
     SELECT u.id, $1::text, x.played, x.wins, x.best, x.stats
       FROM jsonb_to_recordset($2::jsonb) AS x("userId" int, played int, wins int, best int, stats jsonb)
       JOIN users u ON u.id = x."userId" AND u.deleted_at IS NULL
      ${once ? 'WHERE EXISTS (SELECT 1 FROM first)' : ''}
     ON CONFLICT (user_id, game) DO UPDATE SET played = t.played + excluded.played, wins = t.wins + excluded.wins, best = greatest(t.best, excluded.best), stats = ${TOGETHER}`,
    [game, JSON.stringify(rows)],
  );

  return {
    // ---- live rooms (snapshot of the state held in memory)
    saveRoom(room) {
      return query(
        `INSERT INTO game_rooms (code, game, host_id, status, state, updated_at) VALUES ($1, $2, $3, $4, $5, now())
         ON CONFLICT (code) DO UPDATE SET host_id = $3, status = $4, state = $5, updated_at = now() WHERE game_rooms.game = $2`,
        [room.code, game, room.hostId, room.status, JSON.stringify(room)],
      );
    },
    deleteRoom(code) {
      return query('DELETE FROM game_rooms WHERE code = $1 AND game = $2', [code, game]);
    },
    async loadRooms(maxAgeHours = 24) {
      await query(`DELETE FROM game_rooms WHERE game = $1 AND updated_at < now() - ($2 || ' hours')::interval`, [game, String(maxAgeHours)]);
      return (await many('SELECT state FROM game_rooms WHERE game = $1', [game])).map((r) => r.state);
    },

    // ---- what everybody has done
    /**
     * A match is over, and everything that follows from it is written at once, or nothing. `players`: the results of the game
     * (platform/contract.js). `match`: { id, code, startedAt, endedAt, early }. However often this is called for a match, it
     * counts once. Gives back what it did to everybody: [{ userId, place, of, outcome, rated, before, after }], or [] the second time.
     */
    async add(players, { id = randomUUID(), code = null, startedAt = null, endedAt = Date.now(), early = false } = {}) {
      const ids = players.map((p) => p.userId);
      const was = new Map((await many('SELECT user_id, rating, rated FROM player_totals WHERE game = $1 AND user_id = ANY($2::int[])', [game, ids])).map((r) => [r.user_id, r]));
      const met = new Map(early ? [] : (await many(
        `SELECT a.user_id AS low, b.user_id AS high, count(*)::int AS n FROM match_results a JOIN match_results b ON b.match_id = a.match_id AND b.user_id > a.user_id
          WHERE a.game = $1 AND a.rated AND b.rated AND a.user_id = ANY($2::int[]) AND b.user_id = ANY($2::int[]) AND a.ended_at > now() - interval '24 hours' GROUP BY 1, 2`, [game, ids],
      )).map((r) => [`${r.low}:${r.high}`, r.n]));
      const counts = (a, b) => (met.get(`${Math.min(a, b)}:${Math.max(a, b)}`) ?? 0) < AGAIN;
      const ranks = players.map((p) => p.rank);
      const next = early || ranks.some((r) => !r) ? new Map() : rate(players.map((p) => ({ userId: p.userId, rank: p.rank, rating: was.get(p.userId)?.rating, rated: was.get(p.userId)?.rated ?? 0 })), counts);
      const rows = players.map(({ userId, rank, score, stats, gone }) => ({
        userId, place: rank ?? null, outcome: outcome(rank, ranks), score: Math.round(score ?? 0), gone: !!gone, stats: numbersOnly(stats),
        rated: next.has(userId), before: was.get(userId)?.rating ?? START, after: next.get(userId) ?? was.get(userId)?.rating ?? START,
      }));
      const done = await many(
        `WITH x AS (SELECT u.id AS user_id, j.* FROM jsonb_to_recordset($2::jsonb) AS j("userId" int, place int, outcome text, score int, gone boolean, stats jsonb, rated boolean, before int, after int)
                      JOIN users u ON u.id = j."userId" AND u.deleted_at IS NULL),
              fresh AS (INSERT INTO match_results (match_id, user_id, game, started_at, ended_at, place, players, outcome, score, gone, rated, before, after)
                        SELECT $3, user_id, $1, $4::timestamptz, $5::timestamptz, place, $6::int, outcome, score, gone, rated, before, after FROM x ON CONFLICT DO NOTHING RETURNING user_id),
              sums AS (INSERT INTO player_totals AS t (user_id, game, played, wins, draws, best, stats, rating, rated, peak, streak, best_streak)
                       SELECT x.user_id, $1, 1, (outcome = 'win')::int, (outcome = 'draw')::int, score, stats, CASE WHEN rated THEN after END, rated::int, CASE WHEN rated THEN after END, (outcome = 'win')::int, (outcome = 'win')::int
                         FROM x JOIN fresh ON fresh.user_id = x.user_id
                       ON CONFLICT (user_id, game) DO UPDATE SET played = t.played + 1, wins = t.wins + excluded.wins, draws = t.draws + excluded.draws, best = greatest(t.best, excluded.best), stats = ${TOGETHER},
                         rating = coalesce(excluded.rating, t.rating), rated = t.rated + excluded.rated, peak = greatest(t.peak, excluded.peak),
                         streak = CASE WHEN excluded.wins = 1 THEN t.streak + 1 WHEN excluded.draws = 1 THEN t.streak ELSE 0 END,
                         best_streak = greatest(t.best_streak, CASE WHEN excluded.wins = 1 THEN t.streak + 1 ELSE 0 END) RETURNING 1)
         SELECT user_id FROM fresh`,
        [game, JSON.stringify(rows), id, startedAt && new Date(startedAt).toISOString(), new Date(endedAt).toISOString(), players.length],
      );
      const counted = new Set(done.map((r) => r.user_id));
      const result = rows.filter((r) => counted.has(r.userId)).map(({ userId, place, outcome: how, rated, before, after, gone }) => ({ userId, place, of: players.length, outcome: how, gone, rated, before, after }));
      if (result.length) sql.onMatch?.({ game, id, code, early, players: result }); // friends (social/) and awards (ranking/) want to know
      return result;
    },
    /** { played, wins, draws, winRate, best, stats } */
    async totals(userId) {
      const { played = 0, wins = 0, draws = 0, best = 0, stats = {} } = (await one('SELECT played, wins, draws, best, stats FROM player_totals WHERE user_id = $1 AND game = $2', [userId, game])) ?? {};
      return { played, wins, draws, best, winRate: played ? Math.round((wins / played) * 100) : 0, stats };
    },
    /**
     * Until 25 December 2026 every match was kept. The first time the server starts after that, they are added up as well,
     * so that nobody loses anything. Their records stay in the database untouched. `read`: () → [{ userId, played, wins, best, stats }]
     */
    async takeOver(read) {
      if (await one("SELECT 1 AS done FROM app_meta WHERE key = 'totals:' || $1", [game])) return;
      const people = new Map();
      for (const row of await read()) people.set(row.userId, [...(people.get(row.userId) ?? []), row]);
      const sum = (rows, key) => rows.reduce((n, r) => n + r[key], 0);
      await write([...people].map(([userId, rows]) => ({ userId, played: sum(rows, 'played'), wins: sum(rows, 'wins'), best: Math.max(...rows.map((r) => r.best)), stats: addUp(rows.map((r) => numbersOnly(r.stats))) })), true);
    },
    /** `numbers`: what this game adds up, out of the stats that were kept with a match. */
    oldMatches: (numbers) => async () => (await many(
      'SELECT me.user_id, me.score, me.rank, me.stats FROM match_players me JOIN matches m ON m.id = me.match_id WHERE m.game = $1 AND m.ended_at IS NOT NULL', [game],
    )).map((r) => ({ userId: r.user_id, played: 1, wins: r.rank === 1 ? 1 : 0, best: r.score ?? 0, stats: numbers(r.stats ?? {}) })),
  };
}
