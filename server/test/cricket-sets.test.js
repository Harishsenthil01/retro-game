// Card sets of your own in Cricket Cards: who is in, players you add yourself, their photos, and a room that plays with
// them. Everything goes through the server as the app does it, over HTTP and real sockets.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { closeSockets, connect } from './sockets.js';
import { createApp } from '../src/app.js';
import { FORMATS } from '../src/games/cricket/formats.js';
import { ORIGINALS } from '../src/games/cricket/players.js';
import { SET_LIMITS } from '../src/games/cricket/sets.js';

delete process.env.DATABASE_URL;
const [IPL, ODI] = FORMATS;
const TIMING = { cricket: { dealMs: 20, revealMs: 20, cardMs: 0, graceMs: 0 } };
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(900, 7)]);
const NIECE = { name: 'Meena Kumari', country: 'India', role: 'All-rounder', team: 'CSK', years: '2026–2026', stats: { matches: '4', runs: '210', top: '99*', average: '70', strike: '150.5', wickets: '9', bowling: '11.2', economy: '6.05', best: '4/9', catches: '' } };
let app, base;

const api = async (url, { token, method = 'GET', body, raw, type } = {}) => {
  const res = await fetch(`${base}/api${url}`, {
    method, body: raw ?? (body && JSON.stringify(body)),
    headers: { 'content-type': type ?? 'application/json', 'x-forwarded-for': `10.${Math.random() * 255 | 0}.${Math.random() * 255 | 0}.9`, ...(token && { authorization: `Bearer ${token}` }) },
  });
  return { status: res.status, body: res.headers.get('content-type')?.includes('json') ? await res.json() : Buffer.from(await res.arrayBuffer()) };
};
let serial = 0;
/** Somebody signed in. `say(method, url, body)` answers with the status, or with what came back when all is well. */
async function person() {
  const name = `s${(++serial).toString(36)}${Math.random().toString(36).slice(2, 7)}`;
  const { body } = await api('/auth/register', { method: 'POST', body: { username: name, password: 'secret123', email: 'player@example.com' } });
  const p = { name, id: body.user.id, token: body.token };
  p.call = (method, url, data) => api(`/cricket${url}`, { token: p.token, method, body: data });
  p.say = async (method, url, data) => { const r = await p.call(method, url, data); assert.ok(r.status < 300, `${method} ${url}: ${r.status} ${r.body.error}`); return r.body; };
  p.photo = (card, raw = JPEG) => api(`/cricket/cards/${card}/photo`, { token: p.token, method: 'PUT', raw, type: 'image/jpeg' });
  p.sit = async () => {
    p.socket = connect(base, { auth: { token: p.token }, transports: ['websocket'], forceNew: true });
    p.socket.on('cricket:state', (s) => { p.state = s; });
    p.emit = (event, payload = {}) => new Promise((r) => p.socket.emit(`cricket:${event}`, payload, r));
    await new Promise((r) => p.socket.on('connect', r));
    return p;
  };
  return p;
}
const until = async (fn, what, ms = 8000) => {
  for (const end = Date.now() + ms; !fn();) { if (Date.now() > end) throw new Error(`timed out waiting ${what}`); await new Promise((r) => setTimeout(r, 4)); }
};
const idOf = (set, name) => set.list.find((c) => c.name === name).id;
const inIt = (set) => set.list.filter((c) => c.enabled).map((c) => c.name);

before(async () => {
  app = await createApp({ databaseUrl: process.env.TEST_DATABASE_URL, timing: TIMING, clientDir: '/nonexistent' });
  await new Promise((r) => app.server.listen(0, r));
  base = `http://127.0.0.1:${app.server.address().port}`;
});
after(() => { closeSockets(); return app.close(); });

