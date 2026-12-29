// Friends, invitations and who is there: one module for every game on Retro Game, today's and those to come. A game doesn't know
// about it. It only gives its rooms (`tables`), and gets everything here for nothing: play with a friend, a link into a room,
// "recently played with".
//
// A phone gets the whole picture of its player as one event, `social:state`, whenever something in it has changed, and who is
// online as small `social:presence` events in between. So a phone that was away for a while is right again with one message.
import { log } from '../platform/log.js';
import { HttpError } from '../platform/errors.js';
import { bucket } from '../platform/limits.js';
import { AVATARS, isAvatar } from './avatars.js';
import { Presence } from './presence.js';
import { createPush } from './push.js';
import { createSocialStore } from './tables.js';
import { createTokens, idOf, numberOf } from './tokens.js';

const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR;
const INVITE_LASTS = 2 * HOUR; // an invitation to play, unless the room is gone earlier
const AGAIN = 30_000; // tapping "Play now" again within this time doesn't disturb the friend a second time
const REFUSED = 7 * DAY; // so long somebody who said no isn't asked again by the same person
const MOST_ASKS = 60; // open requests of one player
const PRIVACY = { asks: ['all', 'played', 'none'], invites: ['friends', 'none'], online: [true, false], seen: [true, false], ranked: [true, false], writes: ['friends', 'none'] };
const USUAL = { asks: 'all', invites: 'friends', online: true, seen: true, ranked: true, writes: 'friends' };
const REASONS = ['name', 'talk', 'cheat', 'other'];

const no = (message, status = 400) => new HttpError(status, message);
const toId = (value) => { const id = Number(value); if (!Number.isInteger(id) || id < 1 || id > 2147483647) throw no('No such player.', 404); return id; };

/**
 * sql       the database (store.sql);  io  the live connections;  emit (userId, event, payload)
 * seal      (text) → a mark only this server can make (auth.js);  link  the address in front of invitation links
 * tables    [{ id, rooms, create (user, config) → code, join (user, code) → code }], one for every game
 */
