// Signing in and staying signed in: short access tokens, refresh tokens that are good once, phones that can be signed out from
// another one, and what happens when somebody has copied a token, or the line breaks at the worst moment.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import js from 'bcryptjs';
import jwt from 'jsonwebtoken';
import WebSocket from 'ws';
import { createApp } from '../src/app.js';
import { closeSockets, connect } from './sockets.js';

delete process.env.DATABASE_URL;
let app, url, serial = 0;
before(async () => {
  app = await createApp({ databaseUrl: process.env.TEST_DATABASE_URL, clientDir: '/nowhere' });
  await new Promise((done) => { app.server.listen(0, '127.0.0.1', done); });
  url = `http://127.0.0.1:${app.server.address().port}`;
});
after(async () => { closeSockets(); await app.close(); });
const wait = (ms) => new Promise((done) => { setTimeout(done, ms); });
async function until(ok, what) { for (const end = Date.now() + 5000; ; await wait(10)) { if (await ok()) return; if (Date.now() > end) assert.fail(`waited in vain ${what}`); } }
async function ask(method, path, { token, body } = {}) {
  const res = await fetch(`${url}/api${path}`, { method, headers: { 'content-type': 'application/json', 'x-forwarded-for': `10.6.${serial % 250}.1`, ...(token && { authorization: `Bearer ${token}` }) }, body: body && JSON.stringify(body) });
  return { status: res.status, id: res.headers.get('x-request-id'), ...(await res.json()) };
}
const NEW = { session: 1, device: 'Pixel 9', app: '2.5.0' };
async function person(more = NEW) {
  const username = `s${(++serial).toString(36)}${Math.random().toString(36).slice(2, 7)}`;
  return { username, ...(await ask('POST', '/auth/register', { body: { username, password: 'secret12', email: `${username}@example.com`, ...more } })) };
}
const signIn = (p, more = NEW) => ask('POST', '/auth/login', { body: { username: p.username, password: p.password ?? 'secret12', ...more } });
const renew = (refreshToken) => ask('POST', '/auth/refresh', { body: { refreshToken, app: '2.5.0' } });
const me = async (token) => (await ask('GET', '/me', { token })).status;
const live = (token) => new Promise((done) => { const s = connect(url, { auth: { token }, transports: ['websocket'], forceNew: true, reconnection: false }); s.on('connect', () => done(s)); s.on('connect_error', (e) => done(e.message)); });

test('a new app gets a short token and one to renew it with, and the database knows neither', async () => {
  const p = await person();
  assert.equal(p.status, 201);
  const claim = jwt.decode(p.token);
  assert.equal(claim.exp - claim.iat, 900, 'a quarter of an hour');
  assert.equal(p.expiresIn, 900);
  assert.ok(p.refreshToken.length > 70);
  const { rows } = await app.store.sql.query('SELECT * FROM sessions WHERE user_id = $1', [p.user.id]);
  assert.equal(rows.length, 1);
  assert.ok(!JSON.stringify(rows).includes(p.refreshToken.split('.')[1]), 'only its hash');
  assert.deepEqual([rows[0].device, rows[0].app], ['Pixel 9', '2.5.0']);
  assert.ok(!JSON.stringify(p.user).includes('hash'));

  const next = await renew(p.refreshToken);
  assert.equal(next.status, 200);
  assert.notEqual(next.refreshToken, p.refreshToken);
  assert.deepEqual([await me(next.token), await me(p.token)], [200, 200], 'the old access token still runs out by itself');
});

test('a refresh token is good once: whoever uses a copy ends the session for both', async () => {
  const p = await person();
  const mine = await renew(p.refreshToken);
  assert.equal(await me(mine.token), 200); // the phone has it, and uses it
  const thief = await renew(p.refreshToken); // somebody who had copied the first one
  assert.deepEqual([thief.status, thief.code, thief.why], [401, 'session_over', 'reused']);
  assert.equal((await renew(mine.refreshToken)).status, 401, 'the real phone has to sign in again');
  assert.equal(await me(mine.token), 401, 'and its access token ends at once');

  // The other way round: the thief is first, and the real phone notices.
  const q = await person();
  const stolen = await renew(q.refreshToken);
  assert.equal(await me(stolen.token), 200);
  assert.equal((await renew(q.refreshToken)).why, 'reused');
  assert.equal(await me(stolen.token), 401, 'the thief is out as well');
});

test('the line breaks just as the answer comes: the phone may ask again with what it has', async () => {
  const p = await person();
  await me(p.token);
  let last = p.refreshToken;
  for (let i = 0; i < 3; i++) assert.equal((await renew(last)).status, 200, 'the answer got lost, once more'); // it never uses what it was given
  const got = await renew(last);
  assert.equal(await me(got.token), 200);
  assert.equal((await renew(last)).status, 401, 'now it has it, so the old one is over');
  // Two requests at the same moment: one of them wins, and nothing breaks.
  const q = await person();
  await me(q.token);
  const both = await Promise.all([renew(q.refreshToken), renew(q.refreshToken), renew(q.refreshToken)]);
  assert.ok(both.some((r) => r.status === 200));
  assert.ok(both.every((r) => r.status === 200 || r.code === 'busy'), JSON.stringify(both.map((r) => r.code)));
  const good = both.filter((r) => r.status === 200).at(-1);
  assert.ok([200, 401].includes((await renew(good.refreshToken)).status));
});

