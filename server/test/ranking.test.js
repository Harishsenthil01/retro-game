// Ratings, results, XP and achievements: every game by itself, worked out by the server at the end of a match, and by nobody else.
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { createGameStore } from '../src/platform/gameStore.js';
import { AGAIN, START, expected, outcome, rate } from '../src/platform/rating.js';
import { ACHIEVEMENTS, levelOf, xpOf } from '../src/ranking/awards.js';
import { closeSockets, connect } from './sockets.js';

delete process.env.DATABASE_URL;
const GAMES = ['raja-rani', 'wwe', 'bingo', 'ace', 'cricket'];
const wait = (ms) => new Promise((done) => { setTimeout(done, ms); });
async function until(ok, what, ms = 8000) { for (const end = Date.now() + ms; ; await wait(10)) { const r = await ok(); if (r) return r; if (Date.now() > end) assert.fail(`waited in vain ${what}`); } }

test('the calculation: better against stronger brings more, and nobody is compared across games', () => {
  const two = (a, b, ranks = [1, 2], rated = 20) => { const n = rate([{ userId: 1, rank: ranks[0], rating: a, rated }, { userId: 2, rank: ranks[1], rating: b, rated }]); return [n.get(1) - a, n.get(2) - b]; };
  assert.deepEqual(two(1200, 1200), [12, -12]);
  assert.deepEqual(two(1200, 1200, [1, 2], 0), [20, -20], 'the first ten matches move it faster');
  const [little] = two(1600, 1200), [much] = two(1200, 1600);
  assert.ok(little <= 3 && much >= 21, `${little} for beating somebody weaker, ${much} for somebody stronger`);
  assert.deepEqual(two(1200, 1200, [1, 1]), [0, 0]);
  assert.ok(two(1600, 1200, [1, 1])[0] < 0, 'a draw with somebody weaker costs something');
  assert.ok(Math.abs(expected(1200, 1600) + expected(1600, 1200) - 1) < 1e-9);

  // Any number of players: a better place never brings less, and all together nothing comes from nowhere.
  for (let n = 2; n <= 10; n++) {
    const people = Array.from({ length: n }, (_, i) => ({ userId: i, rank: i + 1, rating: 1000 + ((i * 137) % 500), rated: 30 }));
    const next = rate(people);
    const change = people.map((p) => next.get(p.userId) - p.rating);
    assert.ok(Math.abs(change.reduce((a, b) => a + b, 0)) <= n, `${n} players: ${change}`);
    const equal = rate(people.map((p) => ({ ...p, rating: undefined })));
    for (let i = 1; i < n; i++) assert.ok(equal.get(i - 1) >= equal.get(i));
    assert.ok(equal.get(0) > START && equal.get(n - 1) < START);
  }
  assert.equal(rate([{ userId: 1, rank: 2, rating: 100, rated: 50 }, { userId: 2, rank: 1, rating: 100, rated: 50 }]).get(1), 100, 'never below 100');
  assert.equal(rate([{ userId: 1, rank: 1, rated: 0 }, { userId: 2, rank: 2, rated: 0 }], () => false).size, 0);

  assert.deepEqual([1, 1, 3].map((r, _, all) => outcome(r, all)), ['win', 'win', 'loss'], 'a shared first place is won');
  assert.deepEqual([1, 1].map((r, _, all) => outcome(r, all)), ['draw', 'draw'], 'unless everybody shares it');
  assert.equal(outcome(null, [null, null]), 'draw', 'and so is a match nobody won');
});

test('XP and levels', () => {
  assert.equal(xpOf([{ played: 3, wins: 1, draws: 1 }, { played: 1, wins: 1, draws: 0 }]), 4 * 20 + 2 * 30 + 10);
  assert.deepEqual([0, 99, 100, 299, 300, 600, 4500].map((xp) => levelOf(xp).level), [1, 1, 2, 2, 3, 4, 10]);
  for (let xp = 0; xp < 20_000; xp += 37) { const l = levelOf(xp); assert.ok(l.from <= xp && xp < l.next); }
  assert.equal(new Set(ACHIEVEMENTS.map((a) => a.id)).size, ACHIEVEMENTS.length);
});

