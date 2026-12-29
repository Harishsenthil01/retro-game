// Writing to each other: privately, only between friends, and to everybody at one's table. Every step is checked here: who is friends
// with whom, who sits in which room, who has blocked whom. Messages travel over Socket.IO, voices never do.
//
// Private messages are kept for 24 hours. What is written at a table belongs to the room and goes with it.
import { log } from '../platform/log.js';
import { HttpError } from '../platform/errors.js';
import { bucket } from '../platform/limits.js';
import { createChatStore } from './tables.js';
import { QUICK, tidy } from '../platform/words.js';

const LONGEST = 500;
const AT_THE_TABLE = 200;
const KEPT = 24; // hours
const HOUR = 3600_000;
const ROOM_KEEPS = 60; // messages
const no = (message, status = 400, code) => new HttpError(status, message, code ? { code } : {});
const idOf = (value) => { const id = Number(value); if (!Number.isInteger(id) || id < 1 || id > 2147483647) throw no('No such player.', 404); return id; };
const numberOf = (value) => { const id = String(value ?? ''); if (!/^[\w-]{6,40}$/.test(id)) throw no('That request could not be read.'); return id; };

/**
 * sql, emit (userId, event, payload)
 * tables     [{ id, rooms }], one for every game
 * people     what friends (social/) know: { areFriends (a, b), takesMessages (id), blockers (id) → ids of whoever has blocked them,
 *            isHere (id): the app is open and in front, tell (id, kind, words, link): a notification, report (by, about, reason, text) }
 */