test('made-up, changed and old tokens', async () => {
  const p = await person();
  const [id] = p.refreshToken.split('.');
  for (const bad of [undefined, null, '', 'x', id, `${id}.${'A'.repeat(43)}`, p.token, { a: 1 }, ['x']]) {
    const r = await renew(bad);
    assert.deepEqual([r.status, r.code], [401, 'session_over'], JSON.stringify(bad));
  }
  assert.equal((await renew(p.refreshToken)).status, 200, 'none of that has harmed the real one');
  const secret = await app.store.getMeta('jwt_secret');
  const claim = jwt.decode(p.token);
  for (const token of [
    jwt.sign({ ...claim, exp: 1 }, secret), jwt.sign({ sub: claim.sub, s: 0, sid: claim.sid, g: 1 }, 'another secret'), jwt.sign({ sub: claim.sub + 1, s: 0, sid: claim.sid, g: 1 }, secret),
    jwt.sign({ sub: claim.sub, s: 0, sid: 'nobody', g: 1 }, secret), `${Buffer.from('{"alg":"none"}').toString('base64url')}.${p.token.split('.')[1]}.`, jwt.sign({ sub: claim.sub, s: 0, sid: claim.sid, p: 'voice' }, secret),
  ]) { assert.equal(await me(token), 401); assert.equal(await live(token), 'unauthorized'); }
  await app.store.sql.query(`UPDATE sessions SET expires_at = now() - interval '1 minute' WHERE id = $1`, [claim.sid]);
  const late = await person();
  assert.equal((await renew(late.refreshToken)).status, 200);
});

test('signing out ends it at the server; other phones are signed out from here, at once', async () => {
  const p = await person();
  const tablet = await signIn(p, { ...NEW, device: 'iPad <b>' });
  const old = await signIn(p, { ...NEW, device: 'Old phone' });
  const { sessions } = await ask('GET', '/me/sessions', { token: p.token });
  assert.deepEqual(sessions.map((s) => s.device).sort(), ['Old phone', 'Pixel 9', 'iPad b']);
  assert.deepEqual(sessions.filter((s) => s.here).map((s) => s.device), ['Pixel 9']);

  const line = await live(old.token);
  assert.equal((await ask('POST', '/me/sessions/end', { token: p.token, body: { id: sessions.find((s) => s.device === 'Old phone').id } })).ended, 1);
  await until(() => !line.connected, 'for the old phone to be cut off');
  assert.deepEqual([await me(old.token), (await renew(old.refreshToken)).why], [401, 'elsewhere']);
  assert.equal((await ask('POST', '/auth/logout', { body: { refreshToken: tablet.refreshToken } })).status, 200);
  assert.deepEqual([await me(tablet.token), (await renew(tablet.refreshToken)).why], [401, 'signed_out']);
  assert.equal((await ask('POST', '/auth/logout', { body: { refreshToken: 'nonsense' } })).status, 200, 'signing out twice is fine');

  // Nobody can end somebody else's.
  const other = await person();
  const [theirs] = (await ask('GET', '/me/sessions', { token: other.token })).sessions;
  assert.equal((await ask('POST', '/me/sessions/end', { token: p.token, body: { id: theirs.id } })).status, 404);
  assert.equal(await me(other.token), 200);
  await signIn(p); await signIn(p);
  assert.equal((await ask('POST', '/me/sessions/end', { token: p.token, body: { others: true } })).ended, 2);
  assert.equal(await me(p.token), 200, 'this phone stays');
  // At most ten: the one that wasn't used for the longest time goes.
  for (let i = 0; i < 11; i++) await signIn(p);
  assert.equal((await ask('GET', '/me/sessions', { token: (await signIn(p)).token })).sessions.length, 10);
});

test('a new password and a new name: this phone goes on, all others are out', async () => {
  const p = await person();
  const second = await signIn(p);
  const long = await signIn(p, {}); // an app up to 2.4.0
  const changed = await ask('PUT', '/me/password', { token: p.token, body: { current: 'secret12', password: 'another-secret' } });
  assert.deepEqual([changed.status, await me(changed.token), await me(second.token), await me(long.token)], [200, 200, 401, 401]);
  assert.equal(changed.refreshToken, undefined, 'the refresh token of this phone stays good');
  assert.equal((await renew(second.refreshToken)).why, 'password');
  const next = await renew(p.refreshToken);
  assert.equal(next.status, 200);
  const named = await ask('PUT', '/me', { token: next.token, body: { username: `${p.username}x` } });
  assert.equal(jwt.decode(named.token).name, `${p.username}x`);
  assert.equal(await me(named.token), 200);
});

