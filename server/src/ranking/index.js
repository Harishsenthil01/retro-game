// Ranking lists, results and awards, for every game alike. What a match does to anybody's numbers is decided in platform/gameStore.js
// at the moment it ends; this module only reads that, puts people in order, and tells their phones. A phone can ask, and nothing else:
// there is no address that takes a rating, a result, XP or an achievement.
import { START } from '../platform/rating.js';
import { PlayError } from '../platform/errors.js';
import { ACHIEVEMENTS, XP, earned, levelOf, xpOf } from './awards.js';

const TOP = 50;
const KEPT = 90; // days
const COLUMNS = 'game, played, wins, draws, rating, rated, peak, streak, best_streak';

/**
 * sql       the database;  emit (userId, event, payload)
 * games     the ids of all games
 * friends   async (userId) → ids;  shy  async (userId) → ids of people this player must not see (they have blocked them)
 */
export function createRanking({ sql, emit = () => {}, games, friends = async () => [], shy = async () => [] }) {
  const { query, one, many } = sql;
  const rowsOf = (userId) => many(`SELECT ${COLUMNS} FROM player_totals WHERE user_id = $1 AND game = ANY($2::text[])`, [userId, games]);
  const known = (game) => { if (!games.includes(game)) throw new PlayError('No such game.', 404); return game; };

  /** The numbers of one game, as every page shows them. */
  const numbers = (r) => ({
    rating: r?.rated ? r.rating : null, rated: r?.rated ?? 0, peak: r?.peak ?? null, played: r?.played ?? 0, wins: r?.wins ?? 0, draws: r?.draws ?? 0,
    losses: r ? r.played - r.wins - r.draws : 0, winRate: r?.played ? Math.round((r.wins / r.played) * 100) : 0, streak: r?.streak ?? 0, bestStreak: r?.best_streak ?? 0,
  });

  /** Writes down what is new. Once each, however often it is asked. */
  async function grant(userId, ids) {
    if (!ids.length) return [];
    return (await many('INSERT INTO achievements (user_id, id) SELECT u.id, x FROM users u, unnest($2::text[]) x WHERE u.id = $1 AND u.deleted_at IS NULL ON CONFLICT DO NOTHING RETURNING id', [userId, ids])).map((r) => r.id);
  }

  /** Everything about one player: XP and level, achievements, and every game by itself. */
  async function about(userId) {
    const rows = await rowsOf(userId);
    await grant(userId, earned(rows, games.length)); // for those who played before there were achievements
    const has = new Map((await many('SELECT id, at FROM achievements WHERE user_id = $1', [userId])).map((r) => [r.id, r.at]));
    const xp = xpOf(rows);
    return {
      xp, ...levelOf(xp),
      games: Object.fromEntries(games.map((id) => [id, numbers(rows.find((r) => r.game === id))])),
      achievements: ACHIEVEMENTS.map(({ id, need, have }) => ({ id, at: has.get(id) ?? null, need: need ?? games.length, have: has.has(id) ? need ?? games.length : Math.min(have(rows), need ?? games.length) })),
    };
  }

  const IN = `t.game = $1 AND t.rated > 0 AND u.deleted_at IS NULL AND u.suspended_at IS NULL`;
  const OPEN = `coalesce(u.privacy->>'ranked', 'true') <> 'false'`; // whoever doesn't want to stand in the list for everybody

  /** The best ones, and where I am. `of`: 'friends' or 'all'. */
  async function list(user, game, of) {
    known(game);
    const mine = of === 'friends';
    const circle = mine ? [user.id, ...await friends(user.id)] : null;
    const who = mine ? 'u.id = ANY($2::int[])' : `${OPEN} AND $2::int[] IS NULL`;
    const hidden = new Set(await shy(user.id));
    const rows = await many(
      `SELECT * FROM (SELECT u.id, u.username, u.display_name, u.avatar, ${COLUMNS.split(', ').map((c) => `t.${c}`).join(', ')}, rank() OVER (ORDER BY t.rating DESC)::int AS place
         FROM player_totals t JOIN users u ON u.id = t.user_id WHERE ${IN} AND ${who}) z ORDER BY place, rated DESC, id LIMIT ${TOP + 20}`, [game, circle]);
    const line = (r) => ({ place: r.place, id: r.id, username: r.username, displayName: r.display_name ?? null, avatar: r.avatar ?? null, me: r.id === user.id, ...numbers(r) });
    const own = rows.find((r) => r.id === user.id) ?? await one(
      `SELECT u.id, u.username, u.display_name, u.avatar, ${COLUMNS.split(', ').map((c) => `t.${c}`).join(', ')}, ${OPEN} AS open,
              (SELECT count(*)::int + 1 FROM player_totals o JOIN users p ON p.id = o.user_id WHERE o.game = $1 AND o.rated > 0 AND p.deleted_at IS NULL AND p.suspended_at IS NULL AND coalesce(p.privacy->>'ranked', 'true') <> 'false' AND o.rating > t.rating) AS place
         FROM player_totals t JOIN users u ON u.id = t.user_id WHERE ${IN} AND u.id = $2`, [game, user.id]);
    return { game, of: mine ? 'friends' : 'all', list: rows.filter((r) => !hidden.has(r.id)).slice(0, TOP).map(line), me: own ? { ...line(own), place: own.open === false ? null : own.place } : null };
  }

  const shape = (r) => ({ id: r.match_id, game: r.game, endedAt: r.ended_at, place: r.place, of: r.players, outcome: r.outcome, gone: r.gone, rated: r.rated, before: r.before, after: r.after });

  /** My last matches in a game, with who else was there. */
  async function results(user, game) {
    const mine = await many('SELECT * FROM match_results WHERE user_id = $1 AND game = $2 ORDER BY ended_at DESC, match_id LIMIT 20', [user.id, known(game)]);
    const others = await many(
      `SELECT r.match_id, r.place, r.gone, u.id, u.username, u.avatar, u.deleted_at FROM match_results r JOIN users u ON u.id = r.user_id WHERE r.match_id = ANY($1::text[]) AND r.user_id <> $2 ORDER BY r.place NULLS LAST, u.id`,
      [mine.map((r) => r.match_id), user.id]);
    return { game, results: mine.map((r) => ({ ...shape(r), others: others.filter((o) => o.match_id === r.match_id).map((o) => ({ id: o.id, username: o.username, avatar: o.avatar ?? null, place: o.place })) })) };
  }

  /** My newest match in a game, for a phone that wasn't connected at the moment it ended. */
  async function last(user, game) {
    const r = await one(`SELECT * FROM match_results WHERE user_id = $1 AND game = $2 AND ended_at > now() - interval '2 hours' ORDER BY ended_at DESC LIMIT 1`, [user.id, known(game)]);
    return { result: r ? await told(user.id, shape(r), []) : null };
  }

  /** What a match did to somebody, for the page after it. */
  async function told(userId, match, news, rows) {
    const total = xpOf(rows ?? await rowsOf(userId));
    const gained = XP.match + (match.outcome === 'win' ? XP.win : match.outcome === 'draw' ? XP.draw : 0);
    return { ...match, xp: { gained, total, ...levelOf(total), up: levelOf(total).level > levelOf(total - gained).level }, achievements: news };
  }

  return {
    about, list, results, last,
    /** A match has been counted (platform/gameStore.js): new achievements, and everybody hears what it did to them. */
    async played({ game, id, players }) {
      await Promise.all(players.map(async ({ userId, ...match }) => {
        const rows = await rowsOf(userId);
        const news = await grant(userId, earned(rows, games.length, match));
        emit(userId, 'rank:result', await told(userId, { id, game, ...match }, news, rows));
      }));
    },
    /** Under /api/rank/, for people who are signed in. */
    routes(api, wrap) {
      const send = (fn) => wrap(async (req, res) => res.json(await fn(req.user, req)));
      api.get('/', send((u) => about(u.id)));
      api.get('/:game', send((u, req) => list(u, req.params.game, req.query.of)));
      api.get('/:game/results', send((u, req) => results(u, req.params.game)));
      api.get('/:game/last', send((u, req) => last(u, req.params.game)));
    },
    /** Results are kept for 90 days; numbers and ratings stay. */
    sweep: () => query(`DELETE FROM match_results WHERE ended_at < now() - interval '${KEPT} days'`),
  };
}

export { START };
