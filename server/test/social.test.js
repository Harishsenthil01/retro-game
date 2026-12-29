// Friends over real connections, in every game: requests, who is online, "Play now", links into a room, blocks, privacy,
// notifications, and that nobody gets to know or do more than they may.
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { createApp } from '../src/app.js';
import { idOf, numberOf } from '../src/social/tokens.js';
import { closeSockets, connect } from './sockets.js';

delete process.env.DATABASE_URL;
const wait = (ms) => new Promise((done) => { setTimeout(done, ms); });
async function until(ok, what, ms = 5000) {
  for (const end = Date.now() + ms; ; await wait(10)) {
    const r = await ok();
    if (r) return r;
    if (Date.now() > end) assert.fail(`waited in vain ${what}`);
  }
}
let time = 0; // added to the clock of the friends module
const { privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } });
const sent = []; // what went to Firebase
let answer = 200;
const google = async (url, options) => {
  if (url.includes('oauth2')) return { ok: true, json: async () => ({ access_token: 'pass', expires_in: 3600 }) };
  sent.push({ url, ...JSON.parse(options.body).message });
  return { ok: answer === 200, status: answer };
};
let app;
let url;
before(async () => {
  app = await createApp({
    clientDir: '/nowhere',
    social: { now: () => Date.now() + time, calmMs: 120, admins: 'Boss_1', link: 'https://retro.example', push: { fetch: google, account: JSON.stringify({ client_email: 'x@y', private_key: privateKey, project_id: 'retro' }) } },
  });
  await new Promise((done) => { app.server.listen(0, '127.0.0.1', done); });
  url = `http://127.0.0.1:${app.server.address().port}`;
});
after(async () => { closeSockets(); await app.close(); });

