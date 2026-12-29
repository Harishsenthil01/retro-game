import { log } from './platform/log.js';
import crypto from 'node:crypto';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { Server } from 'socket.io';
import { openDatabase } from './db.js';
import { createAuth, HttpError, ownUser, publicUser } from './auth.js';
import { answerTo } from './platform/errors.js';
import { RoomManager } from './rooms.js';
import { Voice } from './voice.js';
import { createIce } from './ice.js';
import { voiceRelay } from './voiceRelay.js';
import { GameError } from './game/engine.js';
import { defaultConfig, sanitizeConfig, WRONG_GUESS_RULES, ICONS, COLORS, LIMITS } from './game/config.js';
import { PLAYS, createGames, rajaRaniSummary } from './games/index.js';
import { pages } from './platform/pages.js';
import { createAllowance } from './platform/allowance.js';
import { createHandover } from './platform/handover.js';
import { addressOf, bucket, perMinute } from './platform/limits.js';
import { kind as passwords } from './platform/passwords.js';
import { sendTo } from './platform/packed.js';
import { createVersions } from './platform/versions.js';
import { createSocial } from './social/index.js';
import { createRanking } from './ranking/index.js';
import { createChat } from './chat/index.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const CLEAR_EVERY = 12 * 3600_000;

/** `google`, `apple` and `firebase`: stand-ins for the services outside, for the tests. `store`: a database that is open already. `flood`: how many messages one phone may send. */
export async function createApp({ dataDir, databaseUrl, store: given, timing, flood = { burst: 500, each: 60 }, social: socialOptions, google, apple, firebase, versions = createVersions(), clientDir = path.resolve(here, '../../client/dist') } = {}) {
  const store = given ?? await openDatabase({ url: databaseUrl, dataDir });
  const auth = await createAuth(store, { google, apple, firebase });

  // Auth is a bearer token (never a cookie), so letting other origins call in is safe; the mobile app and its web preview need it.
  const allowOrigin = process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(',') : '*';
  const visits = perMinute(1500);
  let handover = null; // which server is in charge (platform/handover.js)
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  // Every request has a number. It stands in the answer and in the log, so that a problem somebody reports can be found again.
  app.use((req, res, next) => {
    req.id = crypto.randomUUID().slice(0, 8);
    res.set({ 'X-Request-Id': req.id, 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'SAMEORIGIN', 'Referrer-Policy': 'same-origin' });
    next();
  });
  app.use('/api', (req, res, next) => {
    const origin = req.headers.origin;
    if (origin && (allowOrigin === '*' || allowOrigin.includes(origin))) {
      res.set('Access-Control-Allow-Origin', allowOrigin === '*' ? '*' : origin);
      res.set('Access-Control-Allow-Headers', 'authorization, content-type');
      res.set('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
      res.set('Access-Control-Max-Age', '600');
    }
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    if (!visits(addressOf(req))) return res.status(429).json({ error: 'Too many attempts. Try again in a few minutes.', code: 'too_many_requests', requestId: req.id });
    if ((handover?.given || versions.closed) && !['/health', '/handover', '/meta'].includes(req.path)) return res.status(503).json({ error: 'The game server is starting up. Please try again in a moment.', code: 'unavailable', requestId: req.id });
    next();
  });
  app.use('/api', express.json({ limit: '64kb' })); // no other page takes anything
  const server = http.createServer(app);
  // Phones change between Wi-Fi and mobile data without a word, so a dead connection should be noticed soon.
  // A message from a phone is never large. Other connections than the game's own are left alone: voiceRelay.js looks after them.
  const io = new Server(server, {
    cors: { origin: allowOrigin }, pingInterval: 12_000, pingTimeout: 12_000, maxHttpBufferSize: 100_000, destroyUpgrade: false,
  });

  const emit = sendTo(io); // packed, for apps that can unpack
  let social = null; // friends, invitations, who is online (social/); made as soon as the games are there
  const emitToUser = (userId, event, payload) => {
    emit(userId, event, social?.withFaces(payload) ?? payload);
    if (event.endsWith(':state') && payload?.code && payload.players) social?.heard(userId, event === 'room:state' ? 'raja-rani' : event.slice(0, -6), payload);
  };
  const rooms = new RoomManager({ store, timing, emitToUser });
  // Close the raw connection (not a polite disconnect): the app then reconnects, is refused, and shows sign-in.
  // A short wait lets the reply that explains why reach the phone first.
  const closeSockets = (userId, which = () => true) => {
    for (const id of [...(io.sockets.adapter.rooms.get(`user:${userId}`) ?? [])]) {
      const socket = io.sockets.sockets.get(id);
      if (socket && which(socket)) socket.conn.close();
    }
  };
  const onAccountGone = (userId) => { setTimeout(() => { closeSockets(userId); relay.drop(userId); }, 300).unref(); };
  // A new password: every phone that signed in before it has to sign in again. The phone that changed it has a new token by then.
  /** This phone's session is over: its connection ends as well. */
  const endedElsewhere = (userId, sid) => { setTimeout(() => { closeSockets(userId, (s) => s.data.user?.sid === sid); if (![...(io.sockets.adapter.rooms.get(`user:${userId}`) ?? [])].length) relay.drop(userId); }, 200).unref(); };
  const onNewPassword = ({ user, token }) => {
    const now = auth.sessionOf(token);
    setTimeout(() => closeSockets(user.id, (socket) => auth.sessionOf(socket.handshake.auth?.token) < now), 3000).unref();
  };
  rooms.onAccountGone = onAccountGone;
  await rooms.totals.takeOver();
  // The server before this one saves its matches first and lets go of them.
  const everyRoom = () => [rooms, ...games.map((g) => g.rooms)];
  handover = createHandover({
    store,
    seal: auth.seal,
    stop: async () => {
      for (const socket of io.sockets.sockets.values()) socket.conn.close(); // the phones connect again by themselves
      await Promise.all(everyRoom().map((r) => r.halt()));
    },
    goOn: async () => { for (const r of everyRoom()) await r.goOn(); },
  });
  await handover.take();
  const allowance = createAllowance({ store });
  await allowance.load();
  // Closed for repairs: the rooms stay in the database as they are, and nobody's time runs out meanwhile.
  const bringBack = (r) => (versions.closed ? 0 : r.restore());
  let restored = await bringBack(rooms);
  // The other games on Retro Game, each in its own folder (see games/index.js).
  const games = await createGames({ store, emitToUser, timing, onAccountGone });
  /** Apps from before 2.3.0 don't say which they are. Their voices may not get through on mobile data. */
  const isOld = (userId) => {
    const all = [...(io.sockets.adapter.rooms.get(`user:${userId}`) ?? [])].map((id) => io.sockets.sockets.get(id));
    return all.length > 0 && all.every((s) => !s?.handshake.auth?.app);
  };
  /** With an app that is too old one can finish a match, but not come into a room any more. Every app shows this sentence. */
  const newEnough = (userId) => {
    const all = [...(io.sockets.adapter.rooms.get(`user:${userId}`) ?? [])].map((id) => io.sockets.sockets.get(id)).filter(Boolean);
    if (all.length && all.every((s) => versions.tooOld(s.handshake.auth?.app))) throw new GameError('This version of the app is too old to play online. Please update Retro Game.');
  };
  const voice = new Voice({ rooms, emitToUser, isOld });
  // Every game gets the same voice chat, kept to its own room.
  for (const g of games) {
    g.voice = new Voice({ rooms: g.rooms, emitToUser, isOld, channel: `${g.id}:` });
    g.rooms.onSeat = (userId) => g.voice.drop(userId);
    restored += await bringBack(g.rooms);
  }
  // Voices go straight from phone to phone where they can. Where they can't, the app sends them over this server
  // (voiceRelay.js), or over a TURN server if there is one (ice.js).
  const ice = createIce();
  /** Every phone says which game is in front of its player: its id, or null in the background or on another page. */
  const whereIs = (userId) => {
    const all = [...(io.sockets.adapter.rooms.get(`user:${userId}`) ?? [])].map((id) => io.sockets.sockets.get(id)?.data.at);
    // An older app doesn't say it. It counts as being there, as long as it is connected.
    for (const [id, manager] of [['raja-rani', rooms], ...games.map((g) => [g.id, g.rooms])]) manager.setAway(userId, all.length > 0 && !all.some((at) => at === undefined || at === id));
  };
  const tables = everyRoom();
  const relay = voiceRelay({
    server,
    allowance,
    authenticate: auth.forVoice,
    mates: (a, b) => tables.some((r) => r.roomOf(a)?.players.some((p) => p.userId === b && !p.left)),
  });

  // Friends don't know the games, and the games don't know friends: each game only says how a room is made and joined.
  const seat = (g) => ({
    id: g.id, rooms: g.rooms,
    create: async (user, config) => { newEnough(user.id); return (await g.events(user)[`${g.id}:create`]({ config: config ?? {} })).code; },
    join: async (user, code) => { newEnough(user.id); return (await g.events(user)[`${g.id}:join`]({ code })).code; },
  });
  const raja = {
    id: 'raja-rani', rooms,
    create: async (user, config) => { newEnough(user.id); voice.drop(user.id); const code = await rooms.createRoom(user, config ?? undefined); voice.drop(user.id); return code; },
    join: async (user, code) => { newEnough(user.id); voice.drop(user.id); const joined = await rooms.join(user, code); voice.drop(user.id); return joined; },
  };
  social = await createSocial({ sql: store.sql, io, emit, seal: auth.seal, tables: [raja, ...games.map(seat)], ...socialOptions });
  const chat = await createChat({ sql: store.sql, emit, tables: [raja, ...games.map((g) => ({ id: g.id, rooms: g.rooms }))], people: social.people });
  const ranking = createRanking({ sql: store.sql, emit, games: Object.keys(PLAYS), friends: social.friendIds, shy: social.blockers });
  // Whichever game it was: a match has been counted (platform/gameStore.js).
  store.sql.onMatch = (match) => {
    social.played(match.game, match.players.map((p) => p.userId));
    ranking.played(match).catch((e) => log.error('awards not given:', e.message));
  };
  /** What somebody has done in every game, for their profile: what each game says itself, and its rating and numbers. */
  const summaries = async (userId) => {
    const all = { 'raja-rani': await rajaRaniSummary(rooms.totals, userId) };
    for (const g of games) all[g.id] = await g.summary(userId);
    const { games: numbers } = await ranking.about(userId);
    for (const id of Object.keys(all)) all[id] = { ...numbers[id], ...all[id] };
    return all;
  };

  // ---------- REST API
  const api = express.Router();
  const wrap = (fn) => (req, res) =>
    Promise.resolve(fn(req, res)).catch((e) => {
      const { status, ...answer } = answerTo(e);
      if (status >= 500 && !e.expose) log.error('request failed', e, { requestId: req.id, method: req.method, path: req.baseUrl + (req.route?.path ?? '') });
      res.status(status).json({ ...answer, requestId: req.id });
    });

  // Also asks the database. For looking whether everything is well after an update, not for the host's constant checks: every question
  // wakes the database (see the sweeper below).
  let looked = { at: 0 };
  api.get('/health/ready', wrap(async (req, res) => {
    if (Date.now() - looked.at > 10_000) {
      const began = Date.now();
      looked = { at: began, ok: await store.sql.one('SELECT 1 AS x').then(() => true, () => false) };
      looked.ms = Date.now() - began;
    }
    res.status(looked.ok ? 200 : 503).json({ ok: looked.ok, database: { ok: looked.ok, ms: looked.ms }, passwords, build: (process.env.RENDER_GIT_COMMIT ?? '').slice(0, 7) || null, upSeconds: Math.round(process.uptime()) });
  }));
  api.get('/health', (req, res) => res.json({ ok: true, app: 'raja-rani', db: store.kind, rooms: tables.reduce((n, r) => n + r.rooms.size, 0) }));
  // A newer server is about to take this one's place (platform/handover.js).
  api.post('/handover', wrap(async (req, res) => {
    if (await handover.give(req.body ?? {})) res.json({ ok: true });
    else res.sendStatus(403);
  }));

  /** Signing in: `most` tries in ten minutes from one address. */
  const signIn = (path, most, run, status = 200) => api.post(`/auth/${path}`, wrap(async (req, res) => {
    if (auth.limited(`${path}:${addressOf(req)}`, most)) throw new HttpError(429, 'Too many attempts. Try again in a few minutes.');
    const result = await run(req.body ?? {});
    // An app that can renew its token says so, and gets a session of its own (sessions.js).
    res.status(status).json(result.token && result.user && req.body?.session === 1 ? await auth.openSession(result, req.body) : result);
  }));
  signIn('register', 30, (b) => auth.register(b.username, b.password, b), 201);
  signIn('login', 30, async (b) => {
    const { renewed, ...answer } = await auth.login(b.username, b.password);
    if (renewed) onNewPassword(answer);
    return answer;
  });
  // The next short token for the next refresh token. Many phones can share an address, and each comes every quarter of an hour.
  signIn('refresh', 600, (b) => auth.refresh(b.refreshToken, b));
  // Signing out ends the session at the server too, also when the access token has already run out.
  signIn('logout', 60, async (b) => {
    const done = await auth.signOut(b.refreshToken);
    if (done) endedElsewhere(done.userId, done.id);
    return { ok: true };
  });
  for (const way of ['google', 'apple']) {
    signIn(`${way}/start`, 60, () => auth.start(way));
    signIn(way, 30, (b) => auth.withPerson(way, b.idToken, b));
  }
  signIn('forgot', 10, (b) => auth.forgot(b.email, b.language));
  // The page behind a link from an email (platform/pages.js) asks what the link is for, and then uses it.
  signIn('link', 60, (b) => auth.link(b.code));
  signIn('link/use', 30, async (b) => {
    const { result, ...answer } = await auth.useLink(b);
    if (result) onNewPassword(result);
    return answer; // nobody is signed in by it: that happens in the app
  });

  api.get('/meta', (req, res) => res.json({
    contact: process.env.CONTACT_EMAIL || null, app: versions.meta, defaultConfig: defaultConfig(), rules: WRONG_GUESS_RULES, icons: ICONS, colors: COLORS, limits: LIMITS, iceServers: ice.open, signIn: auth.can,
    games: Object.fromEntries(games.map((g) => [g.id, { name: g.name, ...g.meta }])),
  }));
  // What went wrong on a phone (mobile/src/lib/crashes.js). It says nothing about who was holding it.
  api.post('/crash', wrap(async (req, res) => {
    if (auth.limited(`crash:${addressOf(req)}`, 20)) throw new HttpError(429, 'Too many attempts. Try again in a few minutes.');
    const text = (key, most) => String(req.body?.[key] ?? '').slice(0, most);
    const report = { app: text('app', 20), system: text('system', 40), screen: text('screen', 60), message: text('message', 300), stack: text('stack', 3000) };
    if (report.message) {
      await store.saveCrash(report);
      log.error(`crash on a phone: ${report.message.replace(/\s+/g, ' ')} (${report.app}, ${report.system}, ${report.screen})`);
    }
    res.json({ ok: true });
  }));
  const routerFor = (g, add) => { const r = express.Router(); add.call(g, r, wrap); api.use(`/${g.id}`, r); };
  for (const g of games) routerFor(g, g.publicRoutes);

  api.use(auth.middleware);
  for (const g of games) routerFor(g, g.routes);
  const friends = express.Router();
  social.routes(friends, wrap, {
    summary: summaries,
    suspend: async (id, on, why) => { const done = await auth.suspend(id, on, why); if (on) onAccountGone(id); return done; },
  });
  api.use('/social', friends);
  const ranks = express.Router();
  ranking.routes(ranks, wrap);
  api.use('/rank', ranks);
  const writing = express.Router();
  chat.routes(writing, wrap);
  api.use('/chat', writing);

  // How this player's voice finds its way, with a password of their own for the servers that need one.
  api.get('/voice/ways', wrap(async (req, res) => res.json({ iceServers: await ice.servers(req.user.id), relayToken: await auth.voiceToken(req.user) })));

  // One code box for every game: say which game a room code belongs to.
  api.get('/lobby/:code', wrap(async (req, res) => {
    const own = rooms.lookup(req.params.code, req.user.id);
    const info = own ? { game: 'raja-rani', ...own } : games.map((g) => g.rooms.lookup(req.params.code, req.user.id)).find(Boolean);
    if (!info) throw new HttpError(404, 'No room with that code. Check it and try again.');
    res.json(info);
  }));
  // Results in every game, for the Retro Game profile.
  api.get('/stats', wrap(async (req, res) => {
    res.json({ games: await summaries(req.user.id) });
  }));

  api.get('/me', wrap(async (req, res) => {
    const user = await auth.lookAfter(await store.getUser(req.user.id));
    if (!user) throw new HttpError(401, 'Please sign in again.');
    res.json({ user: ownUser(user), preferences: user.preferences ?? {}, savedConfig: user.saved_config ?? null, activeRoom: rooms.roomOf(user.id)?.code ?? null,
      rooms: Object.fromEntries([['raja-rani', rooms.roomOf(user.id)?.code ?? null], ...games.map((g) => [g.id, g.rooms.roomOf(user.id)?.code ?? null])]) });
  }));
  api.put('/me', wrap(async (req, res) => {
    const result = await auth.again(await auth.rename(req.user.id, req.body?.username), req.user.sid);
    await rooms.renameUser(req.user.id, result.user.username);
    for (const g of games) await g.rooms.renameUser(req.user.id, result.user.username);
    // Reconnecting sockets pick up the new name from the fresh token.
    res.json(result);
  }));
  // The rest of an account: every phone that is signed in may change it, some of it only with the password or a code.
  const mine = (method, path, run) => api[method](`/me/${path}`, wrap(async (req, res) => {
    if (path !== 'preferences' && auth.limited(`me:${req.user.id}`, 40)) throw new HttpError(429, 'Too many attempts. Try again in a few minutes.');
    res.json(await run(req.user.id, req.body ?? {}, req.user));
  }));
  mine('put', 'preferences', (id, b) => auth.setPreferences(id, b));
  mine('put', 'display-name', (id, b) => auth.setDisplayName(id, b.displayName));
  mine('put', 'password', async (id, b, me) => {
    const result = await auth.again(await auth.changePassword(id, b.current, b.password), me.sid);
    await auth.sessions.endAll(id, 'password', me.sid);
    onNewPassword(result);
    return result;
  });
  // The phones that are signed in, and signing them out from here.
  // A phone that got the new app changes its long token for a session of its own, so nobody has to sign in again.
  api.post('/auth/session', wrap(async (req, res) => {
    if (req.user.sid) throw new HttpError(400, 'Please sign in again.');
    res.json(await auth.openSession({ user: ownUser(await store.getUser(req.user.id)) }, req.body));
  }));
  mine('get', 'sessions', async (id, b, me) => ({ sessions: (await auth.sessions.list(id)).map((s) => ({ id: s.id, device: s.device, app: s.app, since: s.created_at, usedAt: s.used_at, here: s.id === me.sid })) }));
  mine('post', 'sessions/end', async (id, b, me) => {
    const ids = b.others === true ? (await auth.sessions.list(id)).map((s) => s.id).filter((x) => x !== me.sid) : [String(b.id ?? '')];
    let n = 0;
    for (const sid of ids) if (await auth.sessions.endMine(id, sid)) { n++; endedElsewhere(id, sid); }
    if (!n && b.others !== true) throw new HttpError(404, 'That phone isn’t signed in any more.');
    return { ended: n };
  });
  // For good. First out of every room, so that no table waits for them.
  mine('post', 'delete', async (id, b) => {
    const user = await auth.deleteAccount(id, b);
    for (const line of [voice, ...games.map((g) => g.voice)]) line.drop(id);
    for (const r of [rooms, ...games.map((g) => g.rooms)]) await r.leave(user);
    for (const g of games) await g.forget?.(id);
    await social.forget(id);
    await chat.forget(id);
    await store.closeUser(id);
    if (user.apple_sub) await auth.endApple(b.appleCode);
    auth.forgetEmail(user.email).catch((e) => log.error('Firebase still has a deleted address:', e.message));
    onAccountGone(id);
    return { ok: true };
  });
  mine('post', 'email', (id, b) => auth.setEmail(id, b.email, b.language));
  for (const way of ['google', 'apple']) {
    mine('post', way, (id, b) => auth.connect(way, id, b.idToken));
    mine('delete', way, (id) => auth.disconnect(way, id));
  }

  api.put('/me/config', wrap(async (req, res) => {
    const { config, errors } = sanitizeConfig(req.body?.config);
    if (errors.length) throw new HttpError(400, errors[0]);
    await store.saveUserConfig(req.user.id, config);
    res.json({ config });
  }));
  api.delete('/me/config', wrap(async (req, res) => {
    await store.saveUserConfig(req.user.id, null);
    res.json({ config: defaultConfig() });
  }));

  api.get('/rooms/:code', wrap(async (req, res) => {
    const info = rooms.lookup(req.params.code, req.user.id);
    if (!info) throw new HttpError(404, 'No room with that ID. Check the code and try again.');
    res.json(info);
  }));

  api.get('/rooms/:code/players', wrap(async (req, res) => {
    const ids = rooms.memberIds(req.params.code, req.user.id);
    if (!ids) throw new HttpError(404, 'Room not found.');
    const players = [];
    for (const id of ids) {
      const user = await store.getUser(id);
      if (!user) continue;
      const s = await rooms.totals.profile(id);
      players.push({ userId: id, username: user.username, games: s.games, finished: s.finished, wins: s.wins, winRate: s.win_rate, earned: s.earned });
    }
    res.json({ players });
  }));

  api.get('/history', (req, res) => res.json({ games: [] })); // only app 2.0.0 asks; games aren't kept any more
  api.get('/profile', wrap(async (req, res) => {
    const user = await store.getUser(req.user.id);
    res.json({ user: publicUser(user), stats: await rooms.totals.profile(req.user.id) });
  }));

  app.use('/api', api);
  app.use('/api', (req, res) => res.status(404).json({ error: 'Not found', code: 'not_found', requestId: req.id }));
  // A body that is too big or isn't valid never reaches a route: answer in the same shape.
  app.use('/api', (err, req, res, next) => {
    if (res.headersSent) return next(err);
    const status = err.status >= 400 && err.status < 500 ? err.status : 500;
    if (status === 500) log.error('request failed', err, { requestId: req.id });
    res.status(status).json({ requestId: req.id, code: status === 413 ? 'too_large' : status === 500 ? 'server_error' : 'invalid', error: status === 413 ? 'That is too large to send.' : status === 500 ? 'Something went wrong. Please try again.' : 'That request could not be read.' });
  });

  // The pages the app stores ask for: what is kept, and how to delete an account without the app.
  app.use(pages({ lookAt: social.lookAt }));

  // ---------- static client (production build)
  if (fs.existsSync(path.join(clientDir, 'index.html'))) {
    app.use('/assets', express.static(path.join(clientDir, 'assets'), { maxAge: '365d', immutable: true, index: false })); // their names change with what is in them
    app.use(express.static(clientDir, { maxAge: '1h', index: false }));
    app.get(/^(?!\/socket\.io).*/, (req, res) => res.sendFile(path.join(clientDir, 'index.html')));
  }

  // ---------- realtime
  io.use(async (socket, next) => {
    if (handover.given || versions.closed) return next(new Error('busy')); // the next server is about to answer, or this one is being repaired
    let user;
    try {
      user = await auth.authenticate(socket.handshake.auth?.token);
    } catch (e) {
      log.error('sign-in check failed', e);
      return next(new Error('busy')); // the app keeps its sign-in and tries again
    }
    if (!user) return next(new Error('unauthorized'));
    socket.data.user = user;
    socket.data.packs = socket.handshake.auth?.pack === 1;
    next();
  });

  io.on('connection', (socket) => {
    const user = socket.data.user;
    socket.join(`user:${user.id}`);
    rooms.connect(user.id);
    for (const g of games) g.rooms.connect(user.id);
    social.arrived(user.id);

    const oneMore = bucket(flood);
    const handle = (event, fn) =>
      socket.on(event, async (payload, ack) => {
        const reply = typeof ack === 'function' ? ack : () => {};
        if (!oneMore()) return reply({ ok: false, error: 'Too many attempts. Try again in a few minutes.', code: 'too_many_requests' });
        try {
          if (/:(create|join)$/.test(event)) newEnough(user.id);
          reply({ ok: true, ...((await fn(payload ?? {})) ?? {}) });
        } catch (e) {
          const { status, ...answer } = answerTo(e);
          if (status >= 500 && !e.expose) log.error(`${event} failed`, e, { user: user.id });
          reply({ ...answer, ok: false });
        }
      });

    handle('room:create', async ({ config }) => { voice.drop(user.id); const code = await rooms.createRoom(user, config); voice.drop(user.id); return { code }; });
    handle('room:join', async ({ code }) => { voice.drop(user.id); const joined = await rooms.join(user, code); voice.drop(user.id); return { code: joined }; });
    handle('room:leave', async () => { voice.drop(user.id); await rooms.leave(user); });
    handle('room:config', async ({ config }) => ({ config: await rooms.updateConfig(user, config) }));
    handle('room:kick', async ({ userId }) => { await rooms.kick(user, userId); voice.drop(Number(userId)); });
    handle('game:start', () => rooms.start(user));
    handle('game:guess', ({ accusedId, turn }) => rooms.guess(user, accusedId, turn));
    handle('game:next', () => rooms.nextRound(user));
    handle('game:end', () => rooms.endGame(user));
    handle('game:again', () => rooms.playAgain(user));

    handle('presence', ({ at = null, active }) => {
      socket.data.at = typeof at === 'string' ? at : null;
      if (typeof active === 'boolean') socket.data.active = active; // is the app in front? Apps before 2.4.0 don't say
      whereIs(user.id);
      social.moved(user.id);
    });

    for (const [event, fn] of Object.entries(chat.events(user))) handle(event, fn);
    handle('voice:signal', (payload) => voice.signal(user.id, payload));
    handle('voice:status', (payload) => voice.status(user.id, payload));
    voice.back(user.id);
    voice.sync(user.id);

    for (const g of games) {
      for (const [event, fn] of Object.entries(g.events(user))) handle(event, fn);
      handle(`${g.id}:voice:signal`, (payload) => g.voice.signal(user.id, payload));
      handle(`${g.id}:voice:status`, (payload) => g.voice.status(user.id, payload));
      g.voice.back(user.id);
      g.voice.sync(user.id);
    }

    socket.on('disconnect', () => {
      rooms.disconnect(user.id);
      for (const g of games) g.rooms.disconnect(user.id);
      whereIs(user.id);
      social.moved(user.id);
      if (rooms.isOnline(user.id)) return;
      for (const line of [voice, ...games.map((g) => g.voice)]) line.away(user.id);
    });
  });

  // Rooms are closed as soon as they are old. What is old in the database is only looked for twice a day, because every
  // question wakes it for five minutes: on Neon's free plan an empty server used up most of the month's hours that way.
  let cleared = Date.now();
  const sweep = (now = Date.now()) => {
    const failed = (what) => (e) => log.error(`${what}:`, e.message);
    const all = [allowance.save().catch(failed('voice allowance not saved')), chat.sweep(), ...tables.map((r) => r.sweep().catch(failed('old rooms not closed')))];
    if (now - cleared >= CLEAR_EVERY) {
      cleared = now;
      all.push(social.sweep().catch(failed('old invitations not cleared')), ranking.sweep().catch(failed('old results not cleared')), auth.sessions.sweep().catch(failed('old sessions not cleared')), ...games.map((g) => g.sweep?.().catch(failed('old photos not cleared'))));
    }
    return Promise.all(all);
  };
  const sweeper = setInterval(sweep, 10 * 60_000);
  sweeper.unref();

  return {
    auth,
    app,
    server,
    io,
    store,
    rooms,
    games: Object.fromEntries(games.map((g) => [g.id, g])),
    restored,
    voice,
    relay,
    social,
    ranking,
    chat,
    allowance,
    handover,
    sweep,
    /** The proper end: everybody's matches are saved, and the next server finds them. */
    async stop() {
      const ours = await handover.end();
      await allowance.save();
      return ours ? tables.reduce((n, r) => n + r.rooms.size, 0) : null;
    },
    async close() {
      clearInterval(sweeper);
      social.close();
      relay.close();
      io.close();
      await new Promise((r) => server.close(() => r()));
      for (const g of games) await g.rooms.settled();
      await store.close();
    },
  };
}
