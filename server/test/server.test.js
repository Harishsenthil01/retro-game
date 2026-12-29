// The server as a service: a new one takes over from an old one without losing a match, nobody can use up what belongs to
// everybody, and no request, however strange, makes it stumble.
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import js from 'bcryptjs';
import { createApp } from '../src/app.js';
import { openDatabase } from '../src/db.js';
import { createAllowance } from '../src/platform/allowance.js';
import { bucket, perMinute } from '../src/platform/limits.js';
import * as passwords from '../src/platform/passwords.js';
import { state } from '../src/platform/watch.js';
import { closeSockets, connect } from './sockets.js';

delete process.env.DATABASE_URL;
const wait = (ms) => new Promise((done) => { setTimeout(done, ms); });
async function until(ok, what, ms = 8000) {
  for (const end = Date.now() + ms; ; await wait(10)) {
    if (await ok()) return;
    if (Date.now() > end) assert.fail(`waited in vain ${what}`);
  }
}
const listen = async (app) => { await new Promise((done) => { app.server.listen(0, '127.0.0.1', done); }); return `http://127.0.0.1:${app.server.address().port}`; };
const stumbles = [];
const { error } = console;
before(() => { console.error = (...x) => { const line = x.map(String).join(' ').slice(0, 300); if (!line.includes('MODULE_TYPELESS')) stumbles.push(line); }; }); // that one is only about how a file of the app is read here
after(() => { console.error = error; });

