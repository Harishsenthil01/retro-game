// What is kept about friends. One module for every game: a game doesn't know that friends exist.
//
//   friendships   one row for two people, whoever asked: `low` is the smaller id, so there can never be two of them
//   friend_marks  favourites, which only their owner knows about
//   blocks        who doesn't want to hear from whom;  reports: what was said about somebody
//   invites       "come and play": one person asks another into a room, until it is over
//   played_with   how often two people have finished a match together, for each game, and when
//   notices       news that is not a request or an invitation: somebody said yes, somebody you invited is here
//   devices       where a notification can be sent
export const TABLES = `
ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS last_seen TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS invited_by INTEGER REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE users ADD COLUMN IF NOT EXISTS privacy JSONB NOT NULL DEFAULT '{}';
CREATE TABLE IF NOT EXISTS friendships (
  low      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  high     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status   TEXT NOT NULL CHECK (status IN ('asked', 'friends', 'refused')),
  asked_by INTEGER NOT NULL,
  since    TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (low, high),
  CHECK (low < high)
);
CREATE INDEX IF NOT EXISTS friendships_high ON friendships (high);
CREATE TABLE IF NOT EXISTS friend_marks (
  user_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  friend_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, friend_id)
);
CREATE TABLE IF NOT EXISTS blocks (
  user_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  other_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, other_id)
);
CREATE INDEX IF NOT EXISTS blocks_other ON blocks (other_id);
CREATE TABLE IF NOT EXISTS reports (
  id       SERIAL PRIMARY KEY,
  by_id    INTEGER REFERENCES users(id) ON DELETE SET NULL,
  about_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  reason   TEXT NOT NULL,
  text     TEXT NOT NULL DEFAULT '',
  at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS invites (
  id         SERIAL PRIMARY KEY,
  game       TEXT NOT NULL,
  room_code  TEXT NOT NULL,
  from_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  to_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status     TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'accepted', 'declined', 'cancelled', 'over')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL
);
-- One open invitation for a person and a room, however often somebody taps.
CREATE UNIQUE INDEX IF NOT EXISTS invites_once ON invites (to_id, game, room_code) WHERE status = 'open';
CREATE INDEX IF NOT EXISTS invites_from ON invites (from_id, status);
CREATE TABLE IF NOT EXISTS played_with (
  low     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  high    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  game    TEXT NOT NULL,
  times   INTEGER NOT NULL DEFAULT 1,
  last_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (low, high, game)
);
CREATE INDEX IF NOT EXISTS played_with_high ON played_with (high);
CREATE TABLE IF NOT EXISTS notices (
  id      SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind    TEXT NOT NULL,
  from_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  data    JSONB NOT NULL DEFAULT '{}',
  at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  read_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS notices_user ON notices (user_id, id DESC);
CREATE TABLE IF NOT EXISTS devices (
  token    TEXT PRIMARY KEY,
  user_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  platform TEXT NOT NULL,
  at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS devices_user ON devices (user_id);
`;

const pair = (a, b) => (a < b ? [a, b] : [b, a]);
/** The other one of two, in SQL. */
const other = (t) => `CASE WHEN ${t}.low = $1 THEN ${t}.high ELSE ${t}.low END`;

