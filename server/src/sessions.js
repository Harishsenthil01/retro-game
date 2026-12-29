// Who is signed in, and on which phone. Every phone has a session of its own with two tokens:
//
//   access token    for every request and connection. A signed note (JWT) that is only good for 15 minutes.
//   refresh token   only for getting a new access token. A random word, good once; the database has nothing but its hash. With every
//                   use the phone gets the next one (rotation).
//
// Whoever copies a refresh token doesn't get far: as soon as both of them have used it, the server sees one that was already used,
// and ends the session for both. A phone that never got the answer, because the line broke, may use its old one again: the server
// knows by `confirmed` whether the phone has ever used what it was given.
import crypto from 'node:crypto';

export const ACCESS_SECONDS = Number(process.env.ACCESS_MINUTES) > 0 ? Number(process.env.ACCESS_MINUTES) * 60 : 15 * 60;
const DAYS = Number(process.env.REFRESH_DAYS) > 0 ? Number(process.env.REFRESH_DAYS) : 60; // since it was last used
const MOST = 10; // phones for one player; the one that wasn't used for the longest time goes

export const TABLES = `
CREATE TABLE IF NOT EXISTS sessions (
  id            TEXT PRIMARY KEY,
  user_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash    TEXT NOT NULL,                     -- of the refresh token that is good now
  previous_hash TEXT,                              -- and of the one before it
  generation    INTEGER NOT NULL DEFAULT 1,        -- goes up with every new refresh token
  confirmed     BOOLEAN NOT NULL DEFAULT false,    -- the phone has used what belongs to this generation, so it has it
  device        TEXT NOT NULL DEFAULT '',
  app           TEXT NOT NULL DEFAULT '',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  used_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at    TIMESTAMPTZ NOT NULL,
  ended_at      TIMESTAMPTZ,
  ended_why     TEXT                               -- 'signed_out', 'password', 'reused', 'elsewhere', 'too_many', 'suspended'
);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions (user_id, used_at DESC) WHERE ended_at IS NULL;
`;

const hashOf = (word) => crypto.createHash('sha256').update(word).digest('hex');
const same = (a, b) => Boolean(a && b) && a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
const word = (id) => `${id}.${crypto.randomBytes(32).toString('base64url')}`;
const short = (text, most) => String(text ?? '').replace(/[^\p{L}\p{N} .,()_-]/gu, '').slice(0, most).trim();

export function createSessions({ query, one, many }, now = Date.now) {
  const until = () => new Date(now() + DAYS * 86_400_000).toISOString();

  return {
    /** A phone signs in. → { id, generation, refresh } */
    async open(userId, { device, app } = {}) {
      const id = crypto.randomUUID();
      const refresh = word(id);
      await query('INSERT INTO sessions (id, user_id, token_hash, device, app, expires_at) VALUES ($1, $2, $3, $4, $5, $6)', [id, userId, hashOf(refresh), short(device, 60), short(app, 20), until()]);
      await query(`UPDATE sessions SET ended_at = now(), ended_why = 'too_many' WHERE user_id = $1 AND ended_at IS NULL AND id NOT IN (SELECT id FROM sessions WHERE user_id = $1 AND ended_at IS NULL ORDER BY used_at DESC, created_at DESC LIMIT ${MOST})`, [userId]);
      return { id, generation: 1, refresh };
    },

    /**
     * A refresh token is used. → { userId, id, generation, refresh }, or { gone: why } if it is no good any more. `reused`: somebody else
     * has used it before, so the session is over for everybody.
     */
    async renew(given, { app } = {}) {
      const text = String(given ?? '');
      const id = text.split('.')[0];
      if (!/^[\w-]{36}\.[\w-]{43}$/.test(text)) return { gone: 'unknown' };
      const s = await one('SELECT * FROM sessions WHERE id = $1', [id]);
      if (!s || s.ended_at || new Date(s.expires_at).getTime() <= now()) return { gone: s?.ended_why ?? (s ? 'expired' : 'unknown'), userId: s?.user_id };
      const hash = hashOf(text);
      const current = same(hash, s.token_hash);
      if (!current && !(same(hash, s.previous_hash) && !s.confirmed)) {
        if (!same(hash, s.previous_hash)) return { gone: 'unknown' }; // a made-up one says nothing about the real one
        await this.end(id, 'reused');
        return { gone: 'reused', userId: s.user_id, id };
      }
      const refresh = word(id);
      // Only if nobody was faster: two uses at the same moment can't both win.
      const next = await one(
        `UPDATE sessions SET token_hash = $2, previous_hash = $3, generation = generation + 1, confirmed = false, used_at = now(), expires_at = $4, app = CASE WHEN $5 = '' THEN app ELSE $5 END
          WHERE id = $1 AND generation = $6 AND ended_at IS NULL RETURNING generation, user_id`, [id, hashOf(refresh), hash, until(), short(app, 20), s.generation]);
      return next ? { userId: next.user_id, id, generation: next.generation, refresh } : { busy: true };
    },

    /** The account behind an access token, if its session is still open. One question to the database, and one more the first time. */
    async account(userId, id, generation) {
      const user = await one('SELECT u.*, s.generation AS s_generation, s.confirmed AS s_confirmed FROM users u JOIN sessions s ON s.user_id = u.id WHERE u.id = $1 AND s.id = $2 AND s.ended_at IS NULL AND u.deleted_at IS NULL', [userId, id]);
      if (user && !user.s_confirmed && user.s_generation === generation) await query('UPDATE sessions SET confirmed = true WHERE id = $1 AND generation = $2', [id, generation]);
      return user;
    },

    /** Whose open session this refresh token belongs to, without using it up. */
    async owner(given) {
      const s = await one('SELECT id, user_id, token_hash, previous_hash FROM sessions WHERE id = $1 AND ended_at IS NULL', [String(given ?? '').split('.')[0]]);
      const hash = hashOf(String(given ?? ''));
      return s && (same(hash, s.token_hash) || same(hash, s.previous_hash)) ? { id: s.id, userId: s.user_id } : null;
    },

    end: (id, why) => query('UPDATE sessions SET ended_at = now(), ended_why = $2 WHERE id = $1 AND ended_at IS NULL', [id, why]),
    /** One of my phones, by its session. False if it isn't mine. */
    async endMine(userId, id, why = 'elsewhere') {
      return Boolean(await one('UPDATE sessions SET ended_at = now(), ended_why = $3 WHERE id = $2 AND user_id = $1 AND ended_at IS NULL RETURNING id', [userId, String(id), why]));
    },
    /** All of them, or all but one. */
    endAll: (userId, why, except = '') => query('UPDATE sessions SET ended_at = now(), ended_why = $2 WHERE user_id = $1 AND ended_at IS NULL AND id <> $3', [userId, why, except ?? '']),
    list: (userId) => many('SELECT id, device, app, created_at, used_at FROM sessions WHERE user_id = $1 AND ended_at IS NULL AND expires_at > now() ORDER BY used_at DESC', [userId]),
    generation: async (id) => (await one('SELECT generation FROM sessions WHERE id = $1 AND ended_at IS NULL', [id]))?.generation ?? 0,
    sweep: () => query(`DELETE FROM sessions WHERE coalesce(ended_at, expires_at) < now() - interval '30 days'`),
  };
}