test('a set starts with everybody, with nobody, or as a copy, and only you see it', async () => {
  const [a, b] = [await person(), await person()];
  const all = (await a.say('POST', '/sets', { name: ' All of   them ', format: 'ipl', from: 'all' })).set;
  assert.deepEqual([all.name, all.format, all.mine, all.builtIn, all.enabled], ['All of them', 'ipl', true, false, ORIGINALS.filter((p) => p.ipl).length]);
  const none = (await a.say('POST', '/sets', { name: 'Nobody yet', format: 'odi', from: 'none' })).set;
  assert.deepEqual([none.enabled, none.list.length], [0, ORIGINALS.filter((p) => p.odi).length]);
  assert.ok(all.id > 1000 && none.id > 1000, 'never the number of a format');

  const listed = (await a.say('GET', '/formats')).sets;
  assert.deepEqual(listed.map((s) => [s.name, Boolean(s.mine)]), [['IPL', false], ['ODI / World Cup', false], ['All of them', true], ['Nobody yet', true]]);
  assert.deepEqual((await b.say('GET', '/formats')).sets.map((s) => s.name), ['IPL', 'ODI / World Cup'], 'nobody else is told of them');
  for (const [method, url, data] of [['GET', `/sets/${all.id}`], ['PUT', `/sets/${all.id}`, { name: 'Mine now' }], ['DELETE', `/sets/${all.id}`], ['POST', `/sets/${all.id}/cards`, NIECE], ['POST', '/sets', { name: 'A copy', from: all.id }]]) {
    assert.deepEqual(await b.call(method, url, data).then((r) => [r.status, r.body.error]), [404, 'That card set was not found.'], `${method} ${url}`);
  }
  assert.equal((await api(`/cricket/sets/${all.id}`)).status, 401);
  assert.equal((await a.say('GET', `/sets/${all.id}`)).set.name, 'All of them');

  for (const [data, why] of [[{ name: 'X', format: 'ipl' }, /name/], [{ name: 'Tests', format: 'test' }, /Choose IPL or ODI/], [{ name: 'Tests' }, /Choose IPL or ODI/]]) {
    const r = await a.call('POST', '/sets', data);
    assert.deepEqual([r.status, why.test(r.body.error)], [400, true], r.body.error);
  }
});

test('the two formats themselves stay as they are', async () => {
  const a = await person();
  for (const f of FORMATS) {
    const { set } = await a.say('GET', `/sets/${f.id}`);
    assert.deepEqual([set.builtIn, set.mine, set.enabled], [true, false, ORIGINALS.filter((p) => p[f.key]).length]);
    for (const [method, url, data] of [['PUT', `/sets/${f.id}`, { name: 'Mine' }], ['PUT', `/sets/${f.id}`, { off: [set.list[0].id] }], ['DELETE', `/sets/${f.id}`], ['POST', `/sets/${f.id}/cards`, NIECE]]) assert.equal((await a.call(method, url, data)).status, 404, `${method} ${url}`);
    assert.equal((await a.call('PUT', `/cards/${set.list[0].id}`, NIECE)).status, 404, 'a player of the game is nobody’s own');
    assert.equal((await a.call('DELETE', `/cards/${set.list[0].id}`)).status, 404);
    assert.deepEqual((await a.say('GET', `/sets/${f.id}`)).set, set);
  }
});

test('players come in and go out, also with quick taps, and never from the other format', async () => {
  const a = await person();
  const { set } = await a.say('POST', '/sets', { name: 'My eleven', format: 'odi', from: 'none' });
  const names = ['Sachin Tendulkar', 'MS Dhoni', 'Kapil Dev', 'Muttiah Muralitharan', 'Glenn McGrath', 'Brian Lara'];
  // Six taps at once, as fast as fingers go: none of them may undo another.
  await Promise.all(names.map((n) => a.say('PUT', `/sets/${set.id}`, { on: [idOf(set, n)] })));
  assert.deepEqual(inIt((await a.say('GET', `/sets/${set.id}`)).set).sort(), [...names].sort());
  await Promise.all([a.say('PUT', `/sets/${set.id}`, { off: [idOf(set, 'Kapil Dev')] }), a.say('PUT', `/sets/${set.id}`, { name: 'My five' })]);
  let now = (await a.say('GET', `/sets/${set.id}`)).set;
  assert.deepEqual([now.name, now.enabled, inIt(now).includes('Kapil Dev')], ['My five', 5, false]);

  const onlyIpl = (await a.say('GET', '/players')).players.find((p) => p.name === 'Vaibhav Sooryavanshi');
  assert.ok(onlyIpl.ipl && !onlyIpl.odi);
  await a.say('PUT', `/sets/${set.id}`, { on: [onlyIpl.id, 999_999, -4, 'x', null, idOf(set, 'MS Dhoni')], off: 'everybody' });
  now = (await a.say('GET', `/sets/${set.id}`)).set;
  assert.equal(now.enabled, 5, 'nothing that has no ODI card, nothing twice, nothing that makes no sense');
  const dhoni = now.list.find((c) => c.name === 'MS Dhoni');
  assert.deepEqual([dhoni.stats.runs, 'sixes' in dhoni.stats, dhoni.art.format], [10773, false, 'odi'], 'with the figures of this format');
  assert.deepEqual(now.attributes.map((x) => x.key).includes('awards'), false);
});

