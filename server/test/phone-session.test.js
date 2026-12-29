// The app's own code for staying signed in (mobile/src/lib/api.js) against the real server: a long token of an older app becomes a
// session, many requests at once use the refresh token once, and a phone that is signed out from another one notices it.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { app as file, missing, phoneCode } from './phone.js';

const opts = { skip: missing };
delete process.env.DATABASE_URL;
let server, phone, base, calls = [];
const kept = new Map(); // the phone's keystore
const realFetch = globalThis.fetch;

before(async () => {
  if (missing) return;
  process.env.ACCESS_MINUTES = '0.55'; // renewed 30 seconds before the end, so every three seconds
  const { createApp } = await import('../src/app.js');
  server = await createApp({ clientDir: '/nowhere' });
  await new Promise((done) => { server.server.listen(0, '127.0.0.1', done); });
  base = `http://127.0.0.1:${server.server.address().port}`;
  globalThis.fetch = (url, how) => { calls.push(String(url).replace(base, '')); return realFetch(url, how); };
  await phoneCode({ parts: {
    'react-native': "export const Platform = { OS: 'android', select: (o) => o.android ?? o.native ?? o.default };",
    'expo-constants': "export default { deviceName: 'Test phone', expoConfig: { version: '2.5.0', extra: {} } };",
    './storage': `export const secure = globalThis.phoneSecure;`,
    './discover': 'export const isLanAddress = () => true;',
    '../platform/language': 'export const tr = (k) => k; export const said = (t) => t;',
  } });
  globalThis.phoneSecure = { get: async (k) => kept.get(k) ?? null, set: async (k, v) => { kept.set(k, v); }, del: async (k) => { kept.delete(k); } };
  phone = await import(file('lib/api.js'));
  await phone.setServer(base);
});
after(async () => { globalThis.fetch = realFetch; await server?.close(); });

const post = async (path, body, token) => {
  const res = await realFetch(`${base}/api${path}`, { method: 'POST', headers: { 'content-type': 'application/json', ...(token && { authorization: `Bearer ${token}` }) }, body: JSON.stringify(body) });
  return { status: res.status, ...(await res.json()) };
};

test('an account that was signed in with an older app stays signed in, and gets a session', opts, async () => {
  const old = await post('/auth/register', { username: 'Older_App', password: 'secret-1234', email: 'older@example.com' });
  assert.ok(old.token && !old.refreshToken, 'an app that knows nothing of sessions gets the long token, as before');
  await phone.setSession({ token: old.token });
  assert.equal(kept.get('rr_token'), old.token);
  assert.equal(phone.hasShortTokens(), false);
  await phone.changeLongToken();
  assert.equal(phone.hasShortTokens(), true);
  assert.equal(kept.has('rr_token'), false, 'the long token is gone from the phone');
  assert.equal(kept.size, 2, 'the address and the refresh token are all that is kept');
  assert.notEqual(phone.getToken(), old.token);
  assert.equal((await phone.api('/me')).user.username, 'Older_App');
});

test('however many ask at the same moment, the refresh token is used once', opts, async () => {
  await new Promise((done) => { setTimeout(done, 3300); }); // now the access token is about to run out
  const was = kept.get('retro.refresh');
  calls = [];
  const all = await Promise.all(Array.from({ length: 12 }, () => phone.api('/me')));
  assert.ok(all.every((r) => r.user.username === 'Older_App'));
  assert.equal(calls.filter((c) => c === '/api/auth/refresh').length, 1);
  assert.notEqual(kept.get('retro.refresh'), was, 'and there is a new one for the next time');
});

test('the refresh token never goes along with a normal request, and the access token is never kept on the phone', opts, async () => {
  const seen = [];
  const before = globalThis.fetch;
  globalThis.fetch = (url, how) => { seen.push({ url: String(url), text: JSON.stringify(how) }); return before(url, how); };
  await phone.api('/me');
  globalThis.fetch = before;
  const secret = kept.get('retro.refresh');
  for (const s of seen) if (!s.url.endsWith('/auth/refresh')) assert.equal(s.text.includes(secret), false, s.url);
  assert.equal([...kept.values()].includes(phone.getToken()), false);
});

test('signed out from another phone: the next request says so, once and clearly', opts, async () => {
  const other = await post('/auth/login', { username: 'Older_App', password: 'secret-1234', session: 1, device: 'Other phone', app: '2.5.0' });
  const { sessions } = await (await realFetch(`${base}/api/me/sessions`, { headers: { authorization: `Bearer ${other.token}` } })).json();
  assert.deepEqual(sessions.map((s) => s.device).sort(), ['Other phone', 'Test phone']);
  assert.equal((await post('/me/sessions/end', { others: true }, other.token)).status, 200);
  await assert.rejects(phone.api('/me'), (e) => e.status === 401);
  assert.equal((await realFetch(`${base}/api/me`, { headers: { authorization: `Bearer ${other.token}` } })).status, 200, 'the other phone goes on');
});