export function createSocialStore({ query, exec, one, many }) {
  return {
    ready: () => exec(TABLES),

    // ---------- people
    person: (id) => one('SELECT id, username, display_name, avatar, last_seen, privacy, preferences, created_at, suspended_at FROM users WHERE id = $1 AND deleted_at IS NULL', [id]),
    setAvatar: (id, avatar) => query('UPDATE users SET avatar = $2 WHERE id = $1', [id, avatar]),
    setPrivacy: (id, privacy) => query('UPDATE users SET privacy = privacy || $2::jsonb WHERE id = $1', [id, JSON.stringify(privacy)]),
    seen: (id) => query('UPDATE users SET last_seen = now() WHERE id = $1', [id]),
    /** By the beginning of a name. Whoever has blocked me isn't found. */
    search: (me, text, number) => many(
      `SELECT id, username, avatar FROM users u WHERE deleted_at IS NULL AND id <> $1 AND (lower(username) LIKE $2 ESCAPE '\\' OR id = $3)
         AND NOT EXISTS (SELECT 1 FROM blocks b WHERE b.user_id = u.id AND b.other_id = $1)
       ORDER BY id = $3 DESC, length(username), lower(username) LIMIT 20`,
      [me, `${text.toLowerCase().replace(/[\\%_]/g, '\\$&')}%`, number]),
    setInvitedBy: (id, by) => one('UPDATE users SET invited_by = $2 WHERE id = $1 AND invited_by IS NULL AND id <> $2 RETURNING id', [id, by]),
    invitedCount: async (id) => Number((await one('SELECT count(*) AS n FROM users WHERE invited_by = $1 AND deleted_at IS NULL', [id])).n),

    // ---------- friends
    friendship: (a, b) => one('SELECT * FROM friendships WHERE low = $1 AND high = $2', pair(a, b)),
    /** Asks, once: if the other one has asked meanwhile, their row stays, and the caller sees that. */
    ask: (from, to) => one(
      `INSERT INTO friendships (low, high, status, asked_by) VALUES ($1, $2, 'asked', $3)
       ON CONFLICT (low, high) DO UPDATE SET status = 'asked', asked_by = $3, since = now() WHERE friendships.status = 'refused' RETURNING *`, [...pair(from, to), from]),
    /** Only an open request of the other one can be answered. */
    answer: (me, from, status) => one(
      `UPDATE friendships SET status = $4, since = now() WHERE low = $1 AND high = $2 AND status = 'asked' AND asked_by = $3 RETURNING *`, [...pair(me, from), from, status]),
    cancelAsk: (me, to) => one(`DELETE FROM friendships WHERE low = $1 AND high = $2 AND status = 'asked' AND asked_by = $3 RETURNING *`, [...pair(me, to), me]),
    unfriend: async (a, b) => {
      await query('DELETE FROM friend_marks WHERE (user_id = $1 AND friend_id = $2) OR (user_id = $2 AND friend_id = $1)', [a, b]);
      return one('DELETE FROM friendships WHERE low = $1 AND high = $2 RETURNING *', pair(a, b));
    },
    /** Everybody I have something to do with: friends, and requests in both directions. */
    people: (me) => many(
      `SELECT u.id, u.username, u.avatar, u.last_seen, u.privacy, f.status, f.asked_by, f.since, (m.friend_id IS NOT NULL) AS favourite,
              p.times, p.last_at, p.last_game
         FROM friendships f JOIN users u ON u.id = ${other('f')} AND u.deleted_at IS NULL
         LEFT JOIN friend_marks m ON m.user_id = $1 AND m.friend_id = u.id
         LEFT JOIN LATERAL (SELECT sum(times)::int AS times, max(last_at) AS last_at, (array_agg(game ORDER BY last_at DESC))[1] AS last_game
                              FROM played_with w WHERE w.low = f.low AND w.high = f.high) p ON true
        WHERE (f.low = $1 OR f.high = $1) AND f.status <> 'refused' ORDER BY lower(u.username)`, [me]),
    friendIds: async (me) => (await many(`SELECT ${other('f')} AS id FROM friendships f WHERE (f.low = $1 OR f.high = $1) AND f.status = 'friends'`, [me])).map((r) => r.id),
    openAsks: async (me) => Number((await one(`SELECT count(*) AS n FROM friendships WHERE asked_by = $1 AND status = 'asked'`, [me])).n),
    mark: (me, friend, on) => (on
      ? query('INSERT INTO friend_marks (user_id, friend_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [me, friend])
      : query('DELETE FROM friend_marks WHERE user_id = $1 AND friend_id = $2', [me, friend])),

    // ---------- people one doesn't want
    block: (me, who) => query('INSERT INTO blocks (user_id, other_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [me, who]),
    unblock: (me, who) => query('DELETE FROM blocks WHERE user_id = $1 AND other_id = $2', [me, who]),
    blocked: (me) => many('SELECT u.id, u.username, u.avatar FROM blocks b JOIN users u ON u.id = b.other_id AND u.deleted_at IS NULL WHERE b.user_id = $1 ORDER BY lower(u.username)', [me]),
    /** Who has blocked me: I don't see them anywhere. */
    blockers: async (me) => (await many('SELECT user_id FROM blocks WHERE other_id = $1', [me])).map((r) => r.user_id),
    /** Which way a block goes between two people: 'mine', 'theirs' or null. */
    blockBetween: async (me, who) => {
      const rows = await many('SELECT user_id FROM blocks WHERE (user_id = $1 AND other_id = $2) OR (user_id = $2 AND other_id = $1)', [me, who]);
      return rows.some((r) => r.user_id === me) ? 'mine' : rows.length ? 'theirs' : null;
    },
    report: (by, about, reason, text) => query('INSERT INTO reports (by_id, about_id, reason, text) VALUES ($1, $2, $3, $4)', [by, about, reason, text]),
    reports: () => many(`SELECT r.id, r.reason, r.text, r.at, a.id AS about_id, a.username AS about, a.suspended_at IS NOT NULL AS suspended, b.username AS by FROM reports r JOIN users a ON a.id = r.about_id LEFT JOIN users b ON b.id = r.by_id ORDER BY r.id DESC LIMIT 100`),

    // ---------- "come and play"
    invite: ({ game, code, from, to, until }) => one(
      `INSERT INTO invites (game, room_code, from_id, to_id, expires_at) VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (to_id, game, room_code) WHERE status = 'open' DO UPDATE SET expires_at = $5 RETURNING *, (xmax = 0) AS fresh`, [game, code, from, to, until]),
    inviteById: (id) => one('SELECT * FROM invites WHERE id = $1', [id]),
    /** Only an open one can end, and only once: two phones of one person can't both say yes. */
    endInvite: (id, status) => one(`UPDATE invites SET status = $2 WHERE id = $1 AND status = 'open' RETURNING *`, [id, status]),
    openInvites: (me) => many(
      `SELECT i.*, u.username, u.avatar, i.from_id = $1 AS mine FROM invites i JOIN users u ON u.id = CASE WHEN i.from_id = $1 THEN i.to_id ELSE i.from_id END
        WHERE (i.from_id = $1 OR i.to_id = $1) AND i.status = 'open' ORDER BY i.id DESC LIMIT 50`, [me]),
    roomInvites: (game, code) => many(
      `SELECT DISTINCT ON (i.to_id) i.id, i.to_id, i.from_id, i.status, i.expires_at, u.username, u.avatar FROM invites i JOIN users u ON u.id = i.to_id
        WHERE i.game = $1 AND i.room_code = $2 ORDER BY i.to_id, i.id DESC`, [game, code]),
    dropInvitesBetween: (a, b) => query(`UPDATE invites SET status = 'cancelled' WHERE status = 'open' AND ((from_id = $1 AND to_id = $2) OR (from_id = $2 AND to_id = $1))`, [a, b]),

    // ---------- matches together
    async played(game, ids) {
      const people = [...new Set(ids)].sort((a, b) => a - b);
      const pairs = people.flatMap((a, i) => people.slice(i + 1).map((b) => ({ low: a, high: b })));
      if (!pairs.length) return;
      await query(
        `INSERT INTO played_with (low, high, game) SELECT x.low, x.high, $1 FROM jsonb_to_recordset($2::jsonb) AS x(low int, high int)
           JOIN users a ON a.id = x.low AND a.deleted_at IS NULL JOIN users b ON b.id = x.high AND b.deleted_at IS NULL
         ON CONFLICT (low, high, game) DO UPDATE SET times = played_with.times + 1, last_at = now()`, [game, JSON.stringify(pairs)]);
    },
    /** The last people I have finished a match with, and in what. Nobody who is blocked, in either direction. */
    recent: (me) => many(
      `SELECT * FROM (SELECT DISTINCT ON (u.id) u.id, u.username, u.avatar, p.game, p.last_at, sum(p.times) OVER (PARTITION BY u.id)::int AS times
         FROM played_with p JOIN users u ON u.id = ${other('p')} AND u.deleted_at IS NULL
        WHERE (p.low = $1 OR p.high = $1) AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.user_id = $1 AND b.other_id = u.id) OR (b.user_id = u.id AND b.other_id = $1))
        ORDER BY u.id, p.last_at DESC) z ORDER BY last_at DESC LIMIT 20`, [me]),
    havePlayed: async (a, b) => Boolean(await one('SELECT 1 AS x FROM played_with WHERE low = $1 AND high = $2 LIMIT 1', pair(a, b))),

    // ---------- news
    async notice(userId, kind, fromId, data = {}) {
      await query('INSERT INTO notices (user_id, kind, from_id, data) VALUES ($1, $2, $3, $4)', [userId, kind, fromId, JSON.stringify(data)]);
      await query('DELETE FROM notices WHERE user_id = $1 AND id <= (SELECT id FROM notices WHERE user_id = $1 ORDER BY id DESC OFFSET 50 LIMIT 1)', [userId]);
    },
    notices: (me) => many('SELECT n.id, n.kind, n.data, n.at, n.read_at IS NULL AS fresh, u.id AS "fromId", u.username, u.avatar FROM notices n LEFT JOIN users u ON u.id = n.from_id WHERE n.user_id = $1 ORDER BY n.id DESC LIMIT 50', [me]),
    readNotices: (me) => query('UPDATE notices SET read_at = now() WHERE user_id = $1 AND read_at IS NULL', [me]),

    // ---------- notifications
    addDevice: (token, userId, platform) => query('INSERT INTO devices (token, user_id, platform) VALUES ($1, $2, $3) ON CONFLICT (token) DO UPDATE SET user_id = $2, platform = $3, at = now()', [token, userId, platform]),
    dropDevice: (token) => query('DELETE FROM devices WHERE token = $1', [token]),
    devices: (userId) => many('SELECT token, platform FROM devices WHERE user_id = $1 ORDER BY at DESC LIMIT 8', [userId]),

    /** An account is deleted. Its row stays, empty (see db.js), so nothing here goes by itself. */
    async forget(id) {
      const me = Number(id);
      if (!Number.isInteger(me)) return;
      await exec(`DELETE FROM friendships WHERE low = ${me} OR high = ${me}; DELETE FROM friend_marks WHERE user_id = ${me} OR friend_id = ${me}; DELETE FROM blocks WHERE user_id = ${me} OR other_id = ${me};
        DELETE FROM reports WHERE about_id = ${me}; UPDATE reports SET by_id = NULL WHERE by_id = ${me}; DELETE FROM invites WHERE from_id = ${me} OR to_id = ${me}; DELETE FROM played_with WHERE low = ${me} OR high = ${me};
        DELETE FROM notices WHERE user_id = ${me} OR from_id = ${me}; DELETE FROM devices WHERE user_id = ${me}; UPDATE users SET invited_by = NULL WHERE invited_by = ${me};
        UPDATE users SET avatar = NULL, last_seen = NULL, invited_by = NULL, privacy = '{}' WHERE id = ${me};`);
    },
    /** Old invitations and news. */
    async sweep() {
      await query(`UPDATE invites SET status = 'over' WHERE status = 'open' AND expires_at < now()`);
      await query(`DELETE FROM invites WHERE created_at < now() - interval '30 days'`);
      await query(`DELETE FROM notices WHERE at < now() - interval '60 days'`);
    },
  };
}