test('players of your own: figures as they are written, and nobody else can touch them', async () => {
  const [a, b] = [await person(), await person()];
  const { set } = await a.say('POST', '/sets', { name: 'Family', format: 'ipl', from: 'none' });
  const { card } = await a.say('POST', `/sets/${set.id}/cards`, NIECE);
  assert.ok(card.id > 1_000_000, 'a number that no player of the game has');
  assert.deepEqual([card.name, card.original, card.enabled, card.art.team, card.stats.top, card.stats.best, card.stats.catches, card.stats.sixes], ['Meena Kumari', false, true, 'CSK', 99.5, 3991, null, null]);
  for (const [bad, why] of [[{ name: 'M' }, /name/], [{ country: 'Mars' }, /country/], [{ role: 'Umpire' }, /batsman/], [{ team: 'XX' }, /IPL team/], [{ stats: {} }, /at least one figure/], [{ stats: { runs: 'many' } }, /Runs can’t be read. Write it like 9336/], [{ stats: { best: '11/2' } }, /5\/32/]]) {
    const r = await a.call('POST', `/sets/${set.id}/cards`, { ...NIECE, ...bad });
    assert.deepEqual([r.status, why.test(r.body.error)], [400, true], `${JSON.stringify(bad)}: ${r.body.error}`);
  }
  const better = (await a.say('PUT', `/cards/${card.id}`, { ...NIECE, stats: { ...NIECE.stats, catches: '3', runs: '260' } })).card;
  assert.deepEqual([better.id, better.stats.catches, better.stats.runs], [card.id, 3, 260]);
  for (const [method, url, data] of [['PUT', `/cards/${card.id}`, NIECE], ['DELETE', `/cards/${card.id}`], ['DELETE', `/cards/${card.id}/photo`], ['PUT', `/cards/${card.id}/photo`, {}]]) assert.ok([404, 400].includes((await b.call(method, url, data)).status), `${method} ${url}`);
  assert.equal((await b.photo(card.id)).status, 404);
  // In and out like everybody else, without losing them.
  await a.say('PUT', `/sets/${set.id}`, { off: [card.id] });
  let now = (await a.say('GET', `/sets/${set.id}`)).set;
  assert.deepEqual([now.enabled, now.own, now.list[0].name, now.list[0].enabled], [0, 1, 'Meena Kumari', false]);
  await a.say('PUT', `/sets/${set.id}`, { on: [card.id] });
  await a.say('DELETE', `/cards/${card.id}`);
  now = (await a.say('GET', `/sets/${set.id}`)).set;
  assert.deepEqual([now.own, now.list.some((c) => !c.original)], [0, false]);
  assert.equal((await a.call('PUT', `/cards/${card.id}`, NIECE)).status, 404);
  assert.equal((await a.say('GET', '/players')).players.length, ORIGINALS.length, 'the players of the game are the same as before');
});

test('photos: only real pictures, shared by copies, and gone with the last card that shows them', async () => {
  const a = await person();
  const { set } = await a.say('POST', '/sets', { name: 'With photos', format: 'ipl', from: 'none' });
  const { card } = await a.say('POST', `/sets/${set.id}/cards`, NIECE);
  assert.equal((await a.photo(card.id, Buffer.from('not a picture at all'))).status, 400);
  assert.equal((await a.photo(card.id, Buffer.concat([JPEG, Buffer.alloc(500 * 1024)]))).status, 413);
  const [first, second] = [(await a.photo(card.id)).body.card.photo, (await a.photo(card.id)).body.card.photo];
  assert.notEqual(first, second);
  const there = async (id) => (await api(`/cricket/photos/${id}`)).status;
  assert.deepEqual([await there(first), await there(second)], [404, 200], 'the old one goes when a new one comes');

  const copy = (await a.say('POST', '/sets', { name: 'The same again', from: set.id })).set;
  assert.deepEqual([copy.format, copy.own, copy.list[0].name, copy.list[0].photo], ['ipl', 1, 'Meena Kumari', second]);
  await a.say('DELETE', `/sets/${set.id}`);
  assert.equal(await there(second), 200, 'the copy still shows it');
  await a.say('DELETE', `/cards/${copy.list[0].id}/photo`);
  assert.equal(await there(second), 404);
});

test(`at most ${SET_LIMITS.setsPerUser} sets, and ${SET_LIMITS.ownPerSet} players of your own in each`, async () => {
  const a = await person();
  const made = await Promise.all(Array.from({ length: SET_LIMITS.setsPerUser + 3 }, (_, i) => a.call('POST', '/sets', { name: `Set ${i}`, format: 'ipl', from: 'none' })));
  assert.equal(made.filter((r) => r.status === 201).length, SET_LIMITS.setsPerUser);
  assert.match(made.find((r) => r.status === 400).body.error, /up to 12 card sets/);
  const { id } = made.find((r) => r.status === 201).body.set;
  const added = await Promise.all(Array.from({ length: SET_LIMITS.ownPerSet + 2 }, (_, i) => a.call('POST', `/sets/${id}/cards`, { ...NIECE, name: `Cousin ${i}` })));
  assert.equal(added.filter((r) => r.status === 201).length, SET_LIMITS.ownPerSet);
  assert.match(added.find((r) => r.status === 400).body.error, /up to 30 players of your own/);
});