describe('on a server', { concurrency: 1 }, () => {
  let app, url, sql, serial = 0;
  before(async () => {
    app = await createApp({ databaseUrl: process.env.TEST_DATABASE_URL, clientDir: '/nowhere', timing: { ace: { dealMs: 5, outMs: 5, cutMs: 5, resultMs: 30, backMs: 400 } }, social: { admins: 'Chief_1', calmMs: 50 } });
    await new Promise((done) => { app.server.listen(0, '127.0.0.1', done); });
    url = `http://127.0.0.1:${app.server.address().port}`;
    ({ sql } = app.store);
  });
  after(async () => { closeSockets(); await app.close(); });

  async function person(name) {
    const username = name ?? `r${(++serial).toString(36)}${Math.random().toString(36).slice(2, 8)}`;
    const { token, user } = await (await fetch(`${url}/api/auth/register`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': `10.7.${serial}.1` }, body: JSON.stringify({ username, password: 'secret12', email: `${username}@example.com` }) })).json();
    const p = { id: user.id, username, token, told: [] };
    p.ask = async (method, path, body) => { const res = await fetch(`${url}/api${path}`, { method, headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: body && JSON.stringify(body) }); return { status: res.status, ...(await res.json()) }; };
    p.join = async () => {
      p.socket = connect(url, { auth: { token }, transports: ['websocket'], forceNew: true });
      p.socket.on('rank:result', (r) => p.told.push(r));
      p.socket.on('ace:state', (s) => { p.view = s; });
      await new Promise((done) => { p.socket.on('connect', done); });
      return p;
    };
    p.emit = (event, payload = {}) => new Promise((done) => { p.socket.timeout(1500).emit(event, payload, (e, r) => done(e ? { ok: false, error: 'no answer' } : r)); });
    p.of = async (game) => (await p.ask('GET', '/rank/')).games[game];
    return p;
  }
  const befriend = async (a, b) => { await a.ask('POST', `/social/ask/${b.id}`); await b.ask('POST', `/social/answer/${a.id}`, { yes: true }); };
  let matches = 0;
  /** A match of `game` has ended in this order. `ties`: the first ones share the first place. */
  const ended = (game, people, { ties = 1, ...match } = {}) => createGameStore(sql, game).add(people.map((p, i) => ({ userId: p.id, rank: i < ties ? 1 : i + 1, score: 10 - i, stats: {} })), { id: `test-${++matches}`, ...match });

  test('every game has a rating of its own, and none of them moves another', async () => {
    const [a, b, c] = [await person(), await person(), await person()];
    await ended('ace', [a, b, c]);
    await ended('ace', [a, c, b]);
    await ended('bingo', [c, b, a]);
    const mine = (await a.ask('GET', '/rank/')).games;
    assert.deepEqual(Object.keys(mine).sort(), [...GAMES].sort());
    assert.ok(mine.ace.rating > START && mine.bingo.rating < START);
    assert.deepEqual([mine.ace.played, mine.ace.wins, mine.ace.losses, mine.ace.draws, mine.ace.winRate, mine.ace.streak], [2, 2, 0, 0, 100, 2]);
    assert.deepEqual([mine.bingo.played, mine.bingo.wins, mine.bingo.losses], [1, 0, 1]);
    for (const id of ['raja-rani', 'wwe', 'cricket']) assert.deepEqual([mine[id].rating, mine[id].played, mine[id].rated], [null, 0, 0], `${id}: no rating without a match`);

    // A hundred more in one game: the others stay exactly as they are.
    const others = JSON.stringify([mine.bingo, mine.wwe]);
    for (let i = 0; i < 12; i++) await ended('ace', [b, a, c]);
    const now = (await a.ask('GET', '/rank/')).games;
    assert.equal(JSON.stringify([now.bingo, now.wwe]), others);
    assert.equal((await a.ask('GET', '/stats')).games.ace.rating, now.ace.rating, 'the profile says the same');
    assert.equal((await b.ask('GET', `/social/player/${a.id}`)).games.ace.rating, now.ace.rating, 'and so does what others see');
  });

  test('a match counts once, however often it is told', async () => {
    const people = [await person(), await person(), await person()];
    const store = createGameStore(sql, 'wwe');
    const tell = () => store.add(people.map((p, i) => ({ userId: p.id, rank: i + 1, score: 5, stats: { won: 2 } })), { id: 'the-same' });
    const all = [];
    for (let i = 0; i < 3; i++) all.push(await tell());
    all.push(...await Promise.all([tell(), tell()]));
    assert.deepEqual(all.map((r) => r.length), [3, 0, 0, 0, 0]);
    const now = await people[0].of('wwe');
    assert.deepEqual([now.played, now.wins, now.rated, now.rating], [1, 1, 1, all[0][0].after]);
    assert.equal((await store.totals(people[0].id)).stats.won, 2);
  });

  test('what doesn’t change a rating: stopped by the host, nobody won, and the same people again and again', async () => {
    const [a, b] = [await person(), await person()];
    const [stopped] = await ended('bingo', [a, b], { early: true });
    assert.deepEqual([stopped.rated, stopped.outcome, stopped.before, stopped.after], [false, 'win', START, START]);
    const nobody = await createGameStore(sql, 'bingo').add([a, b].map((p) => ({ userId: p.id, rank: null, score: 0, stats: {} })), { id: 'nobody' });
    assert.ok(nobody.every((r) => !r.rated && r.outcome === 'draw'));
    assert.deepEqual([(await a.of('bingo')).played, (await a.of('bingo')).rating, (await a.of('bingo')).draws], [2, null, 1], 'they still count as played');

    // Somebody with a second account that always loses.
    const friend = await person();
    for (let i = 0; i < AGAIN; i++) assert.ok((await ended('ace', [a, friend]))[0].rated);
    const top = (await a.of('ace')).rating;
    for (let i = 0; i < 5; i++) assert.equal((await ended('ace', [a, friend]))[0].rated, false);
    assert.equal((await a.of('ace')).rating, top, 'after ten a day it brings nothing any more');
    const [both] = await ended('ace', [a, friend, b]);
    assert.ok(both.rated && both.after > top, 'but somebody new at the table does');
    assert.ok((await ended('bingo', [a, friend]))[0].rated, 'and every game counts by itself');
    await sql.query(`UPDATE match_results SET ended_at = ended_at - interval '25 hours' WHERE user_id = ANY($1::int[])`, [[a.id, friend.id]]);
    assert.ok((await ended('ace', [a, friend]))[0].rated, 'the next day it does again');
  });

  test('a real match: everybody is told, the numbers are right, and one that was left at the start is none', async () => {
    const people = [];
    for (let i = 0; i < 3; i++) people.push(await (await person()).join());
    const [a, b, c] = people;
    const { code } = await a.emit('ace:create', { config: { rounds: 1 } });
    for (const p of [b, c]) assert.ok((await p.emit('ace:join', { code })).ok);
    assert.ok((await a.emit('ace:start')).ok);
    while (a.view?.match?.phase !== 'done') {
      const p = people.find((x) => x.view?.match?.phase === 'play' && x.view.match.turnId === x.id);
      if (p) {
        const m = p.view.match, same = m.hand.filter((x) => m.table.length && x.at(-1) === m.table[0].card.at(-1));
        await p.emit('ace:play', { card: (same.length ? same : m.hand)[0], turn: m.turn });
      }
      await wait(4);
    }
    const { standings } = a.view.match.result;
    await until(() => people.every((p) => p.told.length === 1), 'for everybody to be told');
    for (const p of people) {
      const [r] = p.told, row = standings.find((s) => s.userId === p.id);
      assert.deepEqual([r.game, r.of, r.place, r.rated, r.before], ['ace', 3, row.rank, true, START]);
      assert.equal(r.after, (await p.of('ace')).rating);
      assert.equal(r.xp.gained, r.outcome === 'win' ? 50 : r.outcome === 'draw' ? 30 : 20);
      assert.ok(r.achievements.includes('first_match'));
      assert.equal(r.achievements.includes('first_win'), r.outcome === 'win');
      const { results } = await p.ask('GET', '/rank/ace/results');
      assert.deepEqual([results.length, results[0].id, results[0].others.length], [1, r.id, 2]);
      assert.deepEqual((await p.ask('GET', '/rank/ace/last')).result.after, r.after, 'a phone that missed it can ask');
    }
    // Two play on, and one of them goes: the other one has won, and it counts.
    await c.emit('ace:leave');
    assert.ok((await a.emit('ace:again')).ok);
    assert.ok((await a.emit('ace:start')).ok);
    await until(() => a.view.match?.phase === 'play', 'for the second match');
    await b.emit('ace:leave');
    await wait(100);
    assert.equal(a.told.length, 1, 'not one round was over: that was no match');
    assert.equal((await b.of('ace')).played, 1);
  });

  test('the server is killed between the end of a match and writing it down', async () => {
    const [a, b] = [await person(), await person()];
    const { rooms } = app.games.ace;
    const room = { code: 'OWED22', hostId: a.id, status: 'finished', config: {}, match: null, names: {}, players: [], startedAt: 5, updatedAt: Date.now(),
      owed: { players: [{ userId: a.id, rank: 1, score: 0, stats: {} }, { userId: b.id, rank: 2, score: 1, stats: {} }], match: { id: 'OWED22-5', code: 'OWED22', startedAt: 5, endedAt: Date.now(), early: false } } };
    await rooms.saved.saveRoom(room);
    for (let i = 0; i < 2; i++) { // it starts twice, as if it had been killed once more
      const [again] = (await rooms.saved.loadRooms()).filter((r) => r.code === 'OWED22');
      rooms.rooms.set(again.code, again);
      await rooms.settle(again);
      assert.equal(again.owed, undefined);
      rooms.rooms.delete(again.code);
    }
    assert.deepEqual([(await a.of('ace')).played, (await a.of('ace')).wins], [1, 1]);
    await rooms.saved.deleteRoom('OWED22');
  });

  test('a phone can’t give itself anything', async () => {
    const p = await (await person()).join();
    const other = await person();
    const was = JSON.stringify((await p.ask('GET', '/rank/')));
    const wish = { rating: 3000, rated: 50, xp: 99999, level: 50, wins: 100, played: 100, achievements: ['wins_50'], winner: p.id, winnerId: p.id, result: { winnerIds: [p.id] }, outcome: 'win', score: 9999, place: 1, stats: { won: 99 } };
    for (const [method, path] of [['PUT', '/me'], ['PUT', '/me/preferences'], ['PUT', '/me/display-name'], ['PUT', '/social/privacy'], ['POST', '/rank/ace'], ['PUT', '/rank/ace'], ['POST', '/rank/'], ['POST', '/rank/ace/results'], ['PUT', '/stats'], ['POST', '/stats'], ['PUT', '/social/avatar']]) {
      const { status } = await p.ask(method, path, wish);
      assert.ok(status !== 201 && status < 500, `${method} ${path}: ${status}`);
    }
    const events = ['rank:result', 'ace:finish', 'ace:result', 'game:finish', 'ace:end', 'game:end', 'bingo:end', 'wwe:end', 'cricket:end', 'match:over'];
    const said = await Promise.all(events.map((event) => p.emit(event, wish)));
    said.forEach((r, i) => assert.equal(r.ok, false, events[i]));
    // In a match of their own: the end can't be declared, only played, or stopped, and that changes no rating.
    const { code } = await p.emit('ace:create', { config: { rounds: 1, ...wish } });
    await other.join();
    await other.emit('ace:join', { code });
    await p.emit('ace:start', wish);
    await until(() => p.view?.match?.phase === 'play', 'for the match');
    for (const move of [{ card: 'AS', winner: p.id, turn: 99 }, { ...wish, turn: p.view.match.turn }, { card: ['AS'], turn: p.view.match.turn }]) assert.equal((await p.emit('ace:play', move)).ok, false);
    await p.emit('ace:end');
    await wait(80);
    assert.equal(JSON.stringify(await p.ask('GET', '/rank/')), was);
    assert.equal((await fetch(`${url}/api/rank/ace`)).status, 401, 'and nobody asks without signing in');
    assert.equal((await p.ask('GET', '/rank/chess')).status, 404);
  });

  test('the lists: friends, everybody, whoever hides, is blocked, suspended or gone', async () => {
    await sql.query('DELETE FROM player_totals WHERE game = $1', ['cricket']);
    const people = [];
    for (let i = 0; i < 6; i++) people.push(await person());
    const [a, b, c, d, e, stranger] = people;
    await ended('cricket', [a, b, c, d, e, stranger]);
    for (const f of [b, c]) await befriend(a, f);
    const all = await a.ask('GET', '/rank/cricket?of=all');
    assert.deepEqual(all.list.map((x) => x.id), people.map((p) => p.id));
    assert.deepEqual(all.list.map((x) => x.place), [1, 2, 3, 4, 5, 6]);
    assert.deepEqual([all.me.id, all.me.place, all.list[0].me], [a.id, 1, true]);
    assert.ok(!JSON.stringify(all).includes('@'), 'no email in it');
    const mine = await c.ask('GET', '/rank/cricket?of=friends');
    assert.deepEqual(mine.list.map((x) => [x.id, x.place]), [[a.id, 1], [c.id, 2]], 'only my friends and I, with places of our own');

    await b.ask('PUT', '/social/privacy', { ranked: false });
    const without = await a.ask('GET', '/rank/cricket?of=all');
    assert.ok(!without.list.some((x) => x.id === b.id) && without.list.find((x) => x.id === c.id).place === 2);
    assert.ok((await a.ask('GET', '/rank/cricket?of=friends')).list.some((x) => x.id === b.id), 'friends still see them');
    const self = await b.ask('GET', '/rank/cricket?of=all');
    assert.deepEqual([self.me.id, self.me.place, self.me.rating > START], [b.id, null, true], 'they see their own number, without a place');

    await d.ask('PUT', `/social/block/${a.id}`, { on: true });
    assert.ok(!(await a.ask('GET', '/rank/cricket?of=all')).list.some((x) => x.id === d.id));
    await e.ask('POST', '/me/delete', { password: 'secret12' });
    assert.ok(!(await a.ask('GET', '/rank/cricket?of=all')).list.some((x) => x.id === e.id));
    assert.equal((await sql.many('SELECT 1 FROM match_results WHERE user_id = $1 UNION ALL SELECT 1 FROM achievements WHERE user_id = $1 UNION ALL SELECT 1 FROM player_totals WHERE user_id = $1', [e.id])).length, 0, 'nothing of them is left');
    const { results } = await a.ask('GET', '/rank/cricket/results');
    assert.equal(results[0].others.length, 4);
    // Far down a long list one still finds oneself.
    const low = await person();
    await ended('cricket', [a, low]);
    assert.equal((await low.ask('GET', '/rank/cricket?of=all')).me.id, low.id);
  });

  test('achievements: once each, for old players as well, and the wins in a row', async () => {
    const [a, b, c, d, e] = [await person(), await person(), await person(), await person(), await person()];
    for (const game of ['ace', 'ace', 'wwe']) await ended(game, [a, b]);
    const has = async (p) => (await p.ask('GET', '/rank/')).achievements.filter((x) => x.at).map((x) => x.id);
    assert.deepEqual(await has(a), ['first_match', 'first_win']);
    await ended('ace', [a, b]);
    assert.ok((await has(a)).includes('streak_3'));
    await ended('ace', [b, a]);
    assert.deepEqual([(await a.of('ace')).streak, (await a.of('ace')).bestStreak], [0, 3]);
    await ended('bingo', [a, b, c, d, e]);
    await until(async () => (await has(a)).includes('big_table'), 'for the big table');
    assert.ok(!(await has(b)).includes('big_table'));
    for (const game of GAMES) await ended(game, [a, b]);
    assert.ok((await has(a)).includes('all_games') && (await has(a)).includes('all_wins'));
    assert.ok((await has(b)).includes('all_games') && !(await has(b)).includes('all_wins'));

    // Somebody who has played for a long time, before there were ratings.
    const old = await person();
    await sql.query(`INSERT INTO player_totals (user_id, game, played, wins, best, stats) VALUES ($1, 'raja-rani', 30, 12, 900, '{"finished":30}')`, [old.id]);
    const now = await old.ask('GET', '/rank/');
    assert.deepEqual([now.xp, now.level, now.games['raja-rani'].rating, now.games['raja-rani'].losses], [30 * 20 + 12 * 30, 4, null, 18]);
    assert.deepEqual(now.achievements.filter((x) => x.at).map((x) => x.id), ['first_match', 'matches_25', 'first_win', 'wins_10']);
    const next = now.achievements.find((x) => x.id === 'matches_100');
    assert.deepEqual([next.have, next.need, next.at], [30, 100, null]);
    assert.equal((await ended('raja-rani', [old, a, b]))[0].before, START, 'their first rated match starts like everybody’s');
  });

  test('a display name in any script; nothing that hides or turns text', async () => {
    const p = await person();
    for (const name of ['Ravi Kumar', 'ரவி குமார்', 'रवि कुमार', "O'Neil-Smith Jr.", '  Two   spaces ']) {
      const { status, user } = await p.ask('PUT', '/me/display-name', { displayName: name });
      assert.equal(status, 200, name);
      assert.equal(user.displayName, name.trim().replace(/\s+/g, ' ').normalize('NFC'));
      assert.equal(user.username, p.username, 'the username stays');
    }
    for (const bad of ['x'.repeat(25), 'a\u202Eb', 'a\u200Bb', '<b>hi</b>', '😀', '...', 'a\u0000b', '@admin']) assert.equal((await p.ask('PUT', '/me/display-name', { displayName: bad })).status, 400, JSON.stringify(bad));
    const other = await person();
    assert.equal((await other.ask('GET', `/social/player/${p.id}`)).displayName, 'Two spaces');
    assert.equal((await p.ask('PUT', '/me/display-name', { displayName: '' })).user.displayName, null);
  });

  test('a suspended account is signed out everywhere and can’t come back in, until it may', async () => {
    const chief = await person('Chief_1');
    const p = await (await person()).join();
    assert.equal((await p.ask('GET', '/me')).user.status, 'active');
    assert.equal((await p.ask('PUT', `/social/suspend/${chief.id}`, { on: true })).status, 404, 'nobody else hears that this exists');
    assert.equal((await chief.ask('PUT', `/social/suspend/${chief.id}`, { on: true })).status, 400);
    assert.deepEqual(await chief.ask('PUT', `/social/suspend/${p.id}`, { on: true, why: 'Insults' }), { status: 'suspended', id: p.id });
    await until(() => !p.socket.connected, 'for the phone to be signed out');
    assert.equal((await p.ask('GET', '/me')).status, 401);
    const signIn = () => fetch(`${url}/api/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: p.username, password: 'secret12' }) });
    const no = await signIn();
    const { requestId, ...why } = await no.json();
    assert.deepEqual([no.status, why, requestId], [403, { error: 'This account is suspended.', code: 'forbidden', why: 'Insults' }, no.headers.get('x-request-id')]);
    await chief.ask('PUT', `/social/suspend/${p.id}`, { on: false });
    assert.equal((await signIn()).status, 200);
  });

  test('results go after 90 days, numbers and ratings stay', async () => {
    const [a, b] = [await person(), await person()];
    await ended('ace', [a, b], { endedAt: Date.now() - 91 * 86_400_000 });
    await ended('ace', [a, b]);
    await app.ranking.sweep();
    assert.equal((await a.ask('GET', '/rank/ace/results')).results.length, 1);
    assert.equal((await a.of('ace')).played, 2);
  });
});