export async function createChat({ sql, emit, tables, people, now = Date.now }) {
  const db = createChatStore(sql, KEPT);
  await db.ready();
  let due = await db.oldest(); // when the oldest message has to go, or null if there are none
  const byGame = new Map(tables.map((t) => [t.id, t]));
  const limits = new Map();
  const often = (what, userId, burst, perMinute) => {
    const key = `${what}:${userId}`;
    if (!limits.has(key)) limits.set(key, bucket({ burst, each: perMinute / 60, now }));
    if (!limits.get(key)()) throw no('That was a lot at once. Wait a moment, please.', 429);
  };

  /** Why I can't write to them, or null. */
  async function refusal(me, them) {
    if (!(await people.areFriends(me, them))) return 'You can only write to your friends.';
    if (!(await people.takesMessages(them))) return 'They don’t take messages just now.';
    return null;
  }

  // ---------- private
  async function send(user, { to, text, id } = {}) {
    const them = idOf(to);
    const clientId = numberOf(id);
    if (them === user.id) throw no('That is you.');
    often('write', user.id, 15, 40);
    const words = tidy(text, LONGEST);
    if (!words) throw no('Write something first.');
    const why = await refusal(user.id, them);
    if (why) throw no(why, 403);
    const conversation = await db.between(user.id, them);
    const { fresh, message } = await db.add(conversation, user.id, clientId, words);
    if (fresh) {
      due ??= now() + KEPT * HOUR;
      emit(them, 'chat:message', { with: user.id, name: user.username, ...message });
      emit(user.id, 'chat:message', { with: them, ...message }); // on my other phones as well
      if (!people.isHere(them)) people.tell(them, 'message', { name: user.username }, `/chat/${user.id}`);
    }
    return { message };
  }

  async function history(user, who, before) {
    const them = idOf(who);
    const conversation = await db.find(user.id, them);
    const [page, why] = await Promise.all([conversation ? db.page(conversation, Number(before) > 0 ? Number(before) : null) : { messages: [], more: false }, refusal(user.id, them)]);
    return { ...page, canWrite: !why, why };
  }

  async function read(user, who, upTo) {
    const them = idOf(who);
    const conversation = await db.find(user.id, them);
    if (conversation && Number.isSafeInteger(Number(upTo)) && (await db.read(conversation, user.id, Number(upTo)))) emit(user.id, 'chat:read', { with: them, upTo: Number(upTo) });
    return { ok: true };
  }

  const list = async (user) => ({
    conversations: (await db.list(user.id)).map((c) => ({ with: c.id, username: c.username, avatar: c.avatar ?? null, last: { id: Number(c.message_id), text: c.text, at: c.at, mine: c.from_id === user.id }, unread: c.unread })),
  });

  // ---------- at the table
  /** My room of that game, if I really sit in it. */
  function tableOf(user, game, code) {
    const room = byGame.get(game)?.rooms.roomOf(user.id);
    if (!room || room.code !== String(code ?? '') || !room.players.some((p) => p.userId === user.id && !p.left)) throw no('You are not in a room.', 403);
    return room;
  }

  async function say(user, { game, code, text, quick, id } = {}) {
    const room = tableOf(user, game, code);
    const clientId = numberOf(id);
    const known = (room.chat ?? []).find((m) => m.from === user.id && m.clientId === clientId);
    if (known) return { message: known }; // sent twice, said once
    often('say', user.id, 10, 30);
    const words = quick === undefined ? tidy(text, AT_THE_TABLE) : null;
    if (quick === undefined ? !words : !QUICK.includes(quick)) throw no('Write something first.');
    room.chatNo = (room.chatNo ?? 0) + 1;
    const message = { no: room.chatNo, from: user.id, name: user.username, ...(words ? { text: words } : { quick }), at: now(), clientId };
    room.chat = [...(room.chat ?? []), message].slice(-ROOM_KEEPS);
    const deaf = new Set(await people.blockers(user.id));
    for (const p of room.players) if (!p.left && !deaf.has(p.userId)) emit(p.userId, 'chat:room', { game, code: room.code, message });
    return { message };
  }

  /** What was written at this table, for somebody who has just opened it. Nothing from people they have blocked. */
  async function said(user, { game, code } = {}) {
    const room = tableOf(user, game, code);
    const from = [...new Set((room.chat ?? []).map((m) => m.from))].filter((x) => x !== user.id);
    const quiet = new Set();
    for (const x of from) if ((await people.blockers(x)).includes(user.id)) quiet.add(x);
    return { messages: (room.chat ?? []).filter((m) => !quiet.has(m.from)) };
  }

  /** What somebody wrote goes to the people in charge word by word: to me privately, or at my table. */
  async function report(user, { message, game, code, no: number } = {}) {
    often('report', user.id, 5, 1);
    if (message !== undefined) {
      const m = Number.isSafeInteger(Number(message)) ? await db.toMe(user.id, Number(message)) : null;
      if (!m) throw no('That message is no longer there.', 404);
      await people.report(user.id, m.from_id, 'talk', `(private message) ${m.text}`);
    } else {
      const m = (tableOf(user, game, code).chat ?? []).find((x) => x.no === Number(number) && x.from !== user.id && x.text);
      if (!m) throw no('That message is no longer there.', 404);
      await people.report(user.id, m.from, 'talk', `(at a table of ${game}) ${m.text}`);
    }
    return { ok: true };
  }

  return {
    /** Live messages, for one player. */
    events: (user) => ({
      'chat:send': (b) => send(user, b),
      'chat:read': (b) => read(user, b?.with, b?.upTo),
      'chat:say': (b) => say(user, b),
      'chat:said': (b) => said(user, b),
    }),
    /** Under /api/chat/. */
    routes(api, wrap) {
      const answer = (fn) => wrap(async (req, res) => res.json(await fn(req.user, req)));
      api.get('/', answer((u) => list(u)));
      api.get('/:id', answer((u, req) => history(u, req.params.id, req.query.before)));
      api.post('/report', answer((u, req) => report(u, req.body ?? {})));
    },
    quick: QUICK,
    forget: (userId) => db.forget(userId),
    /**
     * Nobody is shown a message that is older than 24 hours. This takes them out of the database as well. It may be called as
     * often as one likes: the database is only asked when a message is due, and at most once an hour, so that it can sleep.
     */
    async sweep() {
      if (due === null || now() < due) return;
      try {
        await db.sweep();
        const next = await db.oldest();
        due = next && Math.max(next, now() + HOUR);
      } catch (e) { log.error('old messages not cleared:', e.message); }
    },
  };
}