export async function createSocial({ sql, io, emit, seal, tables, admins = process.env.ADMIN_USERS ?? '', push: pushOptions, link = process.env.RENDER_EXTERNAL_URL || process.env.PUBLIC_URL || '', now = Date.now, calmMs }) {
  const db = createSocialStore(sql);
  await db.ready();
  const tokens = createTokens(seal('invitation links'), now);
  const push = createPush({ store: db, ...pushOptions });
  const byGame = new Map(tables.map((t) => [t.id, t]));
  const faces = new Map(); // userId -> the picture they have chosen; of everybody who has been here since the start
  const circle = new Map(); // userId -> the ids of their friends; only of people who are connected
  const privacyOf = (row) => ({ ...USUAL, ...(row?.privacy ?? {}) });
  const secret = new Map(); // userId -> privacy of the people who are connected
  const waiting = new Map(); // userId -> timer: their picture is sent once, however much changes at the same moment
  const limits = new Map(); // `${what}:${userId}` -> bucket
  let over = false;
  const crowds = new Map(); // `${game}:${code}` -> how many were in the room when it was last looked at
  const often = (what, userId, burst, perMinute) => {
    const key = `${what}:${userId}`;
    if (!limits.has(key)) limits.set(key, bucket({ burst, each: perMinute / 60, now }));
    if (!limits.get(key)()) throw no('Too many attempts. Try again in a few minutes.', 429);
  };

  // ---------- who is there
  const phones = (userId) => [...(io.sockets.adapter.rooms.get(`user:${userId}`) ?? [])].map((id) => io.sockets.sockets.get(id)).filter(Boolean).map((s) => ({ active: s.data.active, at: s.data.at }));
  const connected = (userId) => phones(userId).length > 0;
  const playing = (userId) => tables.find((t) => { const room = t.rooms.roomOf(userId); return room && t.rooms.inPlay(room); })?.id ?? null;
  /** What others may know. A player can hide being online, and when they were last here. */
  const shown = (userId, privacy, lastSeen) => {
    const at = presence.of(userId);
    return { online: privacy.online && at.online, playing: privacy.online && at.online ? at.playing : null, seen: privacy.seen && !(privacy.online && at.online) ? lastSeen ?? null : null };
  };
  const presence = new Presence({
    phones, playing, calmMs,
    onChange(userId, is, was) {
      if (over) return; // the server is ending
      if (was.online && !is.online) db.seen(userId).catch((e) => log.error('last seen not saved:', e.message));
      const privacy = secret.get(userId) ?? USUAL;
      const payload = { id: userId, ...shown(userId, privacy, new Date(now()).toISOString()) };
      for (const friend of circle.get(userId) ?? []) emit(friend, 'social:presence', payload);
      if (!is.online && !connected(userId)) { circle.delete(userId); secret.delete(userId); }
    },
  });

  // ---------- rooms
  /** How a room stands for somebody who wants to come in: 'open', 'full', 'playing', 'gone', 'out' (the host has removed them) or 'in'. */
  function roomNow(game, code, userId) {
    const table = byGame.get(game);
    const room = table?.rooms.rooms.get(code);
    if (!room) return { state: 'gone' };
    const people = room.players.filter((p) => !p.left);
    const max = table.rooms.capacity ? table.rooms.capacity(room) : room.config.maxPlayers;
    const host = people.find((p) => p.userId === room.hostId);
    const info = { players: people.length, max, host: host?.username ?? null, status: room.status };
    if (people.some((p) => p.userId === userId)) return { state: 'in', ...info };
    if (room.kicked?.includes(userId)) return { state: 'out', ...info };
    if (table.rooms.inPlay(room) && !room.config.allowLateJoin) return { state: 'playing', ...info };
    if (people.length >= max) return { state: 'full', ...info };
    return { state: 'open', ...info };
  }
  const SHUT = { gone: 'This room is closed. Start a new one together.', full: 'This room is full.', playing: 'This match has already started. You can join when it ends.', out: 'The host removed you from this room.' };

  // ---------- the whole picture
  async function stateOf(me) {
    const [self, people, blocked, invites, recent, news, invited] = await Promise.all([db.person(me), db.people(me), db.blocked(me), db.openInvites(me), db.recent(me), db.notices(me), db.invitedCount(me)]);
    if (!self) return null;
    const card = (p) => ({ id: p.id, username: p.username, avatar: p.avatar ?? null });
    const relation = new Map(people.map((p) => [p.id, p.status === 'friends' ? 'friend' : p.asked_by === me ? 'asked' : 'asks']));
    const together = (p) => (p.times ? { times: p.times, at: p.last_at, game: p.last_game } : null);
    const live = invites.map((i) => ({ i, room: roomNow(i.game, i.room_code, i.to_id) }));
    for (const { i, room } of live) if (room.state === 'gone' || room.state === 'in' || new Date(i.expires_at).getTime() < now()) endLater(i.id, room.state === 'in' ? 'accepted' : 'over');
    const open = live.filter(({ i, room }) => !['gone', 'in'].includes(room.state) && new Date(i.expires_at).getTime() >= now())
      .map(({ i, room }) => ({ id: i.id, game: i.game, at: i.created_at, until: i.expires_at, who: { id: i.mine ? i.to_id : i.from_id, username: i.username, avatar: i.avatar ?? null }, mine: i.mine, room: { state: room.state, players: room.players, max: room.max } }));
    return {
      me: { id: me, number: numberOf(me), avatar: self.avatar ?? null, privacy: privacyOf(self), invited },
      friends: people.filter((p) => p.status === 'friends').map((p) => ({ ...card(p), ...shown(p.id, privacyOf(p), p.last_seen), favourite: p.favourite, since: p.since, together: together(p) })),
      asks: people.filter((p) => relation.get(p.id) === 'asks').map((p) => ({ ...card(p), at: p.since, together: together(p) })),
      asked: people.filter((p) => relation.get(p.id) === 'asked').map((p) => ({ ...card(p), at: p.since })),
      blocked: blocked.map(card),
      invites: open.filter((x) => !x.mine),
      sent: open.filter((x) => x.mine),
      recent: recent.map((p) => ({ ...card(p), game: p.game, at: p.last_at, times: p.times, is: relation.get(p.id) ?? null })),
      notices: news.map((n) => ({ id: n.id, kind: n.kind, at: n.at, fresh: n.fresh, data: n.data, who: n.fromId ? { id: n.fromId, username: n.username, avatar: n.avatar ?? null } : null })),
      push: push.on,
      now: now(),
    };
  }
  const endLater = (id, status) => { db.endInvite(id, status).catch(() => {}); };

  /** Something about these people has changed: their phones get the new picture, together with whatever else changes just now. */
  function changed(...ids) {
    for (const id of new Set(ids)) {
      if (over || !connected(id) || waiting.has(id)) continue;
      const timer = setTimeout(async () => {
        waiting.delete(id);
        try {
          const state = await stateOf(id);
          if (state) emit(id, 'social:state', state);
        } catch (e) {
          if (!over) log.error('friends not sent:', e.message);
        }
      }, 60);
      timer.unref?.();
      waiting.set(id, timer);
    }
  }
  const tellPhone = (userId, kind, words, to) => { push.send(userId, kind, words, to).catch((e) => log.error('notification not sent:', e.message)); };

  /** In every room it is shown who has been invited and hasn't come yet. */
  async function showInvited(game, code) {
    const room = byGame.get(game)?.rooms.rooms.get(code);
    if (!room) return;
    const here = new Set(room.players.filter((p) => !p.left).map((p) => p.userId));
    const list = (await db.roomInvites(game, code)).filter((i) => !here.has(i.to_id) && ['open', 'declined'].includes(i.status) && new Date(i.expires_at).getTime() > now())
      .map((i) => ({ id: i.id, userId: i.to_id, from: i.from_id, username: i.username, avatar: i.avatar ?? null, status: i.status, online: presence.of(i.to_id).online }));
    for (const id of here) emit(id, 'social:room', { game, code, invited: list });
  }

  // ---------- friends
  async function known(id) {
    const person = await db.person(id);
    if (!person) throw no('No such player.', 404);
    return person;
  }

  async function ask(user, to) {
    const id = toId(to);
    if (id === user.id) throw no('That is you.');
    often('ask', user.id, 20, 2);
    const them = await known(id);
    const block = await db.blockBetween(user.id, id);
    if (block === 'mine') throw no('You have blocked this player. Unblock them first.');
    const was = await db.friendship(user.id, id);
    if (was?.status === 'friends') return { is: 'friend' };
    if (was?.status === 'asked') return was.asked_by === user.id ? { is: 'asked' } : reply(user, id, true); // both want it
    const { asks } = privacyOf(them);
    const mayNot = block === 'theirs' || asks === 'none' || (asks === 'played' && !(await db.havePlayed(user.id, id)));
    if (mayNot || (was?.status === 'refused' && was.asked_by === user.id && now() - new Date(was.since).getTime() < REFUSED)) throw no('This player doesn’t take friend requests just now.', 403);
    if ((await db.openAsks(user.id)) >= MOST_ASKS) throw no('You have many open requests already. Wait for some answers first.');
    const row = await db.ask(user.id, id);
    if (!row) return ask(user, id); // they asked at the same moment
    changed(user.id, id);
    if (!presence.of(id).online) tellPhone(id, 'ask', { name: user.username }, '/people?tab=requests');
    else emit(id, 'social:news', { kind: 'ask', who: { id: user.id, username: user.username, avatar: faces.get(user.id) ?? null } });
    return { is: 'asked' };
  }

  async function reply(user, from, yes) {
    const id = toId(from);
    const row = await db.answer(user.id, id, yes ? 'friends' : 'refused');
    if (!row) {
      const is = await db.friendship(user.id, id);
      if (is?.status === 'friends') return { is: 'friend' }; // answered on another phone
      throw no('This request is no longer there.', 404);
    }
    if (yes) {
      befriend(user.id, id);
      await db.notice(id, 'accepted', user.id);
      if (!presence.of(id).online) tellPhone(id, 'accepted', { name: user.username }, '/people');
      else emit(id, 'social:news', { kind: 'accepted', who: { id: user.id, username: user.username, avatar: faces.get(user.id) ?? null } });
    }
    changed(user.id, id);
    return { is: yes ? 'friend' : null };
  }
  function befriend(a, b) { circle.get(a)?.add(b); circle.get(b)?.add(a); }
  function part(a, b) { circle.get(a)?.delete(b); circle.get(b)?.delete(a); }

  async function remove(user, who) {
    const id = toId(who);
    const was = await db.friendship(user.id, id);
    if (was?.status === 'asked' && was.asked_by === user.id) await db.cancelAsk(user.id, id);
    else if (was?.status === 'friends') await db.unfriend(user.id, id);
    part(user.id, id);
    changed(user.id, id);
    return { is: null };
  }

  async function block(user, who, on) {
    const id = toId(who);
    if (id === user.id) throw no('That is you.');
    await known(id);
    if (on) {
      await db.block(user.id, id);
      await db.unfriend(user.id, id);
      await db.dropInvitesBetween(user.id, id);
      part(user.id, id);
      changed(user.id, id);
    } else {
      await db.unblock(user.id, id);
      changed(user.id);
    }
    return { ok: true };
  }

  /** Somebody's page: what they show, and how the two stand. */
  async function profile(user, who, summary) {
    const id = toId(who);
    const them = await known(id);
    const block = id === user.id ? null : await db.blockBetween(user.id, id);
    if (block === 'theirs') throw no('No such player.', 404);
    const was = await db.friendship(user.id, id);
    const is = id === user.id ? 'me' : block === 'mine' ? 'blocked' : was?.status === 'friends' ? 'friend' : was?.status === 'asked' ? (was.asked_by === user.id ? 'asked' : 'asks') : null;
    const near = is === 'friend' || is === 'me';
    return { id, username: them.username, displayName: them.display_name ?? null, avatar: them.avatar ?? null, number: numberOf(id), createdAt: them.created_at, is, ...(near ? shown(id, privacyOf(them), them.last_seen) : { online: false, playing: null, seen: null }), games: await summary(id) };
  }

  // ---------- come and play
  /**
   * A room of `game` with these friends invited. Whoever is in a waiting room of that game already gets no second one, however
   * often they tap: the friends are invited into the room there is.
   */
  async function challenge(user, { to, game, config } = {}) {
    const table = byGame.get(game);
    if (!table) throw no('No such game.', 404);
    const ids = [...new Set((Array.isArray(to) ? to : [to]).map(toId))].filter((id) => id !== user.id);
    if (!ids.length || ids.length > 9) throw no('Choose who you want to play with.');
    often('play', user.id, 15, 6);
    const friends = new Set(await db.friendIds(user.id));
    for (const [i, person] of (await Promise.all(ids.map((id) => db.person(id)))).entries()) {
      if (!person || !friends.has(ids[i])) throw no('You can only invite your friends.', 403);
      if (privacyOf(person).invites === 'none') throw no(`${person.username} doesn’t take invitations just now.`, 403);
    }
    let room = table.rooms.roomOf(user.id);
    if (room && table.rooms.inPlay(room)) throw no('Your match in this game is still running. Finish it first.');
    let code = room?.code ?? null;
    if (!code) {
      code = await table.create(user, config);
      room = table.rooms.rooms.get(code);
    }
    const invited = [];
    for (const id of ids) {
      const at = roomNow(game, code, id);
      if (at.state === 'in') continue;
      if (at.state === 'full') { if (invited.length) break; throw no(SHUT.full); }
      const row = await db.invite({ game, code, from: user.id, to: id, until: new Date(now() + INVITE_LASTS) });
      invited.push(id);
      const again = !row.fresh && now() - new Date(row.created_at).getTime() < AGAIN;
      if (again) continue;
      const who = { id: user.id, username: user.username, avatar: faces.get(user.id) ?? null };
      if (connected(id)) emit(id, 'social:invite', { id: row.id, game, who, until: row.expires_at, room: { players: at.players, max: at.max } });
      if (!presence.of(id).online) tellPhone(id, 'invite', { name: user.username, game }, `/invite/${row.id}`);
      changed(id);
    }
    changed(user.id);
    await showInvited(game, code);
    return { game, code, invited };
  }

  /** Yes: into the room. No: whoever asked hears it. Each invitation is answered once, on whichever phone is first. */
  async function answer(user, which, yes) {
    const row = await db.inviteById(toId(which));
    if (!row || row.to_id !== user.id) throw no('This invitation is no longer there.', 404);
    const room = roomNow(row.game, row.room_code, user.id);
    if (room.state === 'in') return { game: row.game, code: row.room_code };
    if (yes) {
      if (row.status === 'cancelled') throw no('This invitation was taken back.', 410);
      if (row.status !== 'open' || new Date(row.expires_at).getTime() < now()) {
        if (room.state !== 'open') throw no(room.state === 'gone' ? 'This invitation has run out.' : SHUT[room.state], 410);
      }
      if (SHUT[room.state]) {
        if (room.state === 'gone') await db.endInvite(row.id, 'over');
        changed(user.id);
        throw no(SHUT[room.state], 410);
      }
      await byGame.get(row.game).join(user, row.room_code);
      await db.endInvite(row.id, 'accepted');
    } else if (await db.endInvite(row.id, 'declined')) emit(row.from_id, 'social:news', { kind: 'declined', game: row.game, who: { id: user.id, username: user.username, avatar: faces.get(user.id) ?? null } });
    changed(user.id, row.from_id);
    await showInvited(row.game, row.room_code);
    return yes ? { game: row.game, code: row.room_code } : { ok: true };
  }

  async function takeBack(user, which) {
    const row = await db.inviteById(toId(which));
    if (!row || row.from_id !== user.id) throw no('This invitation is no longer there.', 404);
    await db.endInvite(row.id, 'cancelled');
    emit(row.to_id, 'social:invite:over', { id: row.id });
    changed(user.id, row.to_id);
    await showInvited(row.game, row.room_code);
    return { ok: true };
  }

  // ---------- links
  const address = (path) => `${link}${path}`;
  /** A link into the room somebody is in. Only people who are in a room can invite into it. */
  function roomLink(user, { game, code } = {}) {
    if (roomNow(game, String(code ?? ''), user.id).state !== 'in') throw no('You are not in a room.');
    const token = tokens.room(game, String(code), user.id);
    return { token, url: address(`/i/${token}`) };
  }
  const appLink = (user) => { const token = tokens.app(user.id); return { token, url: address(`/get/${token}`) }; };

  /** What a link leads to, for whoever holds it. `userId`: 0 for somebody who isn't signed in. */
  async function look(token, userId = 0) {
    const t = tokens.read(token);
    if (!t) return { kind: null, state: 'bad' };
    const from = await db.person(t.from);
    const who = from && { id: from.id, username: from.username, avatar: from.avatar ?? null };
    if (t.kind === 'app') return { kind: 'app', state: who ? 'open' : 'bad', who };
    const room = roomNow(t.game, t.code, userId);
    const state = room.state === 'in' ? 'in' : t.over || !who || (userId && (await db.blockBetween(userId, t.from))) ? 'over' : room.state;
    return { kind: 'room', state, game: t.game, who, room: { players: room.players ?? 0, max: room.max ?? 0, host: room.host ?? null } };
  }

  async function follow(user, token) {
    often('follow', user.id, 20, 20);
    const t = tokens.read(token);
    if (t?.kind !== 'room') throw no('This invitation link doesn’t work. Ask for a new one.', 404);
    const { state } = await look(token, user.id);
    if (state === 'over') throw no('This invitation has run out.', 410);
    if (SHUT[state]) throw no(SHUT[state], 410);
    if (state !== 'in') await byGame.get(t.game).join(user, t.code);
    return { game: t.game, code: t.code };
  }

  /** A new account that came through somebody's link: both hear of it, and can become friends with one tap. Only once, and only while the account is new. */
  async function cameBy(user, token) {
    often('came', user.id, 5, 1);
    const t = tokens.read(token);
    const self = await db.person(user.id);
    if (!t || t.from === user.id || now() - new Date(self.created_at).getTime() > 7 * DAY || !(await db.person(t.from))) return { ok: false };
    if (!(await db.setInvitedBy(user.id, t.from))) return { ok: false };
    await db.notice(t.from, 'joined', user.id);
    await db.notice(user.id, 'invitedBy', t.from);
    changed(t.from, user.id);
    return { ok: true };
  }

  // ---------- for the server
  /** Under /api/social/, for people who are signed in. `summary` (userId) → their results in every game. */
  function routes(api, wrap, { summary, suspend }) {
    const inCharge = (u) => { if (!admins.toLowerCase().split(',').map((x) => x.trim()).filter(Boolean).includes(u.username.toLowerCase())) throw no('Not found', 404); };
    const send = (fn) => wrap(async (req, res) => res.json(await fn(req.user, req.body ?? {}, req)));
    api.get('/', send((u) => stateOf(u.id)));
    api.get('/find', send(async (u, b, req) => {
      often('find', u.id, 30, 40);
      const text = String(req.query.q ?? '').trim().slice(0, 30);
      const number = idOf(text);
      if (text.length < 3) return { people: [] };
      const found = await db.search(u.id, text, number ?? 0);
      const mine = new Map((await db.people(u.id)).map((p) => [p.id, p.status === 'friends' ? 'friend' : p.asked_by === u.id ? 'asked' : 'asks']));
      return { people: found.map((p) => ({ id: p.id, username: p.username, avatar: p.avatar ?? null, number: numberOf(p.id), is: mine.get(p.id) ?? null })) };
    }));
    api.get('/player/:id', send((u, b, req) => profile(u, req.params.id, summary)));
    api.post('/ask/:id', send((u, b, req) => ask(u, req.params.id)));
    api.post('/answer/:id', send((u, b, req) => reply(u, req.params.id, b.yes === true)));
    api.delete('/friend/:id', send((u, b, req) => remove(u, req.params.id)));
    api.put('/favourite/:id', send(async (u, b, req) => {
      const id = toId(req.params.id);
      if ((await db.friendship(u.id, id))?.status !== 'friends') throw no('You are not friends.', 404);
      await db.mark(u.id, id, b.on === true);
      changed(u.id);
      return { ok: true };
    }));
    api.put('/block/:id', send((u, b, req) => block(u, req.params.id, b.on === true)));
    api.post('/report/:id', send(async (u, b, req) => {
      often('report', u.id, 5, 0.1);
      const id = toId(req.params.id);
      await known(id);
      if (!REASONS.includes(b.reason)) throw no('Say what is wrong.');
      await db.report(u.id, id, b.reason, String(b.text ?? '').slice(0, 500));
      log.warn(`somebody was reported (${b.reason}); GET /api/social/reports shows it to the people in ADMIN_USERS`);
      return { ok: true };
    }));
    api.get('/reports', send(async (u) => {
      inCharge(u);
      return { reports: await db.reports() };
    }));
    api.put('/suspend/:id', send(async (u, b, req) => {
      inCharge(u);
      const id = toId(req.params.id);
      if (id === u.id) throw no('That is you.');
      return suspend(id, b.on === true, b.why);
    }));
    api.put('/avatar', send(async (u, b) => {
      if (b.avatar !== null && !isAvatar(b.avatar)) throw no('That picture doesn’t exist.');
      await db.setAvatar(u.id, b.avatar);
      setFace(u.id, b.avatar);
      changed(u.id, ...await db.friendIds(u.id));
      for (const t of tables) { const room = t.rooms.roomOf(u.id); if (room) t.rooms.broadcast(room); }
      return { avatar: b.avatar };
    }));
    api.put('/privacy', send(async (u, b) => {
      const clean = Object.fromEntries(Object.entries(PRIVACY).filter(([k, all]) => all.includes(b[k])).map(([k]) => [k, b[k]]));
      if (!Object.keys(clean).length) throw no('Nothing to change.');
      await db.setPrivacy(u.id, clean);
      const privacy = privacyOf(await db.person(u.id));
      secret.set(u.id, privacy);
      changed(u.id, ...await db.friendIds(u.id));
      return { privacy };
    }));
    api.post('/read', send(async (u) => { await db.readNotices(u.id); changed(u.id); return { ok: true }; }));
    api.post('/play', send((u, b) => challenge(u, b)));
    api.post('/invite/:id', send((u, b, req) => answer(u, req.params.id, b.yes === true)));
    api.delete('/invite/:id', send((u, b, req) => takeBack(u, req.params.id)));
    api.post('/link', send((u, b) => { often('link', u.id, 30, 20); return roomLink(u, b); }));
    api.get('/link', send((u) => appLink(u)));
    api.get('/link/:token', send((u, b, req) => look(req.params.token, u.id)));
    api.post('/link/:token', send((u, b, req) => follow(u, req.params.token)));
    api.post('/came', send((u, b) => cameBy(u, b.token)));
    api.put('/device', send(async (u, b) => {
      const token = String(b.token ?? '');
      if (!/^[\w:.-]{20,400}$/.test(token) || !['android', 'ios'].includes(b.platform)) throw no('Not a phone.');
      await db.addDevice(token, u.id, b.platform);
      return { ok: true };
    }));
    api.delete('/device', send(async (u, b) => { if (b.token) await db.dropDevice(String(b.token)); return { ok: true }; }));
  }

  function setFace(userId, avatar) {
    if (avatar) faces.set(userId, avatar);
    else faces.delete(userId);
  }

  return {
    routes, push, presence, db, changed,
    /** What an invitation link leads to, for its page on the web (pages.js). */
    lookAt: look,
    /** Everybody in a room is shown with the picture they have chosen: put into what every game sends anyway. */
    withFaces: (payload) => (Array.isArray(payload?.players) && payload.players.some((p) => faces.has(p.userId)) ? { ...payload, players: payload.players.map((p) => (faces.has(p.userId) ? { ...p, avatar: faces.get(p.userId) } : p)) } : payload),
    /** A phone has connected. */
    async arrived(userId) {
      if (over) return;
      try {
        const [self, friends] = await Promise.all([db.person(userId), db.friendIds(userId)]);
        if (!self) return;
        setFace(userId, self.avatar);
        secret.set(userId, privacyOf(self));
        circle.set(userId, new Set(friends));
        presence.check(userId);
        changed(userId);
        for (const t of tables) { // back in a waiting room: who is still expected there
          const room = t.rooms.roomOf(userId);
          if (room && !t.rooms.inPlay(room)) await showInvited(t.id, room.code);
        }
      } catch (e) {
        if (!over) log.error('friends not loaded:', e.message);
      }
    },
    /** A phone says something new about itself, has gone, or a match has begun or ended. */
    moved: (userId) => presence.check(userId),
    /** A match is over: these people have played together. */
    played(game, ids) {
      const people = ids.map(Number).filter((id) => Number.isInteger(id) && id > 0);
      return db.played(game, people).then(() => changed(...people)).catch((e) => log.error('played together not saved:', e.message));
    },
    /** A room tells a player how it stands. If somebody has come or gone, invitations into it may be done, and if a match has begun or ended, friends see that. */
    heard(userId, game, state) {
      presence.check(userId);
      if (state.hostId !== userId) return;
      const key = `${game}:${state.code}`;
      const n = state.players.filter((p) => !p.left).length;
      if (crowds.get(key) === n) return;
      const first = !crowds.has(key) && n === 1;
      crowds.set(key, n);
      if (crowds.size > 3000) crowds.delete(crowds.keys().next().value);
      if (!first) showInvited(game, state.code).catch((e) => log.error('invited not shown:', e.message));
    },
    friendIds: db.friendIds,
    blockers: db.blockers,
    /** What chat/ has to know about people. */
    people: {
      areFriends: async (a, b) => (await db.friendship(a, b))?.status === 'friends' && !(await db.blockBetween(a, b)),
      takesMessages: async (id) => { const p = await db.person(id); return Boolean(p) && !p.suspended_at && privacyOf(p).writes === 'friends'; },
      blockers: db.blockers,
      isHere: (id) => presence.of(id).online,
      tell: tellPhone,
      report: db.report,
    },
    async forget(userId) {
      const friends = await db.friendIds(userId);
      await db.forget(userId);
      setFace(userId, null);
      for (const f of friends) part(userId, f);
      circle.delete(userId);
      changed(...friends);
    },
    async sweep() {
      if (limits.size > 5000) limits.clear();
      await db.sweep();
    },
    close() { over = true; presence.close(); for (const t of waiting.values()) clearTimeout(t); },
    avatars: AVATARS,
  };
}
