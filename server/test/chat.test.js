// Writing to each other: only friends privately, only whoever sits there at a table, never past a block; each message once, in order.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { createChat } from '../src/chat/index.js';
import { createApp } from '../src/app.js';
import { mild, tidy } from '../src/platform/words.js';
import { closeSockets, connect } from './sockets.js';

delete process.env.DATABASE_URL;
let app, url, serial = 0;
const pushed = [];
const google = async (to, options) => { if (String(to).includes('messages:send')) pushed.push(JSON.parse(options.body).message); return { ok: true, status: 200, json: async () => ({ access_token: 'x', expires_in: 3600 }) }; };
before(async () => {
  const { generateKeyPairSync } = await import('node:crypto');
  const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } });
  app = await createApp({ databaseUrl: process.env.TEST_DATABASE_URL, clientDir: '/nowhere', social: { admins: 'Boss_c', calmMs: 60, push: { fetch: google, account: JSON.stringify({ client_email: 'a@b.c', private_key: privateKey, project_id: 'p' }) } } });
  await new Promise((done) => { app.server.listen(0, '127.0.0.1', done); });
  url = `http://127.0.0.1:${app.server.address().port}`;
});
after(async () => { closeSockets(); await app.close(); });
const wait = (ms) => new Promise((done) => { setTimeout(done, ms); });
async function until(ok, what) { for (const end = Date.now() + 5000; ; await wait(10)) { const r = await ok(); if (r) return r; if (Date.now() > end) assert.fail(`waited in vain ${what}`); } }
let number = 0;
const no = () => `m-${Date.now()}-${++number}`;
async function person(name) {
  const username = name ?? `c${(++serial).toString(36)}${Math.random().toString(36).slice(2, 7)}`;
  const { token, user } = await (await fetch(`${url}/api/auth/register`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': `10.5.${++serial}.1` }, body: JSON.stringify({ username, password: 'secret12', email: 'c@example.com' }) })).json();
  const p = { id: user.id, username, token, got: [], room: [], read: [] };
  p.ask = async (method, path, body) => { const res = await fetch(`${url}/api${path}`, { method, headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: body && JSON.stringify(body) }); return { status: res.status, ...(await res.json()) }; };
  p.join = async () => {
    const socket = connect(url, { auth: { token }, transports: ['websocket'], forceNew: true });
    socket.on('chat:message', (m) => p.got.push(m)); socket.on('chat:room', (m) => p.room.push(m)); socket.on('chat:read', (m) => p.read.push(m));
    await new Promise((done) => { socket.on('connect', done); });
    p.socket = socket;
    return p;
  };
  p.emit = (event, payload) => new Promise((done) => { p.socket.emit(event, payload, done); });
  p.write = (to, text, id = no()) => p.emit('chat:send', { to: to.id, text, id });
  return p;
}
const friends = async (a, b) => { await a.ask('POST', `/social/ask/${b.id}`); await b.ask('POST', `/social/answer/${a.id}`, { yes: true }); };

test('two friends write to each other: at once, in order, each message once, on every phone', async () => {
  const [a, b] = [await (await person()).join(), await (await person()).join()];
  await friends(a, b);
  const id = no();
  const first = await a.write(b, 'Hi! ஒரு ஆட்டம் ஆடலாமா? 🎲', id);
  assert.ok(first.ok, first.error);
  for (let i = 0; i < 3; i++) assert.equal((await a.write(b, 'Hi! ஒரு ஆட்டம் ஆடலாமா? 🎲', id)).message.id, first.message.id, 'the line broke, so the phone sent it again');
  for (let i = 1; i <= 5; i++) await a.write(b, `number ${i}`);
  await b.write(a, 'yes');
  await until(() => b.got.length === 7, 'for all of them');
  assert.deepEqual(b.got.map((m) => m.text), ['Hi! ஒரு ஆட்டம் ஆடலாமா? 🎲', 'number 1', 'number 2', 'number 3', 'number 4', 'number 5', 'yes']);
  assert.deepEqual([b.got[0].with, b.got[0].name, b.got[0].from], [a.id, a.username, a.id]);
  assert.ok(b.got.every((m, i) => !i || m.id > b.got[i - 1].id));

  const { conversations } = await b.ask('GET', '/chat/');
  assert.deepEqual([conversations.length, conversations[0].with, conversations[0].unread, conversations[0].last.text, conversations[0].last.mine], [1, a.id, 0, 'yes', true], 'whoever answers has read it');
  await a.write(b, 'one more');
  assert.equal((await b.ask('GET', '/chat/')).conversations[0].unread, 1);
  const { messages } = await b.ask('GET', `/chat/${a.id}`);
  assert.equal(messages[0].text, 'one more', 'the newest first');
  await b.emit('chat:read', { with: a.id, upTo: messages[0].id });
  assert.equal((await b.ask('GET', '/chat/')).conversations[0].unread, 0);
  assert.deepEqual(b.read, [{ with: a.id, upTo: messages[0].id }], 'the other phones of the same person hear it');
  assert.equal(a.read.length, 0, 'and the friend doesn’t');
});

test('a long conversation comes in pages', async () => {
  const [a, b] = [await person(), await person()];
  await friends(a, b);
  const { sql } = app.store;
  await a.join();
  await a.write(b, 'first');
  const { id } = await sql.one('SELECT id FROM conversations WHERE low = $1 AND high = $2', [a.id, b.id]);
  for (let i = 2; i <= 75; i++) await sql.query('INSERT INTO messages (conversation_id, from_id, client_id, text) VALUES ($1, $2, $3, $4)', [id, i % 2 ? a.id : b.id, `bulk-${i}`, `m${i}`]);
  const all = [];
  let before = '';
  for (let pages = 1; ; pages++) {
    const { messages, more } = await a.ask('GET', `/chat/${b.id}${before}`);
    all.push(...messages);
    if (!more) { assert.equal(pages, 3); break; }
    assert.equal(messages.length, 30);
    before = `?before=${messages.at(-1).id}`;
  }
  assert.equal(all.length, 75);
  assert.equal(new Set(all.map((m) => m.id)).size, 75);
  assert.equal(all.at(-1).text, 'first');
});

test('who may not write: strangers, whoever is blocked, was a friend, or isn’t wanted; and nobody reads what isn’t theirs', async () => {
  const [a, b, c] = [await (await person()).join(), await (await person()).join(), await (await person()).join()];
  assert.deepEqual([(await a.write(b, 'hello')).ok, (await a.write(b, 'hello')).code], [false, 'forbidden']);
  await friends(a, b);
  await a.write(b, 'a secret');
  for (const { messages } of [await c.ask('GET', `/chat/${a.id}`), await c.ask('GET', `/chat/${b.id}`)]) assert.deepEqual(messages, []);
  assert.deepEqual((await c.ask('GET', '/chat/')).conversations, []);
  await until(() => b.got.length === 1, 'for the message');
  assert.equal((await c.ask('POST', '/chat/report', { message: b.got[0].id })).status, 404, 'not even by its number');

  await b.ask('PUT', '/social/privacy', { writes: 'none' });
  assert.match((await a.write(b, 'are you there?')).error, /don’t take messages/);
  assert.equal((await a.ask('GET', `/chat/${b.id}`)).canWrite, false);
  await b.ask('PUT', '/social/privacy', { writes: 'friends' });
  assert.ok((await a.write(b, 'now?')).ok);
  await b.ask('PUT', `/social/block/${a.id}`, { on: true });
  assert.equal((await a.write(b, 'and now?')).ok, false);
  assert.equal((await b.write(a, 'I may not either')).ok, false);
  await b.ask('PUT', `/social/block/${a.id}`, { on: false });
  assert.equal((await a.write(b, 'still no friends')).ok, false, 'a block ends the friendship');
  assert.equal(b.got.length, 2);
  assert.equal((await a.write(a, 'me')).ok, false);
  for (const bad of [{ to: b.id }, { to: 'x', text: 'x', id: no() }, { to: b.id, text: 'x', id: 'x' }, { to: b.id, text: { a: 1 }, id: no() }, null, []]) assert.equal((await a.emit('chat:send', bad)).ok, false);
});

test('at the table: only whoever sits there, not from people one has blocked, and gone with the room', async () => {
  const [host, guest, third, outside] = [await (await person()).join(), await (await person()).join(), await (await person()).join(), await (await person()).join()];
  for (const game of ['ace', 'wwe', 'bingo', 'cricket', 'raja-rani']) {
    const event = (what) => (game === 'raja-rani' ? `room:${what}` : `${game}:${what}`);
    const { code } = await host.emit(event('create'), {});
    for (const p of [guest, third]) assert.ok((await p.emit(event('join'), { code })).ok, game);
    const was = [host, guest, third, outside].map((p) => p.room.length);
    const id = no();
    assert.ok((await host.emit('chat:say', { game, code, text: 'Welcome!', id })).ok);
    assert.ok((await host.emit('chat:say', { game, code, text: 'Welcome!', id })).ok, 'sent again');
    assert.ok((await guest.emit('chat:say', { game, code, quick: 'luck', id: no() })).ok);
    await until(() => third.room.length === was[2] + 2, `for both in ${game}`);
    assert.deepEqual(third.room.slice(-2).map((m) => [m.game, m.code, m.message.no, m.message.text ?? m.message.quick, m.message.name]), [[game, code, 1, 'Welcome!', host.username], [game, code, 2, 'luck', guest.username]]);
    assert.equal(outside.room.length, was[3]);
    for (const what of ['chat:say', 'chat:said']) assert.equal((await outside.emit(what, { game, code, text: 'x', id: no() })).ok, false);
    assert.equal((await outside.ask('POST', '/chat/report', { game, code, no: 1 })).status, 403);
    if (game === 'ace') assert.equal((await guest.ask('POST', '/chat/report', { game, code, no: 1 })).status, 200);
    assert.equal((await host.emit('chat:say', { game, code, quick: 'nonsense', id: no() })).ok, false);
    assert.equal((await host.emit('chat:said', { game, code })).messages.length, 2, 'whoever opens the page later sees it');
    const room = (app.games[game]?.rooms ?? app.rooms).rooms.get(code);
    assert.equal(room.chat.length, 2);
    const view = await new Promise((done) => { host.socket.once(game === 'raja-rani' ? 'room:state' : `${game}:state`, done); host.emit(event(game === 'raja-rani' ? 'config' : 'config'), { config: room.config }); });
    assert.equal(view.chat, undefined, 'it doesn’t travel with every move');
    await guest.emit(event('leave'), {});
    assert.equal((await guest.emit('chat:said', { game, code })).ok, false, 'whoever has left hears nothing more');
    await host.emit(event('leave'), {}); await third.emit(event('leave'), {});
  }
  const { code } = await host.emit('ace:create', {});
  await guest.emit('ace:join', { code }); await third.emit('ace:join', { code });
  await third.ask('PUT', `/social/block/${host.id}`, { on: true });
  const before = third.room.length;
  await host.emit('chat:say', { game: 'ace', code, text: 'not for everybody', id: no() });
  await guest.emit('chat:say', { game: 'ace', code, text: 'from me', id: no() });
  await until(() => third.room.length > before, 'for the other message');
  assert.deepEqual(third.room.slice(before).map((m) => m.message.text), ['from me']);
  assert.deepEqual((await third.emit('chat:said', { game: 'ace', code })).messages.map((m) => m.text), ['from me']);
  for (let i = 0; i < 9; i++) await guest.emit('chat:say', { game: 'ace', code, text: `${i}`, id: no() });
  assert.equal((await guest.emit('chat:say', { game: 'ace', code, text: 'too much', id: no() })).code, 'too_many_requests');
});

test('what is written: no hidden signs, no insults, not too long', () => {
  assert.equal(tidy('  hello\u202E \u0007there\n\n\n\n!  ', 500), 'hello there\n\n!'.replace('hello there', 'hello   there'));
  assert.equal(tidy('x'.repeat(900), 500).length, 500);
  for (const empty of ['', '   ', '\u200b\u2060', undefined, null, 5, {}, []]) assert.equal(tidy(empty, 500), '');
  for (const bad of ['Fuck you', 'you b1tch!', 'SHIIIT', 'fuckers', 'madarchod', 'a$$hole'.replace('a$$', 'ass')]) assert.ok(mild(bad).includes('•'), bad);
  for (const fine of ['Scunthorpe', 'class', 'assistant', 'Dickens', 'cocktail', 'I got 4 of 5!', 'சீட்டு', 'सुन लो', 'bass guitar', 'Hello!!!']) assert.equal(mild(fine), fine);
  assert.equal(mild('oh shit, sorry!'), 'oh ••••, sorry!');
});

test('a notification for whoever isn’t there, and a report with the very words', async () => {
  const [a, b, boss] = [await (await person()).join(), await person(), await person('Boss_c')];
  await friends(a, b);
  await b.ask('PUT', '/social/device', { token: `phone-${'x'.repeat(30)}`, platform: 'android' });
  await b.ask('PUT', '/me/preferences', { language: 'ta' });
  pushed.length = 0;
  const { message } = await a.write(b, 'are you coming?');
  const [told] = await until(() => pushed.length && pushed, 'for the notification');
  assert.match(told.notification.title, /எழுதியுள்ளார்/);
  assert.equal(told.data.link, `/chat/${a.id}`);
  assert.ok(!JSON.stringify(told).includes('coming'), 'the words themselves don’t stand on a locked screen');
  await b.join();
  b.socket.emit('presence', { at: null, active: true });
  await wait(120);
  await a.write(b, 'ah, there you are');
  await wait(80);
  assert.equal(pushed.length, 1, 'none while the app is open');

  assert.equal((await b.ask('POST', '/chat/report', { message: message.id })).status, 200);
  assert.equal((await a.ask('POST', '/chat/report', { message: message.id })).status, 404, 'not one’s own');
  const { reports } = await boss.ask('GET', '/social/reports');
  assert.deepEqual([reports[0].about, reports[0].by, reports[0].text], [a.username, b.username, '(private message) are you coming?']);
});

test('messages are gone after 24 hours, to the eye at once and from the database soon after; a deleted account takes its messages along', async () => {
  const [a, b] = [await (await person()).join(), await person()];
  await friends(a, b);
  await a.write(b, 'old');
  await a.write(b, 'new');
  const { sql } = app.store;
  await sql.query(`UPDATE messages SET at = now() - interval '24 hours 1 second' WHERE from_id = $1 AND text = 'old'`, [a.id]);
  await sql.query(`UPDATE messages SET at = now() - interval '23 hours 59 minutes' WHERE from_id = $1 AND text = 'new'`, [a.id]);
  const seen = await b.ask('GET', `/chat/${a.id}`);
  assert.deepEqual(seen.messages.map((m) => m.text), ['new'], 'before anything was deleted');
  const [talk] = (await b.ask('GET', '/chat/')).conversations;
  assert.deepEqual([talk.last.text, talk.unread], ['new', 1]);
  // Now a clock that can be turned: the database is asked when a message is due, and not before.
  let clock = Date.now();
  const asked = [];
  const watched = { ...sql, query: (q, v) => { asked.push(q); return sql.query(q, v); } };
  const chat = await createChat({ sql: watched, emit: () => {}, tables: [], people: {}, now: () => clock });
  const there = async () => (await sql.many('SELECT text FROM messages WHERE from_id = $1 ORDER BY id', [a.id])).map((m) => m.text);
  await chat.sweep();
  assert.deepEqual(await there(), ['new'], 'what was already too old goes at once');
  asked.length = 0;
  await chat.sweep();
  assert.deepEqual(asked, [], 'nothing is due: the database can sleep');
  await sql.query(`UPDATE messages SET at = now() - interval '25 hours' WHERE from_id = $1`, [a.id]);
  clock += 61 * 60_000;
  await chat.sweep();
  assert.deepEqual(await there(), []);
  assert.deepEqual((await b.ask('GET', '/chat/')).conversations, []);
  await a.write(b, 'today');
  assert.equal((await a.ask('POST', '/me/delete', { password: 'secret12' })).status, 200);
  assert.equal((await sql.many('SELECT 1 AS x FROM messages WHERE from_id = $1 UNION ALL SELECT 1 FROM conversations WHERE low = $1 OR high = $1', [a.id])).length, 0);
  assert.deepEqual((await b.ask('GET', '/chat/')).conversations, []);
});