let serial = 0;
async function player(url) {
  const username = `s${(++serial).toString(36)}${Math.random().toString(36).slice(2, 7)}`;
  const { token, user } = await fetch(`${url}/api/auth/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username, password: 'secret12', email: 'player@example.com' }) }).then((r) => r.json());
  const p = { id: user.id, username, token, refused: [] };
  p.connect = async (to = url, auth = {}) => {
    p.socket?.close();
    p.socket = connect(to, { auth: { token, ...auth }, transports: ['websocket'], forceNew: true, reconnection: false });
    p.socket.on('ace:state', (s) => { p.state = s; });
    p.socket.on('ace:voice:state', (s) => { p.voice = s; });
    p.socket.on('connect_error', (e) => p.refused.push(e.message));
    await new Promise((done) => { p.socket.on('connect', done); p.socket.on('connect_error', done); });
    return p.socket.connected;
  };
  p.emit = (event, payload = {}) => new Promise((done) => { p.socket.emit(event, payload, done); });
  await p.connect();
  return p;
}
async function table(url, n = 2) {
  const people = [];
  for (let i = 0; i < n; i++) people.push(await player(url));
  const { code } = await people[0].emit('ace:create', { config: { rounds: 1 } });
  for (const p of people.slice(1)) assert.ok((await p.emit('ace:join', { code })).ok);
  return { people, code };
}
/** The next card of whoever's turn it is. */
async function playOne(people) {
  await until(() => people.some((p) => p.state?.match?.phase === 'play' && p.state.match.turnId === p.id && people.every((q) => q.state?.match?.turn === p.state.match.turn)), 'for a turn');
  const p = people.find((q) => q.state.match.turnId === q.id);
  const m = p.state.match;
  const follow = m.hand.filter((c) => m.table.length && c.at(-1) === m.table[0].card.at(-1));
  const r = await p.emit('ace:play', { card: (follow.length ? follow : m.hand)[0], turn: m.turn });
  assert.ok(r.ok, r.error);
  await until(() => people.every((q) => q.state.match.turn > m.turn || q.state.match.phase !== 'play'), 'for the others to see it');
}

describe('one server after the other', { concurrency: 1 }, () => {
  test('a new server takes a running match over exactly as it is, and the old one lets go', async () => {
    const store = await openDatabase({});
    const { close } = store;
    store.close = async () => {}; // two servers share it here
    const one = await createApp({ store, clientDir: '/nowhere' });
    const here = await listen(one);
    const { people, code } = await table(here);
    assert.ok((await people[0].emit('ace:start')).ok);
    await playOne(people);
    await playOne(people);
    await playOne(people); // the last moves are only in the server's memory: a match is saved every few seconds
    const was = structuredClone(one.games.ace.rooms.rooms.get(code).match);

    process.env.RENDER_EXTERNAL_URL = here;
    const two = await createApp({ store, clientDir: '/nowhere' });
    delete process.env.RENDER_EXTERNAL_URL;
    const there = await listen(two);
    const now = two.games.ace.rooms.rooms.get(code).match;
    assert.equal(now.turn, was.turn);
    assert.deepEqual(now.hands ?? now.players, was.hands ?? was.players, 'every hand as it was');

    // The old one takes nobody any more, and says so in a way that every app understands and tries again.
    await until(() => people.every((p) => !p.socket.connected), 'for the old connections to end');
    assert.equal(await people[0].connect(here), false);
    assert.equal(people[0].refused.at(-1), 'busy');
    assert.equal((await fetch(`${here}/api/me`, { headers: { authorization: `Bearer ${people[0].token}` } })).status, 503);
    assert.equal((await fetch(`${here}/api/health`)).status, 200, 'the host must not think it is broken');

    // Everybody plays on at the new one.
    for (const p of people) assert.ok(await p.connect(there));
    await playOne(people);
    // One card more was played. If it ended the turn round the table, the number of the turn only goes up afterwards.
    const cards = (m) => 52 - Object.values(m.hands).flat().length;
    const after = structuredClone(two.games.ace.rooms.rooms.get(code).match);
    assert.ok(after.turn > was.turn || cards(after) !== cards(was) || after.phase !== was.phase, 'they play on');
    await one.stop(); // the host ends the old one a minute later: it must not write its old picture over the new one
    await two.games.ace.rooms.halt();
    const saved = (await two.games.ace.rooms.saved.loadRooms()).find((r) => r.code === code);
    assert.ok(saved.match.turn >= after.turn);
    assert.ok(saved.match.turn > after.turn || JSON.stringify(saved.match.hands) === JSON.stringify(after.hands), 'the newer picture is the one that is kept');
    await one.close();
    await two.close();
    await close();
  });

  test('a proper end saves what has just happened, and the next start asks nobody', async () => {
    const store = await openDatabase({});
    const { close } = store;
    store.close = async () => {};
    const one = await createApp({ store, clientDir: '/nowhere' });
    const { people, code } = await table(await listen(one));
    assert.ok((await people[0].emit('ace:start')).ok);
    await playOne(people);
    const { turn } = one.games.ace.rooms.rooms.get(code).match;
    await one.stop();
    assert.equal(await store.getMeta('server:open'), null);
    await one.close();
    process.env.RENDER_EXTERNAL_URL = 'http://10.255.255.1'; // nobody answers there: it would take seconds
    const t = Date.now();
    const two = await createApp({ store, clientDir: '/nowhere' });
    delete process.env.RENDER_EXTERNAL_URL;
    assert.ok(Date.now() - t < 3000);
    assert.equal(two.games.ace.rooms.rooms.get(code).match.turn, turn);
    await two.close();
    await close();
  });

  test('if the new server never comes, the old one goes on after a while', async () => {
    const { createHandover } = await import('../src/platform/handover.js');
    const store = await openDatabase({});
    const done = [];
    const make = (more) => createHandover({ store, seal: (x) => `sealed ${x}`, stop: async () => { done.push('stop'); }, goOn: async () => { done.push('go on'); }, ...more });
    const old = make({ comesBack: 40 });
    await old.take();
    const at = Date.now();
    assert.equal(await old.give({ id: 'new', at, seal: 'sealed something else' }), false);
    assert.equal(await old.give({ id: 'new', at: at - 120_000, seal: `sealed handover:new:${at - 120_000}` }), false, 'an old letter');
    assert.equal(await old.give({ id: 'new', at, seal: `sealed handover:new:${at}` }), true);
    assert.equal(old.given, true);
    await until(() => done.includes('go on'), 'for it to go on');
    assert.equal(old.given, false);
    assert.deepEqual(done, ['stop', 'go on']);
    await store.close();
  });
});

describe('what belongs to everybody', { concurrency: 1 }, () => {
  let app;
  let url;
  before(async () => { app = await createApp({ clientDir: '/nowhere' }); url = await listen(app); });
  after(async () => { closeSockets(); await app.close(); });

  test('a phone that floods the server is refused, and the others don’t notice', async () => {
    const { people: [a, b] } = await table(url);
    const answers = await Promise.all(Array.from({ length: 900 }, () => a.emit('ace:config', { config: { rounds: 2 } })));
    const refused = answers.filter((r) => !r.ok);
    assert.ok(refused.length > 300, `${refused.length} refused`);
    assert.match(refused[0].error, /Too many attempts/);
    assert.ok((await b.emit('presence', { at: 'ace' })).ok);
    await wait(400);
    assert.ok((await a.emit('ace:config', { config: { rounds: 1 } })).ok, 'and after a moment it may again');
  });

  test('a message as large as a book ends the connection', async () => {
    const p = await player(url);
    p.socket.emit('ace:create', { config: { x: 'x'.repeat(200_000) } });
    await until(() => !p.socket.connected, 'for the end of the connection');
  });

  test('limits: many at once, then so many a second; and so many requests in a minute', () => {
    let t = 0;
    const ok = bucket({ burst: 3, each: 2, now: () => t });
    assert.deepEqual([ok(), ok(), ok(), ok()], [true, true, true, false]);
    t = 500;
    assert.deepEqual([ok(), ok()], [true, false]);
    t = 60_000;
    assert.deepEqual([ok(), ok(), ok(), ok()], [true, true, true, false], 'never more than the burst');
    const may = perMinute(2, () => t);
    assert.deepEqual([may('a'), may('a'), may('a'), may('b')], [true, true, false, true]);
    t += 60_000;
    assert.equal(may('a'), true);
  });

  test('voices have an allowance of their own; when it is used up, everybody can still play', async () => {
    let t = Date.UTC(2026, 11, 31, 23, 50);
    const kept = new Map();
    const store = { getMeta: async (k) => kept.get(k) ?? null, setMeta: async (k, v) => { kept.set(k, v); } };
    const { warn } = console;
    const warned = [];
    console.warn = (x) => warned.push(x);
    const a = createAllowance({ store, gb: '0.000001', now: () => t });
    await a.load();
    assert.equal(a.spend(600), true);
    assert.equal(a.spend(600), true);
    assert.equal(a.spend(600), false);
    assert.equal(a.spend(600), false);
    assert.equal(warned.length, 1, 'said once');
    await a.save();
    const again = createAllowance({ store, gb: '0.000001', now: () => t });
    await again.load();
    assert.equal(again.spend(1), false, 'a restart doesn’t give a new one');
    t += 20 * 60_000; // January
    assert.equal(again.spend(600), true);
    console.warn = warn;
    assert.equal(createAllowance({ store, gb: '' }).most, Infinity);

    const { people: [x, y] } = await table(url);
    const got = [];
    const way = (p) => new Promise((done) => { const w = new WebSocket(`${url.replace('http', 'ws')}/voice`, { headers: { authorization: `Bearer ${p.token}` } }); w.on('open', () => done(w)); w.on('message', (m) => got.push(m)); });
    const [one, two] = [await way(x), await way(y)];
    const packet = Buffer.alloc(100);
    packet.writeUInt32BE(y.id, 0);
    one.send(packet);
    await until(() => got.length === 1, 'for a voice');
    assert.equal(app.allowance.used, 170);
    const { spend } = app.allowance;
    app.allowance.spend = () => false;
    one.send(packet);
    await wait(60);
    assert.equal(got.length, 1);
    app.allowance.spend = spend;
    assert.ok((await x.emit('ace:start')).ok);
    one.close();
    two.close();
  });

  test('the way for voices waits for a slow database, and other doors are shut', async () => {
    const p = await player(url);
    const { getUser } = app.store;
    app.store.getUser = async (id) => { await wait(1400); return getUser(id); }; // a database that is just waking up
    const w = new WebSocket(`${url.replace('http', 'ws')}/voice`, { headers: { authorization: `Bearer ${p.token}` } });
    await new Promise((yes, no) => { w.on('open', yes); w.on('error', no); });
    app.store.getUser = getUser;
    w.close();
    const other = new WebSocket(`${url.replace('http', 'ws')}/somewhere`);
    await assert.rejects(new Promise((yes, no) => { other.on('open', yes); other.on('error', no); }), /404/);
    const many = [];
    for (let i = 0; i < 6; i++) many.push(await new Promise((done) => { const x = new WebSocket(`${url.replace('http', 'ws')}/voice`, { headers: { authorization: `Bearer ${p.token}` } }); x.on('open', () => done(x)); x.on('error', () => {}); }));
    await until(() => app.relay.phones.get(p.id).size === 4, 'for the oldest ones to be closed');
    for (const x of many) x.close();
  });

  test('friends with an older app are pointed out', async () => {
    const { people: [a, b] } = await table(url);
    await a.connect(url, { app: '2.3.0' });
    await until(() => a.voice, 'for the voices');
    assert.deepEqual(a.voice.old, [b.id]);
    b.voice = null;
    await b.connect(url, { app: '2.3.0' });
    await until(() => b.voice, 'for the voices');
    assert.equal(b.voice.old, undefined);
  });

  test('large messages come packed to apps that can unpack, and as before to the others', async () => {
    const { people: [a, b] } = await table(url);
    const { unpack } = await import('../../mobile/src/lib/unpack.js');
    a.socket.close();
    let packed = 0;
    let plain = 0;
    const seen = [];
    await new Promise((done) => {
      a.socket = connect(url, { auth: { token: a.token, app: '2.3.0', pack: 1 }, transports: ['websocket'], forceNew: true });
      unpack(a.socket);
      a.socket.on('z', (d) => { packed += d.length ?? d.byteLength; });
      a.socket.on('ace:state', (s) => { a.state = s; plain += JSON.stringify(s).length; });
      a.socket.onAny((event) => seen.push(event));
      a.socket.on('connect', done);
    });
    assert.ok((await a.emit('ace:start')).ok);
    await until(() => a.state?.match && b.state?.match, 'for the match');
    await playOne([a, b]);
    assert.ok(seen.includes('ace:state'), 'also whoever listens to everything hears it by its own name');
    assert.ok(packed > 0 && packed < plain * 0.6, `${packed} instead of ${plain}`);
    assert.equal(a.state.match.turn, b.state.match.turn);
  });

  test('passwords: both ways of checking them agree', async () => {
    const made = await passwords.hash('secret12');
    assert.ok(made.startsWith('$argon2id$v=19$m=19456,t=2,p=1$'));
    assert.ok(await passwords.matches('secret12', made));
    assert.equal(await passwords.matches('secret13', made), false);
    assert.equal(passwords.old(made), false);
    assert.equal(passwords.old(await js.hash('secret12', 10)), true, 'one from before is made anew at the next sign-in');
    assert.ok(await passwords.matches('secret12', await js.hash('secret12', 10)));
    assert.equal(await passwords.matches('secret13', await js.hash('secret12', 10)), false);
    assert.equal(passwords.kind, 'argon2id');
  });

  test('the line for the log says how the server is doing and names nobody', () => {
    const s = state(app);
    for (const v of Object.values(s)) assert.ok(Number.isFinite(v));
    assert.ok(s.memoryMB > 20);
  });

  // Every address the server has, read from the server itself, so that a new one is tried as well.
  const paths = () => {
    const out = [];
    const walk = (stack, base) => {
      for (const l of stack) {
        if (l.route) for (const m of Object.keys(l.route.methods)) out.push([m.toUpperCase(), base + l.route.path]);
        else if (l.handle?.stack) walk(l.handle.stack, base + (l.at ?? ''));
      }
    };
    walk(app.app.router.stack, '');
    return out;
  };

  test('without signing in only a handful of addresses answer', async () => {
    const open = new Set();
    for (const [method, path] of paths()) {
      for (const prefix of ['/api', '/api/wwe', '/api/bingo', '/api/ace', '/api/cricket', '/api/social']) {
        const res = await fetch(url + prefix + path.replace(/:\w+/g, '1'), { method, headers: { 'x-forwarded-for': '10.4.4.4' } });
        const text = await res.text();
        // A photo that isn't there says 404 as well, but not in the words of "there is no such address" or "sign in".
        if (res.status !== 401 && !/"error":"Not found"/.test(text)) open.add(`${method} ${prefix}${path}`);
      }
    }
    const signIn = ['register', 'login', 'google/start', 'google', 'apple/start', 'apple', 'forgot', 'link', 'link/use', 'refresh', 'logout'].map((x) => `POST /api/auth/${x}`);
    const allowed = ['GET /api/health', 'GET /api/health/ready', 'GET /api/meta', 'POST /api/handover', 'POST /api/crash', 'GET /api/wwe/photos/:id', 'GET /api/cricket/photos/:id', ...signIn];
    assert.deepEqual([...open].filter((x) => !allowed.includes(x)), []);
    assert.ok(open.has('GET /api/meta') && open.size >= 8, [...open].join());
  });

  test('no request makes the server stumble, whatever is in it', async () => {
    const p = await player(url);
    const list = paths();
    assert.ok(list.length > 50, `${list.length} addresses`);
    const prefixes = ['/api', '/api/wwe', '/api/bingo', '/api/ace', '/api/cricket', '/api/social', ''];
    const bodies = [undefined, '', '{', 'null', '[]', '{}', '"x"', '{"config":null}', '{"config":[1]}', '{"username":{"a":1},"password":[],"code":{},"email":{},"idToken":5}', `{"__proto__":{"x":1},"stats":{"rank":"NaN"},"name":"${'x'.repeat(5000)}","values":{"1":null}}`];
    const ids = ['1', '0', '-1', 'x', '99999999999999999999', '%00', '%F0%9F%92%A5', "1'--"];
    let asked = 0;
    let served = 0;
    for (const [method, path] of list) {
      if (/me\/delete|auth\/(forgot|link)/.test(path)) continue; // they are tried elsewhere, with a stand-in for the emails
      const some = path.includes(':') ? ids : ['1'];
      await Promise.all(some.flatMap((id) => prefixes.map(async (prefix, i) => {
        const body = method === 'GET' ? undefined : bodies[(asked + i) % bodies.length];
        const signedIn = (asked++ + i) % 3 !== 0;
        const res = await fetch(url + prefix + path.replace(/:\w+/g, id), { method, body, headers: { ...(body === undefined ? {} : { 'content-type': 'application/json' }), ...(signedIn ? { authorization: `Bearer ${p.token}` } : {}), 'x-forwarded-for': `10.3.${asked >> 8 & 255}.${asked & 255}` } });
        const text = await res.text();
        assert.ok(res.status < 500 || /switched on yet/.test(text), `${method} ${prefix}${path} (${id}) with ${String(body).slice(0, 60)}: ${res.status} ${text.slice(0, 200)}`);
        if (res.status !== 404) served++;
      })));
    }
    assert.ok(served > 100, `${served} of ${asked} answered`);
    assert.deepEqual(stumbles, []);
    assert.equal((await fetch(`${url}/api/health`)).status, 200);
  });
});
