// Which app may play online, a server that is closed for repairs, and a database that is left alone when nobody plays.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { openDatabase } from '../src/db.js';
import { createVersions, older } from '../src/platform/versions.js';
import { app as phoneFile, missing, phoneCode } from './phone.js';
import { closeSockets, connect } from './sockets.js';

delete process.env.DATABASE_URL;
after(closeSockets);
const wait = (ms) => new Promise((done) => { setTimeout(done, ms); });
const listen = async (app) => { await new Promise((done) => { app.server.listen(0, '127.0.0.1', done); }); return `http://127.0.0.1:${app.server.address().port}`; };
let serial = 0;
async function person(url) {
  const username = `v${(++serial).toString(36)}${Math.random().toString(36).slice(2, 7)}`;
  const { token, user } = await (await fetch(`${url}/api/auth/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username, password: 'secret12', email: `${username}@example.com` }) })).json();
  const p = { id: user.id, token };
  p.join = async (to, version) => {
    p.socket?.close();
    p.view = null;
    p.socket = connect(to, { auth: { token, app: version }, transports: ['websocket'], forceNew: true, reconnection: false });
    p.socket.on('ace:state', (s) => { p.view = s; });
    return new Promise((done) => { p.socket.on('connect', () => done('in')); p.socket.on('connect_error', (e) => done(e.message)); });
  };
  p.emit = (event, payload = {}) => new Promise((done) => { p.socket.emit(event, payload, done); });
  p.api = (to, path, method = 'GET', body) => fetch(`${to}/api${path}`, { method, headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: body && JSON.stringify(body) });
  return p;
}

test('which version is older', async () => {
  const cases = [['2.4.0', '2.4.1', true], ['2.4.0', '2.4.0', false], ['2.10.0', '2.9.9', false], ['2.9.9', '2.10', true], ['2.4', '2.4.0', false], ['3', '2.9', false]];
  for (const [a, b, yes] of cases) assert.equal(older(a, b), yes, `${a} < ${b}`);
  assert.equal(older(undefined, '2.3.0'), true, 'an app that doesn’t say its version is old');
  assert.equal(older('2.0.0', 'soon'), false, 'a setting that is no version locks nobody out');
  if (missing) return;
  await phoneCode();
  const phone = await import(phoneFile('platform/versions.js'));
  for (const [a, b, yes] of cases) assert.equal(phone.older(a, b), yes, `on the phone: ${a} < ${b}`);
  const app = { least: '2.4.0', newest: '2.5.0', closed: false };
  assert.deepEqual(['2.3.0', '2.4.0', '2.5.0', '2.6.0', undefined].map((v) => phone.verdict(app, v)), ['must', 'may', null, null, null]);
  assert.equal(phone.verdict({ ...app, closed: true }, '2.6.0'), 'closed');
  assert.equal(phone.verdict(undefined, '1.0.0'), null, 'a server that says nothing');
  assert.equal(phone.verdict({ least: null, newest: null, closed: false }, '1.0.0'), null, 'and nothing is set');
});

test('an app that is too old can’t come into a room, is told why, and still finishes its match', async () => {
  const store = await openDatabase({});
  const { close } = store;
  store.close = async () => {};
  const before = await createApp({ store, clientDir: '/nowhere' });
  let url = await listen(before);
  const [a, b] = [await person(url), await person(url)];
  await a.join(url, '2.3.0');
  await b.join(url, '2.5.0');
  const { code } = await a.emit('ace:create', { config: { rounds: 1 } });
  assert.ok((await b.emit('ace:join', { code })).ok);
  assert.ok((await a.emit('ace:start')).ok);
  await before.stop();
  await before.close();

  const now = await createApp({ store, clientDir: '/nowhere', versions: createVersions({ APP_LEAST: '2.4.0', APP_NEWEST: '2.5.0', APK_URL: 'https://example.com/app.apk' }) });
  url = await listen(now);
  assert.deepEqual((await (await fetch(`${url}/api/meta`)).json()).app, { least: '2.4.0', newest: '2.5.0', closed: false, get: { android: 'https://example.com/app.apk', ios: null } });
  assert.equal(await a.join(url, '2.3.0'), 'in');
  await wait(150);
  assert.equal(a.view.code, code, 'their match goes on');
  const old = /too old to play online\. Please update/;
  const c = await person(url), d = await person(url);
  await c.join(url, '2.3.0');
  for (const event of ['room:create', 'ace:create', 'wwe:create', 'bingo:create', 'cricket:create']) assert.match((await c.emit(event, {})).error, old, event);
  assert.match((await c.emit('ace:join', { code })).error, old);
  await d.join(url, '2.4.0');
  assert.ok((await d.emit('ace:create', {})).ok, 'the oldest that is allowed');
  // Two phones of one player: the newer one counts.
  await c.join(url, undefined);
  assert.match((await c.emit('bingo:create', {})).error, old, 'an app from before 2.3.0 doesn’t say its version');
  const second = connect(url, { auth: { token: c.token, app: '2.4.0' }, transports: ['websocket'], forceNew: true });
  await new Promise((done) => { second.on('connect', done); });
  assert.ok((await new Promise((done) => { second.emit('bingo:create', {}, done); })).ok);
  await now.stop();
  await now.close();
  await close();
});

test('closed for repairs: nobody gets in, and every match waits as it is', async () => {
  const store = await openDatabase({});
  const { close } = store;
  store.close = async () => {};
  const open = await createApp({ store, clientDir: '/nowhere' });
  let url = await listen(open);
  const people = [await person(url), await person(url)];
  for (const p of people) await p.join(url, '2.4.0');
  const { code } = await people[0].emit('ace:create', { config: { rounds: 1 } });
  await people[1].emit('ace:join', { code });
  assert.ok((await people[0].emit('ace:start')).ok);
  await wait(300);
  const { hand } = people[0].view.match;
  await open.stop();
  await open.close();

  const timing = { ace: { backMs: 150, lobbyBackMs: 150 } }; // whoever is missing would be out of the match after so short a time
  const shut = await createApp({ store, timing, clientDir: '/nowhere', versions: createVersions({ MAINTENANCE: '1' }) });
  url = await listen(shut);
  assert.equal((await (await fetch(`${url}/api/meta`)).json()).app.closed, true);
  assert.equal((await fetch(`${url}/api/health`)).status, 200, 'the host must not think it is broken');
  assert.equal((await people[0].api(url, '/me')).status, 503);
  assert.equal(await people[0].join(url, '2.4.0'), 'busy', 'the app keeps the sign-in and tries again');
  await wait(500);
  await shut.sweep(Date.now() + 86_400_000);
  await shut.stop();
  await shut.close();

  const again = await createApp({ store, clientDir: '/nowhere' });
  assert.equal(again.restored, 1);
  url = await listen(again);
  for (const p of people) assert.equal(await p.join(url, '2.4.0'), 'in');
  await wait(200);
  assert.equal(people[0].view.match.seats.length, 2, 'nobody was put out meanwhile');
  assert.deepEqual([...people[0].view.match.hand].sort(), [...hand].sort());
  await again.close();
  await close();
});

test('when nobody plays, the database is left alone, and old things are cleared twice a day', async () => {
  const store = await openDatabase({});
  let asked = [];
  for (const name of ['query', 'one', 'many', 'exec']) {
    const real = store.sql[name];
    if (real) store.sql[name] = (sql, ...rest) => { asked.push(sql); return real(sql, ...rest); };
  }
  const app = await createApp({ store, clientDir: '/nowhere' });
  const url = await listen(app);
  await fetch(`${url}/api/health`);
  await fetch(`${url}/api/meta`);
  const start = Date.now();
  asked = [];
  for (let minute = 10; minute < 12 * 60; minute += 10) await app.sweep(start + minute * 60_000);
  assert.deepEqual(asked, [], 'twelve hours without anybody');
  await app.sweep(start + 12 * 3600_000 + 1000);
  assert.ok(asked.some((sql) => /invites/.test(sql)) && asked.some((sql) => /wwe_photos/.test(sql)) && asked.some((sql) => /cricket_photos/.test(sql)), 'then old invitations and photos go');
  asked = [];
  await app.sweep(start + 13 * 3600_000);
  assert.deepEqual(asked, []);
  await app.close();
});
