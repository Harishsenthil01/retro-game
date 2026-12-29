// Private messages. One conversation for two friends, whoever began it: `low` is the smaller id, as with friendships.
//
//   conversations          who with whom
//   conversation_members   how far each of the two has read
//   messages               for 24 hours. `client_id`: the number the phone gave it, so that one sent twice is there once
export const TABLES = `
CREATE TABLE IF NOT EXISTS conversations (
  id         SERIAL PRIMARY KEY,
  low        INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  high       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (low, high),
  CHECK (low < high)
);
CREATE INDEX IF NOT EXISTS conversations_high ON conversations (high);
CREATE TABLE IF NOT EXISTS conversation_members (
  conversation_id INTEGER NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  user_id         INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  read_id         BIGINT NOT NULL DEFAULT 0,
  PRIMARY KEY (conversation_id, user_id)
);
CREATE TABLE IF NOT EXISTS messages (
  id              BIGSERIAL PRIMARY KEY,
  conversation_id INTEGER NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  from_id         INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  client_id       TEXT NOT NULL,
  text            TEXT NOT NULL,
  at              TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (from_id, client_id)
);
CREATE INDEX IF NOT EXISTS messages_conversation ON messages (conversation_id, id DESC);
CREATE INDEX IF NOT EXISTS messages_at ON messages (at);
`;
const pair = (a, b) => (a < b ? [a, b] : [b, a]);
const PAGE = 30;

export function createChatStore({ query, exec, one, many }, hours) {
  const FRESH = `now() - interval '${Number(hours)} hours'`; // what is older doesn't exist any more, whether it has been deleted yet or not
  const shape = (m) => ({ id: Number(m.id), from: m.from_id, text: m.text, at: m.at, clientId: m.client_id });
  return {
    ready: () => exec(TABLES),
    /** The conversation of two people; made if there is none. */
    async between(a, b) {
      const [low, high] = pair(a, b);
      return (await one('WITH made AS (INSERT INTO conversations (low, high) VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING id), joined AS (INSERT INTO conversation_members (conversation_id, user_id) SELECT id, x FROM made, unnest(ARRAY[$1, $2]::int[]) x) SELECT id FROM made UNION ALL SELECT id FROM conversations WHERE low = $1 AND high = $2 LIMIT 1', [low, high])).id;
    },
    find: async (a, b) => (await one('SELECT id FROM conversations WHERE low = $1 AND high = $2', pair(a, b)))?.id ?? null,
    /** Writes a message down, once. `fresh` is false if this one was there already. */
    async add(conversation, from, clientId, text) {
      const made = await one('INSERT INTO messages (conversation_id, from_id, client_id, text) VALUES ($1, $2, $3, $4) ON CONFLICT (from_id, client_id) DO NOTHING RETURNING *', [conversation, from, clientId, text]);
      if (made) await query('UPDATE conversation_members SET read_id = $3 WHERE conversation_id = $1 AND user_id = $2 AND read_id < $3', [conversation, from, made.id]);
      return { fresh: Boolean(made), message: shape(made ?? await one('SELECT * FROM messages WHERE from_id = $1 AND client_id = $2', [from, clientId])) };
    },
    /** The newest ones, or those before a certain one: a page at a time, the newest first. */
    async page(conversation, before = null) {
      const rows = await many(`SELECT * FROM messages WHERE conversation_id = $1 AND at > ${FRESH} AND ($2::bigint IS NULL OR id < $2) ORDER BY id DESC LIMIT ${PAGE + 1}`, [conversation, before]);
      return { messages: rows.slice(0, PAGE).map(shape), more: rows.length > PAGE };
    },
    read: async (conversation, userId, upTo) => Boolean(await one('UPDATE conversation_members SET read_id = $3 WHERE conversation_id = $1 AND user_id = $2 AND read_id < $3 RETURNING 1 AS x', [conversation, userId, upTo])),
    /** All my conversations, the newest first: the last message and how many I haven't read. */
    list: (me) => many(
      `SELECT u.id, u.username, u.avatar, m.text, m.from_id, m.at, m.id AS message_id,
              (SELECT count(*)::int FROM (SELECT 1 FROM messages n WHERE n.conversation_id = c.id AND n.id > mine.read_id AND n.from_id <> $1 AND n.at > ${FRESH} LIMIT 100) x) AS unread
         FROM conversations c JOIN users u ON u.id = CASE WHEN c.low = $1 THEN c.high ELSE c.low END AND u.deleted_at IS NULL
         JOIN conversation_members mine ON mine.conversation_id = c.id AND mine.user_id = $1
         JOIN LATERAL (SELECT * FROM messages x WHERE x.conversation_id = c.id AND x.at > ${FRESH} ORDER BY id DESC LIMIT 1) m ON true
        WHERE c.low = $1 OR c.high = $1 ORDER BY m.id DESC LIMIT 100`, [me]),
    /** A message somebody has sent to me, for reporting it. */
    toMe: (me, id) => one(`SELECT m.* FROM messages m JOIN conversation_members c ON c.conversation_id = m.conversation_id AND c.user_id = $1 WHERE m.id = $2 AND m.from_id <> $1 AND m.at > ${FRESH}`, [me, id]),
    forget: (userId) => query('DELETE FROM conversations WHERE low = $1 OR high = $1', [userId]),
    sweep: () => query(`DELETE FROM messages WHERE at <= ${FRESH}`),
    /** When the oldest message will have been here for its time, in ms, or null. */
    oldest: async () => { const { at } = await one('SELECT min(at) AS at FROM messages'); return at && new Date(at).getTime() + hours * 3600_000; },
  };
}