let serial = 0;
async function person(name, { online = true } = {}) {
  const username = `${name}_${(++serial).toString(36)}`;
  const { token, user, error } = await fetch(`${url}/api/auth/register`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': `10.2.${serial >> 8}.${serial & 255}` }, body: JSON.stringify({ username, password: 'secret12', email: 'player@example.com' }) }).then((r) => r.json());
  assert.ok(token, error);
  const p = { id: user.id, username, token, news: [], invites: [], over: [], presence: [], rooms: {}, invited: null };
  /** A request to /api/social; an error is thrown as its sentence. */
  p.ask = async (method, path, body) => {
    const res = await fetch(`${url}/api/social${path}`, { method, headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
    const json = await res.json();
    if (!res.ok) throw Object.assign(new Error(json.error), { status: res.status });
    return json;
  };
  p.come = async (active = true) => {
    p.socket = connect(url, { auth: { token, app: '2.4.0' }, transports: ['websocket'], forceNew: true, reconnection: false });
    p.socket.on('social:state', (s) => { p.state = s; });
    p.socket.on('social:presence', (x) => p.presence.push(x));
    p.socket.on('social:news', (x) => p.news.push(x));
    p.socket.on('social:invite', (x) => p.invites.push(x));
    p.socket.on('social:invite:over', (x) => p.over.push(x));
    p.socket.on('social:room', (x) => { p.invited = x; });
    for (const g of ['room', 'wwe', 'bingo', 'ace', 'cricket']) p.socket.on(`${g}:state`, (s) => { p.rooms[g === 'room' ? 'raja-rani' : g] = s; });
    await new Promise((done) => { p.socket.on('connect', done); });
    await p.say({ active });
  };
  p.say = (x) => p.emit('presence', { at: null, ...x });
  p.emit = (event, payload = {}) => new Promise((done) => { p.socket.emit(event, payload, done); });
  p.go = () => p.socket.close();
  if (online) await p.come();
  return p;
}
async function friends(...names) {
  const all = await Promise.all(names.map((n) => person(n)));
  for (const [i, a] of all.entries()) for (const b of all.slice(i + 1)) { await a.ask('POST', `/ask/${b.id}`); await b.ask('POST', `/answer/${a.id}`, { yes: true }); }
  return all;
}
const GAMES = ['raja-rani', 'wwe', 'bingo', 'ace', 'cricket'];
const roomsOf = (game) => (game === 'raja-rani' ? app.rooms : app.games[game].rooms);

describe('friends', { concurrency: 1 }, () => {
  test('asking, saying yes, and both see it at once', async () => {
    const [a, b] = [await person('Asha'), await person('Bala')];
    assert.deepEqual(await a.ask('POST', `/ask/${b.id}`), { is: 'asked' });
    await until(() => b.news.some((n) => n.kind === 'ask' && n.who.id === a.id), 'for the request');
    await until(() => b.state?.asks.length === 1 && a.state?.asked.length === 1, 'for both pictures');
    assert.deepEqual(await a.ask('POST', `/ask/${b.id}`), { is: 'asked' }, 'asking twice is asking once');
    assert.equal(b.state.asks.length, 1);
    await assert.rejects(a.ask('POST', `/answer/${b.id}`, { yes: true }), /no longer there/, 'nobody says yes to their own request');
    assert.deepEqual(await b.ask('POST', `/answer/${a.id}`, { yes: true }), { is: 'friend' });
    await until(() => a.state.friends.length === 1 && b.state.friends.length === 1 && !b.state.asks.length && !a.state.asked.length, 'for the friendship');
    assert.equal(a.state.friends[0].username, b.username);
    assert.equal(a.state.friends[0].online, true);
    await until(() => a.state.notices.some((n) => n.kind === 'accepted' && n.fresh), 'for the news');
    await a.ask('POST', '/read');
    await until(() => a.state.notices.every((n) => !n.fresh), 'for it to be read');
    assert.deepEqual(await a.ask('POST', `/ask/${b.id}`), { is: 'friend' });
    assert.deepEqual(await b.ask('POST', `/answer/${a.id}`, { yes: true }), { is: 'friend' }, 'answered twice, from two phones');
    await assert.rejects(a.ask('POST', `/ask/${a.id}`), /That is you/);
    await assert.rejects(a.ask('POST', '/ask/999999'), /No such player/);
  });

  test('two who ask each other are friends; at the same moment too, and never twice', async () => {
    const [a, b] = [await person('Chitra'), await person('Deva')];
    await a.ask('POST', `/ask/${b.id}`);
    assert.deepEqual(await b.ask('POST', `/ask/${a.id}`), { is: 'friend' });
    const [c, d] = [await person('Esha'), await person('Farid')];
    const both = await Promise.all([c.ask('POST', `/ask/${d.id}`), d.ask('POST', `/ask/${c.id}`), c.ask('POST', `/ask/${d.id}`), d.ask('POST', `/ask/${c.id}`)]);
    assert.ok(both.some((r) => r.is === 'friend') || (await c.ask('POST', `/ask/${d.id}`)).is === 'friend');
    assert.equal((await c.ask('GET', '')).friends.length, 1);
    assert.equal((await d.ask('GET', '')).friends.length, 1);
  });

  test('saying no is final for a week; taking a request back; ending a friendship', async () => {
    const [a, b] = [await person('Gita'), await person('Hari')];
    await a.ask('POST', `/ask/${b.id}`);
    assert.deepEqual(await b.ask('POST', `/answer/${a.id}`, { yes: false }), { is: null });
    assert.equal((await a.ask('GET', '')).asked.length, 0);
    await assert.rejects(a.ask('POST', `/ask/${b.id}`), /doesn’t take friend requests/);
    assert.deepEqual(await b.ask('POST', `/ask/${a.id}`), { is: 'asked' }, 'whoever said no may think again');
    await b.ask('DELETE', `/friend/${a.id}`);
    assert.equal((await a.ask('GET', '')).asks.length, 0);
    time += 8 * 86_400_000;
    await a.ask('POST', `/ask/${b.id}`);
    await b.ask('POST', `/answer/${a.id}`, { yes: true });
    await b.ask('PUT', `/favourite/${a.id}`, { on: true });
    assert.equal((await b.ask('GET', '')).friends[0].favourite, true);
    assert.equal((await a.ask('GET', '')).friends[0].favourite, false, 'only the owner knows');
    await a.ask('DELETE', `/friend/${b.id}`);
    assert.equal((await b.ask('GET', '')).friends.length, 0);
    await assert.rejects(b.ask('PUT', `/favourite/${a.id}`, { on: true }), /not friends/);
    time = 0;
  });

  test('finding people by name or number; whoever has blocked me isn’t there', async () => {
    const [a, b] = [await person('Indira'), await person('Jaya_long')];
    const found = await a.ask('GET', `/find?q=${b.username.slice(0, 7).toUpperCase()}`);
    assert.deepEqual(found.people.map((p) => p.username), [b.username]);
    assert.equal(found.people[0].is, null);
    assert.deepEqual(Object.keys(found.people[0]).sort(), ['avatar', 'id', 'is', 'number', 'username'], 'nothing else about them');
    assert.equal((await a.ask('GET', `/find?q=RG%20${numberOf(b.id)}`)).people[0].id, b.id);
    assert.deepEqual((await a.ask('GET', '/find?q=%25%25%25')).people, [], 'no wildcards');
    assert.deepEqual((await a.ask('GET', '/find?q=ja')).people, []);
    await b.ask('PUT', `/block/${a.id}`, { on: true });
    assert.deepEqual((await a.ask('GET', `/find?q=${b.username}`)).people, []);
    await assert.rejects(a.ask('GET', `/player/${b.id}`), /No such player/);
    await assert.rejects(a.ask('POST', `/ask/${b.id}`), /doesn’t take friend requests/, 'and doesn’t learn why');
    for (let id = 1; id < 3000; id += 7) assert.equal(idOf(numberOf(id)), id);
  });

  test('a block ends everything between two people, and can be lifted; reports reach the people in charge', async () => {
    const [a, b] = await friends('Kala', 'Lata');
    await a.ask('POST', '/play', { to: b.id, game: 'ace' });
    await until(() => b.state?.invites.length === 1, 'for the invitation');
    await b.ask('PUT', `/block/${a.id}`, { on: true });
    await until(() => !b.state.invites.length && !b.state.friends.length && !a.state.friends.length, 'for the end of it');
    assert.deepEqual(b.state.blocked.map((x) => x.id), [a.id]);
    assert.deepEqual(a.state.blocked, []);
    await assert.rejects(a.ask('POST', '/play', { to: b.id, game: 'ace' }), /only invite your friends/);
    await assert.rejects(b.ask('POST', `/ask/${a.id}`), /Unblock them first/);
    await b.ask('PUT', `/block/${a.id}`, { on: false });
    assert.deepEqual(await a.ask('POST', `/ask/${b.id}`), { is: 'asked' });
    await assert.rejects(b.ask('POST', `/report/${a.id}`, { reason: 'nonsense' }), /Say what is wrong/);
    await b.ask('POST', `/report/${a.id}`, { reason: 'talk', text: 'x'.repeat(900) });
    await assert.rejects(b.ask('GET', '/reports'), (e) => e.status === 404);
    await app.store.renameUser(b.id, 'Boss_1');
    const boss = { ...b, ask: b.ask };
    const { reports } = await boss.ask('GET', '/reports');
    assert.equal(reports[0].about, a.username);
    assert.equal(reports[0].text.length, 500);
  });

  test('who may ask, and what they may see, is up to everybody', async () => {
    const [a, b, c] = await friends('Mala', 'Nila', 'Omar');
    const x = await person('Xena');
    await b.ask('PUT', '/privacy', { asks: 'none', invites: 'none', online: false, seen: false, nonsense: 1 });
    await assert.rejects(x.ask('POST', `/ask/${b.id}`), /doesn’t take friend requests/);
    await assert.rejects(a.ask('POST', '/play', { to: b.id, game: 'ace' }), /doesn’t take invitations/);
    const seen = async () => (await a.ask('GET', '')).friends.find((f) => f.id === b.id);
    assert.deepEqual([(await seen()).online, (await seen()).seen], [false, null]);
    b.go();
    await wait(300);
    assert.equal((await seen()).seen, null);
    assert.ok(!a.presence.some((p) => p.id === b.id && (p.online || p.seen)), 'and no message gives it away');
    await b.ask('PUT', '/privacy', { asks: 'played' });
    await assert.rejects(x.ask('POST', `/ask/${b.id}`), /doesn’t take friend requests/);
    app.social.played('ace', [x.id, b.id]);
    await until(() => x.ask('POST', `/ask/${b.id}`).then((r) => r.is === 'asked', () => false), 'for somebody they have played with');
    await assert.rejects(c.ask('PUT', '/privacy', { online: 'maybe' }), /Nothing to change/);
  });

  test('online means: the app is open and in front', async () => {
    const [a, b] = await friends('Priya', 'Qadir');
    const last = () => a.presence.filter((p) => p.id === b.id).at(-1);
    a.presence.length = 0;
    await b.say({ active: false });
    await until(() => last()?.online === false && last().seen, 'for them to be away');
    a.presence.length = 0;
    await b.say({ active: true });
    await until(() => last()?.online === true, 'for them to be back');
    a.presence.length = 0;
    await b.say({ active: false });
    await b.say({ active: true }); // a glance at another app
    b.go();
    await b.come(); // the internet was gone for a moment
    await wait(250);
    assert.deepEqual(a.presence.filter((p) => p.id === b.id), [], 'a short break is nobody’s business');
    b.go();
    await until(() => last()?.online === false, 'for them to be gone');
    const f = (await a.ask('GET', '')).friends[0];
    assert.equal(f.online, false);
    assert.ok(Date.now() - new Date(f.seen).getTime() < 5000);
  });

  test('played together, for "recently played with" and a friend request after a match', async () => {
    const [a, b, c] = [await person('Ravi'), await person('Sita'), await person('Tara')];
    const together = (game, people) => app.store.sql.onMatch({ game, id: `${game}-test`, players: people.map((p, i) => ({ userId: p.id, place: i + 1, of: people.length, outcome: i ? 'loss' : 'win', rated: false, before: 1200, after: 1200 })) });
    await together('ace', [a, b, c]);
    await wait(5); // the clock of the test database only counts whole milliseconds
    await together('wwe', [a, b]);
    await until(async () => (await a.ask('GET', '')).recent.find((r) => r.id === b.id)?.times === 2, 'for both to be written');
    const { recent } = await a.ask('GET', '');
    assert.deepEqual(recent.find((r) => r.id === b.id).times, 2);
    assert.equal(recent.find((r) => r.id === b.id).game, 'wwe');
    assert.equal(recent.find((r) => r.id === c.id).is, null);
    await a.ask('POST', `/ask/${b.id}`);
    await b.ask('POST', `/answer/${a.id}`, { yes: true });
    const f = (await b.ask('GET', '')).friends[0];
    assert.equal(f.together.times, 2);
    const page = await a.ask('GET', `/player/${b.id}`);
    assert.equal(page.is, 'friend');
    assert.deepEqual(Object.keys(page.games).sort(), [...GAMES].sort());
    assert.equal(page.email, undefined);
  });
});

describe('come and play', { concurrency: 1 }, () => {
  for (const game of GAMES) {
    test(`${game}: one tap makes a room, the friend taps yes and is in it`, async () => {
      const [a, b] = await friends('Uma', 'Vikram');
      const r = await a.ask('POST', '/play', { to: b.id, game });
      assert.deepEqual([r.game, r.invited], [game, [b.id]]);
      const inv = await until(() => b.invites.at(-1), 'for the invitation');
      assert.deepEqual([inv.game, inv.who.username], [game, a.username]);
      assert.ok(!JSON.stringify(inv).includes(r.code), 'the room’s code is told to whoever says yes');
      assert.equal(roomsOf(game).rooms.get(r.code).hostId, a.id, 'and whoever asked is the host, who sets the rules');
      await until(() => a.invited?.invited.length === 1, 'for the lobby to show who is expected');
      a.invited = null;
      a.go();
      await a.come();
      await until(() => a.invited?.invited.length === 1, 'for the lobby to show it again after a new start');
      assert.deepEqual([a.invited.game, a.invited.code, a.invited.invited[0].username, a.invited.invited[0].online], [game, r.code, b.username, true]);

      // Impatient taps: the same room, and the friend isn't rung again.
      const again = await Promise.all([1, 2, 3].map(() => a.ask('POST', '/play', { to: b.id, game })));
      assert.ok(again.every((x) => x.code === r.code));
      assert.equal([...roomsOf(game).rooms.values()].filter((x) => x.hostId === a.id).length, 1);
      assert.equal(b.invites.length, 1);
      assert.equal((await b.ask('GET', '')).invites.length, 1);

      assert.deepEqual(await b.ask('POST', `/invite/${inv.id}`, { yes: true }), { game, code: r.code });
      await until(() => a.rooms[game]?.players.length === 2, 'for the friend in the room');
      await until(() => a.invited.invited.length === 0, 'for nobody to be expected any more');
      assert.deepEqual(await b.ask('POST', `/invite/${inv.id}`, { yes: true }), { game, code: r.code }, 'said yes twice');
      assert.equal(a.rooms[game].players.length, 2);
    });

    test(`${game}: a link leads into the room, and gives nothing away`, async () => {
      const [a, b] = [await person('Wasim'), await person('Yamini')];
      const event = game === 'raja-rani' ? 'room' : game;
      const { code } = await a.emit(`${event}:create`, { config: {} });
      assert.ok(code);
      const { url: link, token } = await a.ask('POST', '/link', { game, code });
      assert.equal(link, `https://retro.example/i/${token}`);
      assert.ok(!link.includes(code) && !Buffer.from(token, 'base64url').toString('latin1').includes(code));
      await assert.rejects(b.ask('POST', '/link', { game, code }), /not in a room/, 'only people in the room can invite into it');
      const look = await b.ask('GET', `/link/${token}`);
      assert.deepEqual([look.kind, look.state, look.game, look.who.username, look.room.players], ['room', 'open', game, a.username, 1]);
      assert.ok(!JSON.stringify(look).includes(code));
      assert.deepEqual(await b.ask('POST', `/link/${token}`), { game, code });
      await until(() => a.rooms[game]?.players.length === 2, 'for the guest');
      assert.equal((await b.ask('GET', `/link/${token}`)).state, 'in');
      assert.deepEqual(await b.ask('POST', `/link/${token}`), { game, code });

      // Whoever isn't signed in sees who invites them, and no code.
      const page = await fetch(`${url}/i/${token}`);
      const html = await page.text();
      assert.equal(page.status, 200);
      assert.ok(html.includes(a.username) && html.includes('intent://i/') && !html.includes(code));

      await b.emit(`${event}:leave`);
      await a.emit(`${event}:kick`, { userId: b.id });
      await a.emit(`${event}:leave`);
      await until(() => !roomsOf(game).rooms.has(code), 'for the room to close');
      assert.equal((await b.ask('GET', `/link/${token}`)).state, 'gone');
      await assert.rejects(b.ask('POST', `/link/${token}`), /room is closed/);
      assert.match(await (await fetch(`${url}/i/${token}`)).text(), /room is closed/);
    });
  }

  test('no thanks, taking it back, too late, full, started, and removed by the host', async () => {
    const [a, b, c] = await friends('Zoya', 'Arun', 'Bina');
    let r = await a.ask('POST', '/play', { to: [b.id, c.id], game: 'ace' });
    assert.equal(r.invited.length, 2);
    const first = await until(() => b.invites.at(-1), 'for the invitation');
    await b.ask('POST', `/invite/${first.id}`, { yes: false });
    await until(() => a.news.some((n) => n.kind === 'declined' && n.who.id === b.id), 'for the answer');
    await until(() => a.invited?.invited.find((i) => i.userId === b.id)?.status === 'declined', 'for the lobby to say so');
    const second = await until(() => c.invites.at(-1), 'for the invitation');
    await a.ask('DELETE', `/invite/${second.id}`);
    await until(() => c.over.some((o) => o.id === second.id), 'for it to be gone');
    await assert.rejects(c.ask('POST', `/invite/${second.id}`, { yes: true }), /taken back/);
    await assert.rejects(b.ask('DELETE', `/invite/${second.id}`), /no longer there/);
    await assert.rejects(b.ask('POST', `/invite/${second.id}`, { yes: true }), /no longer there/, 'somebody else’s invitation');

    // After two hours it is over, but if the room is still open there is no reason to send them away.
    r = await a.ask('POST', '/play', { to: c.id, game: 'ace' });
    const third = await until(() => c.invites.find((i) => i.id !== second.id), 'for a new invitation');
    time += 3 * 3600_000;
    assert.equal((await c.ask('GET', '')).invites.length, 0);
    assert.deepEqual(await c.ask('POST', `/invite/${third.id}`, { yes: true }), { game: 'ace', code: r.code });
    time = 0;

    // Full, and started.
    await a.emit('ace:config', { config: { maxPlayers: 2 } });
    await assert.rejects(a.ask('POST', '/play', { to: b.id, game: 'ace' }), /room is full/);
    const { token } = await a.ask('POST', '/link', { game: 'ace', code: r.code });
    assert.equal((await b.ask('GET', `/link/${token}`)).state, 'full');
    await assert.rejects(b.ask('POST', `/link/${token}`), /room is full/);
    await a.emit('ace:config', { config: { maxPlayers: 4 } });
    assert.ok((await a.emit('ace:start')).ok);
    assert.equal((await b.ask('GET', `/link/${token}`)).state, 'playing');
    await assert.rejects(b.ask('POST', `/link/${token}`), /already started/);
    await assert.rejects(a.ask('POST', '/play', { to: b.id, game: 'ace' }), /still running/);
    await until(async () => (await b.ask('GET', '')).friends.find((f) => f.id === a.id).playing === 'ace', 'for friends to see it');
    await c.emit('ace:leave');
    await a.emit('ace:leave');

    // The host has removed them: neither the link nor an old invitation gets them back in.
    r = await a.ask('POST', '/play', { to: b.id, game: 'bingo' });
    const fourth = await until(() => b.invites.find((i) => i.game === 'bingo'), 'for the invitation');
    await b.ask('POST', `/invite/${fourth.id}`, { yes: true });
    await a.emit('bingo:kick', { userId: b.id });
    const t2 = (await a.ask('POST', '/link', { game: 'bingo', code: r.code })).token;
    await assert.rejects(b.ask('POST', `/link/${t2}`), /removed you/);
    await assert.rejects(a.ask('POST', '/play', { to: b.id, game: 'chess' }), /No such game/);
    await assert.rejects(a.ask('POST', '/play', { to: [], game: 'ace' }), /Choose who/);
  });

  test('links that are made up, changed, old, or from another server', async () => {
    const [a, b] = [await person('Chand'), await person('Dina')];
    const { code } = await a.emit('wwe:create', { config: {} });
    const { token } = await a.ask('POST', '/link', { game: 'wwe', code });
    for (const bad of ['x', 'A'.repeat(83), token.slice(0, -1), `${token}A`, token.replace(/^./, (c) => (c === 'A' ? 'B' : 'A')), '%00', 'x'.repeat(5000)]) {
      assert.equal((await b.ask('GET', `/link/${encodeURIComponent(bad)}`)).state, 'bad', bad.slice(0, 30));
      await assert.rejects(b.ask('POST', `/link/${encodeURIComponent(bad)}`), /doesn’t work/);
      assert.equal((await fetch(`${url}/i/${encodeURIComponent(bad)}`)).status, 404);
    }
    time += 25 * 3600_000;
    await assert.rejects(b.ask('POST', `/link/${token}`), /run out/);
    time = 0;
    const { url: app2 } = await a.ask('GET', '/link');
    assert.match(app2, /^https:\/\/retro\.example\/get\//);
    await assert.rejects(b.ask('POST', `/link/${app2.split('/').at(-1)}`), /doesn’t work/, 'recommending the app is not an invitation into a room');
    const android = await (await fetch(`${url}/.well-known/assetlinks.json`)).json();
    assert.equal(android[0].target.package_name, 'com.rajarani.game');
    assert.match(android[0].target.sha256_cert_fingerprints[0], /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/);
    assert.equal((await fetch(`${url}/.well-known/apple-app-site-association`)).status, 200);
  });

  test('a friend who is offline gets a notification in their language, and finds the invitation when they come', async () => {
    const [a, b] = await friends('Esther', 'Feroz');
    b.go();
    await until(async () => !(await a.ask('GET', '')).friends[0].online, 'for them to be gone');
    await app.store.savePreferences(b.id, { language: 'ta' });
    await b.ask('PUT', '/device', { token: 'phone-of-feroz-0123456789', platform: 'android' });
    await assert.rejects(b.ask('PUT', '/device', { token: 'short', platform: 'android' }), /Not a phone/);
    sent.length = 0;
    const r = await a.ask('POST', '/play', { to: b.id, game: 'cricket' });
    const m = await until(() => sent.at(-1), 'for the notification');
    assert.equal(m.token, 'phone-of-feroz-0123456789');
    assert.ok(m.notification.title.includes(a.username) && m.notification.title.includes('கிரிக்கெட்'));
    assert.match(m.data.link, /^\/invite\/\d+$/);
    assert.ok(!JSON.stringify(m).includes(r.code));
    await a.ask('POST', '/play', { to: b.id, game: 'cricket' });
    await wait(60);
    assert.equal(sent.length, 1, 'tapping again doesn’t ring again');
    await b.come();
    await until(() => b.state?.invites.length === 1, 'for the invitation that waited');
    assert.deepEqual(await b.ask('POST', `/invite/${m.data.link.split('/').at(-1)}`, { yes: true }), { game: 'cricket', code: r.code });

    // The app was removed from that phone: it isn't written to any more.
    b.go();
    await until(async () => !(await a.ask('GET', '')).friends[0].online, 'for them to be gone');
    answer = 404;
    await a.ask('POST', '/play', { to: b.id, game: 'bingo' });
    await until(async () => (await app.social.db.devices(b.id)).length === 0, 'for the phone to be forgotten');
    answer = 200;
  });

  test('somebody who came through a friend’s recommendation', async () => {
    const a = await person('Gopal');
    const { token } = await a.ask('GET', '/link');
    assert.match(await (await fetch(`${url}/get/${token}`)).text(), new RegExp(a.username));
    const b = await person('Heena');
    assert.deepEqual(await b.ask('POST', '/came', { token }), { ok: true });
    assert.deepEqual(await b.ask('POST', '/came', { token }), { ok: false }, 'once');
    assert.deepEqual(await a.ask('POST', '/came', { token }), { ok: false }, 'not oneself');
    const mine = await a.ask('GET', '');
    assert.equal(mine.me.invited, 1);
    assert.ok(mine.notices.some((n) => n.kind === 'joined' && n.who.id === b.id));
    assert.ok((await b.ask('GET', '')).notices.some((n) => n.kind === 'invitedBy' && n.who.id === a.id));
    const old = await person('Imran');
    time += 8 * 86_400_000;
    assert.deepEqual(await old.ask('POST', '/came', { token }), { ok: false }, 'an old account hasn’t come through anybody');
    time = 0;
  });
});

describe('pictures, and saying goodbye', { concurrency: 1 }, () => {
  test('the picture somebody has chosen is seen in every room and by every friend, and stays', async () => {
    const [a, b] = await friends('Jothi', 'Kiran');
    await assert.rejects(a.ask('PUT', '/avatar', { avatar: 'http://bad' }), /doesn’t exist/);
    await a.ask('PUT', '/avatar', { avatar: 'teen-f2' });
    await until(() => b.state?.friends[0]?.avatar === 'teen-f2', 'for the friend to see it');
    for (const game of GAMES) {
      const r = await a.ask('POST', '/play', { to: b.id, game });
      const inv = await until(() => b.invites.find((i) => i.game === game), 'for the invitation');
      assert.equal(inv.who.avatar, 'teen-f2');
      await b.ask('POST', `/invite/${inv.id}`, { yes: true });
      await until(() => b.rooms[game]?.players.length === 2, 'for the room');
      assert.equal(b.rooms[game].players.find((p) => p.userId === a.id).avatar, 'teen-f2', game);
      assert.equal(b.rooms[game].players.find((p) => p.userId === b.id).avatar, undefined);
      void r;
    }
    await a.ask('PUT', '/avatar', { avatar: 'elder-m5' });
    await until(() => b.rooms.wwe.players.find((p) => p.userId === a.id).avatar === 'elder-m5', 'for the change, in a room that is open');
    const me = await fetch(`${url}/api/me`, { headers: { authorization: `Bearer ${a.token}` } }).then((x) => x.json());
    assert.equal(me.user.avatar, 'elder-m5', 'also after signing in again');
    await a.ask('PUT', '/avatar', { avatar: null });
    assert.equal((await b.ask('GET', '')).friends[0].avatar, null);
  });

  test('a deleted account leaves nothing behind', async () => {
    const [a, b] = await friends('Lina', 'Mohan');
    await a.ask('POST', '/play', { to: b.id, game: 'ace' });
    app.social.played('ace', [a.id, b.id]);
    await wait(50);
    const res = await fetch(`${url}/api/me/delete`, { method: 'POST', headers: { authorization: `Bearer ${a.token}`, 'content-type': 'application/json' }, body: JSON.stringify({ password: 'secret12' }) });
    assert.equal(res.status, 200);
    const left = await b.ask('GET', '');
    assert.deepEqual([left.friends, left.invites, left.recent, left.asks, left.notices.filter((n) => n.who?.id === a.id)], [[], [], [], [], []]);
    for (const table of ['friendships WHERE low = $1 OR high = $1', 'invites WHERE from_id = $1 OR to_id = $1', 'played_with WHERE low = $1 OR high = $1', 'notices WHERE from_id = $1 OR user_id = $1', 'blocks WHERE user_id = $1 OR other_id = $1', 'devices WHERE user_id = $1']) {
      assert.equal((await app.store.sql.many(`SELECT 1 FROM ${table}`, [a.id])).length, 0, table);
    }
  });

  test('nobody can flood others with requests or searches', async () => {
    const a = await person('Nitin');
    const answers = await Promise.all(Array.from({ length: 60 }, () => a.ask('GET', '/find?q=nit').then(() => 200, (e) => e.status)));
    assert.ok(answers.includes(429) && answers.includes(200));
  });
});