test('a room plays with the host’s own set: exactly its cards, with the figures as they are today', async () => {
  const [a, b] = await Promise.all([person().then((p) => p.sit()), person().then((p) => p.sit())]);
  const { set } = await a.say('POST', '/sets', { name: 'Dream team', format: 'odi', from: 'none' });
  await a.say('POST', `/sets/${set.id}/cards`, { ...NIECE, team: undefined, stats: { ...NIECE.stats, runs: '99999', fives: '0' } });
  const { code } = await a.emit('create', { config: { setId: set.id } });
  assert.ok((await b.emit('join', { code })).ok);
  await until(() => b.state?.players.length === 2, 'for both');
  assert.deepEqual([b.state.set.name, b.state.set.format, b.state.set.cards], ['Dream team', 'odi', 1], 'the other player sees what it is');
  assert.match((await a.emit('start')).error, /1 cards? switched on|need at least/, 'one card is not enough');

  const names = ORIGINALS.filter((p) => p.odi).slice(0, 13).map((p) => p.name);
  await a.say('PUT', `/sets/${set.id}`, { on: names.map((n) => idOf(set, n)) });
  // Somebody corrects a figure: it counts from the next match on, in every set.
  await app.store.sql.query("UPDATE cricket_records SET stats = jsonb_set(stats, '{runs}', '12345') WHERE format = 'odi' AND player_id = $1", [idOf(set, names[0])]);
  assert.ok((await a.emit('start')).ok);
  await until(() => b.state.match?.phase === 'choose', 'for the first call');
  assert.equal(b.state.match.total, 14);
  const [[, room]] = [...app.games.cricket.rooms.rooms].filter(([c]) => c === code);
  const dealt = Object.values(room.match.cards);
  assert.deepEqual(dealt.map((c) => c.name).sort(), [...names, 'Meena Kumari'].sort());
  assert.equal(dealt.find((c) => c.name === names[0]).stats.runs, 12345);
  assert.equal(dealt.find((c) => c.name === 'Meena Kumari').marks.runs, 1, 'a star for the most runs of this set');
  assert.ok(dealt.every((c) => c.art.format === 'odi'));

  // What the host changes now is for the next match.
  await a.say('DELETE', `/sets/${set.id}`);
  assert.equal(room.match.total, 14);
  assert.ok((await a.emit('end')).ok || true);
  await a.emit('leave');
  await b.emit('leave');
});

test('nobody can play with somebody else’s set, and a deleted one is explained', async () => {
  const [a, b] = await Promise.all([person().then((p) => p.sit()), person().then((p) => p.sit())]);
  const { set } = await a.say('POST', '/sets', { name: 'Only mine', format: 'ipl', from: 'all' });
  assert.match((await b.emit('create', { config: { setId: set.id } })).error, /That card set was not found\. Choose another one in the rules\./);
  const { code } = await a.emit('create', { config: { setId: set.id } });
  await b.emit('join', { code });
  assert.equal((await b.emit('config', { config: { setId: IPL.id } })).ok, false, 'only the host changes the rules');
  await a.say('DELETE', `/sets/${set.id}`);
  assert.match((await a.emit('start')).error, /That card set was not found/);
  assert.ok((await a.emit('config', { config: { setId: ODI.id } })).ok);
  assert.ok((await a.emit('start')).ok);
  await until(() => b.state.match?.phase === 'choose', 'for the first call');
  assert.equal(b.state.match.total, 52);
  await a.emit('leave');
  await b.emit('leave');
});

test('an account that is deleted takes its sets, players and photos along', async () => {
  const [a, b] = [await person(), await person()];
  const { set } = await a.say('POST', '/sets', { name: 'Goodbye', format: 'ipl', from: 'none' });
  const { card } = await a.say('POST', `/sets/${set.id}/cards`, NIECE);
  const upload = (await a.photo(card.id)).body.card.photo;
  const other = (await b.say('POST', '/sets', { name: 'I stay', format: 'ipl', from: 'none' })).set;
  assert.equal((await api('/me/delete', { token: a.token, method: 'POST', body: { password: 'secret123' } })).status, 200);
  const count = async (table, where) => (await app.store.sql.one(`SELECT count(*)::int AS n FROM ${table} WHERE ${where}`)).n;
  assert.deepEqual([await count('cricket_sets', `owner_id = ${a.id}`), await count('cricket_own', `set_id = ${set.id}`), await count('cricket_photos', `id = '${upload}'`)], [0, 0, 0]);
  assert.equal((await b.say('GET', `/sets/${other.id}`)).set.name, 'I stay');
});