test('passwords: Argon2id, old ones are made anew, and easy ones are refused', async () => {
  const p = await person();
  const of = async (id) => (await app.store.getUser(id)).password_hash;
  assert.match(await of(p.user.id), /^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
  await app.store.updateUser(p.user.id, { password_hash: await js.hash('short1', 10) }); // from before: bcrypt, and only six letters
  assert.equal((await signIn({ ...p, password: 'wrong-one' })).status, 401);
  assert.equal((await signIn({ ...p, password: 'short1' })).status, 200, 'an old account keeps working');
  assert.match(await of(p.user.id), /^\$argon2id\$/);
  assert.equal((await signIn({ ...p, password: 'short1' })).status, 200);
  for (const password of ['short12', 'password', '12345678', 'aaaaaaaa', 'x'.repeat(101)]) {
    const r = await ask('POST', '/auth/register', { body: { username: `w${serial}_${Math.random().toString(36).slice(2, 7)}`, password, email: 'w@example.com' } });
    assert.deepEqual([r.status, r.code], [400, 'weak_password'], password);
  }
  assert.equal((await ask('POST', '/auth/register', { body: { username: 'same_as_it', password: 'Same_As_It', email: 'w@example.com' } })).code, 'weak_password');
});

test('apps up to 2.4.0 go on as before, until that is switched off', async () => {
  const p = await person({});
  assert.equal(p.refreshToken, undefined);
  const claim = jwt.decode(p.token);
  assert.equal(claim.exp - claim.iat, 30 * 86_400);
  const line = await live(p.token);
  assert.ok(line.connected);
  // The same phone gets the new app: it changes its long token for a session, without signing in again.
  const now = await ask('POST', '/auth/session', { token: p.token, body: NEW });
  assert.deepEqual([now.status, await me(now.token), (await renew(now.refreshToken)).status], [200, 200, 200]);
  assert.equal((await ask('POST', '/auth/session', { token: now.token, body: NEW })).status, 400, 'not from a phone that has one');
  assert.equal((await ask('POST', '/auth/session', { body: NEW })).status, 401);

  process.env.LEGACY_TOKENS = 'off';
  const strict = await createApp({ store: { ...app.store, close: async () => {} }, clientDir: '/nowhere' });
  delete process.env.LEGACY_TOKENS;
  await new Promise((done) => { strict.server.listen(0, '127.0.0.1', done); });
  const there = `http://127.0.0.1:${strict.server.address().port}/api/me`;
  const status = async (token) => (await fetch(there, { headers: { authorization: `Bearer ${token}` } })).status;
  assert.deepEqual([await status(p.token), await status(now.token)], [401, 200]);
  await strict.close();
});

test('the voices have a pass of their own, good for nothing else, and it ends with the session', async () => {
  const p = await person();
  const { relayToken } = await ask('GET', '/voice/ways', { token: p.token });
  const open = (token) => new Promise((done) => { const ws = new WebSocket(`${url.replace('http', 'ws')}/voice`, { headers: { authorization: `Bearer ${token}` } }); ws.on('open', () => { ws.close(); done('in'); }); ws.on('error', () => done('out')); });
  assert.deepEqual([await open(relayToken), await open(p.token), await me(relayToken), await live(relayToken)], ['in', 'in', 401, 'unauthorized']);
  await ask('POST', '/auth/logout', { body: { refreshToken: p.refreshToken } });
  assert.equal(await open(relayToken), 'out');
});

test('every no has a code and a number, and nothing secret gets into an answer or the log', async () => {
  const p = await person();
  const cases = [[await ask('GET', '/me'), 401, 'unauthenticated'], [await ask('GET', '/nowhere', { token: p.token }), 404, 'not_found'], [await ask('POST', '/auth/login', { body: { username: 'nobody_x', password: 'x' } }), 401, 'unauthenticated'], [await ask('PUT', '/me', { token: p.token, body: { username: '!' } }), 400, 'invalid']];
  for (const [r, status, code] of cases) assert.deepEqual([r.status, r.code, r.requestId], [status, code, r.id], r.error);
  const line = await live(p.token);
  const said = await new Promise((done) => { line.emit('ace:join', { code: 'NOROOM' }, done); });
  assert.equal(said.ok, false);
  assert.ok(said.error && said.code);

  const { log } = await import('../src/platform/log.js');
  const { error } = console;
  const lines = [];
  console.error = (...x) => lines.push(x.join(' '));
  process.env.LOG_FORMAT = 'json';
  try {
    log.error('trouble with ravi@example.com', new Error(`bad token ${p.token} at postgres://me:geheim@db/x`), { user: 7, password: 'secret12', refreshToken: p.refreshToken, deep: { apiKey: 'k', fine: 1 } });
  } finally { console.error = error; delete process.env.LOG_FORMAT; }
  const written = JSON.parse(lines[0]);
  assert.deepEqual([written.level, written.user, written.deep], ['error', 7, { fine: 1 }]);
  for (const secret of [p.token, p.refreshToken, 'secret12', 'geheim', 'ravi@example.com']) assert.ok(!lines[0].includes(secret), secret);
  const ready = await ask('GET', '/health/ready');
  assert.deepEqual([ready.status, ready.database.ok, ready.passwords], [200, true, 'argon2id']);
});
