// Cricket Cards: the two formats and their figures, the player manager, and whole matches at the table it shares with
// WWE Cards, over real sockets. The rules themselves are tested in wwe.test.js.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { closeSockets, connect } from './sockets.js';
import { createApp } from '../src/app.js';
import { FORMATS, TEAMS, played, readStat, writeStat } from '../src/games/cricket/formats.js';
import { ORIGINALS, cardOf, deckOf } from '../src/games/cricket/players.js';
import { begin, callStat, callable, createMatch, marksOf, viewMatch } from '../src/games/wwe/engine.js';
import { LIMITS, defaultConfig } from '../src/games/wwe/config.js';

delete process.env.DATABASE_URL;
const TIMING = { cricket: { dealMs: 30, revealMs: 30, cardMs: 0, graceMs: 0 } };
const [IPL, ODI] = FORMATS;
const byName = (name) => ORIGINALS.find((p) => p.name === name);
const attr = (format, key) => format.attributes.find((a) => a.key === key);
let app, base, admin;

const api = async (url, { token, method = 'GET', body, raw, type } = {}) => {
  const res = await fetch(`${base}/api${url}`, {
    method, body: raw ?? (body && JSON.stringify(body)),
    headers: { 'content-type': type ?? 'application/json', 'x-forwarded-for': `10.${Math.random() * 255 | 0}.${Math.random() * 255 | 0}.7`, ...(token && { authorization: `Bearer ${token}` }) },
  });
  return { status: res.status, headers: res.headers, body: res.headers.get('content-type')?.includes('json') ? await res.json() : Buffer.from(await res.arrayBuffer()) };
};
let serial = 0;
async function account(name = `c${(++serial).toString(36)}${Math.random().toString(36).slice(2, 7)}`) {
  const { body } = await api('/auth/register', { method: 'POST', body: { username: name, password: 'secret123', email: 'player@example.com' } });
  return { username: name, id: body.user.id, token: body.token };
}
async function online() {
  const p = await account();
  p.socket = connect(base, { auth: { token: p.token }, transports: ['websocket'], forceNew: true });
  p.socket.on('cricket:state', (s) => { p.state = s; p.seen?.push(s); });
  p.emit = (event, payload = {}) => new Promise((r) => p.socket.emit(event, payload, r));
  await new Promise((r) => p.socket.on('connect', r));
  return p;
}
const until = async (fn, what, ms = 8000) => {
  for (const end = Date.now() + ms; !fn();) { if (Date.now() > end) throw new Error(`timed out waiting ${what}`); await new Promise((r) => setTimeout(r, 4)); }
};
async function room(n, config) {
  const players = await Promise.all(Array.from({ length: n }, online));
  const made = await players[0].emit('cricket:create', { config });
  assert.ok(made.ok, made.error);
  for (const p of players.slice(1)) assert.ok((await p.emit('cricket:join', { code: made.code })).ok);
  await until(() => players.every((p) => p.state?.players.length === n), 'for everybody');
  return players;
}
const close = (players) => players.forEach((p) => p.socket.close());

before(async () => {
  process.env.ADMIN_USERS = 'cricket_admin';
  // The admin's account has to be there when the server starts, so it starts twice on the same data.
  app = await createApp({ databaseUrl: process.env.TEST_DATABASE_URL, timing: TIMING, clientDir: '/nonexistent' });
  await new Promise((r) => app.server.listen(0, r));
  base = `http://127.0.0.1:${app.server.address().port}`;
  admin = await account('cricket_admin');
  // A new admin counts from the next start; here the same set-up is made again on the same database.
  const { createPlayerStore } = await import('../src/games/cricket/store.js');
  Object.assign(app.games.cricket.players, await createPlayerStore(app.store, { admins: ['cricket_admin'] }));
});
after(() => { delete process.env.ADMIN_USERS; closeSockets(); return app.close(); });

/* ---------- players and figures */

test('every player is there once, at most 150, with figures that can be true', () => {
  assert.ok(ORIGINALS.length > 100 && ORIGINALS.length <= 150, `${ORIGINALS.length} players`);
  assert.equal(new Set(ORIGINALS.map((p) => p.name.toLowerCase())).size, ORIGINALS.length);
  assert.deepEqual(ORIGINALS.map((p) => p.no), ORIGINALS.map((_, i) => i + 1));
  for (const p of ORIGINALS) {
    assert.ok(p.ipl || p.odi, p.name);
    for (const f of FORMATS) {
      const r = p[f.key];
      if (!r) continue;
      const s = r.stats;
      assert.deepEqual(Object.keys(s), f.attributes.map((a) => a.key), `${p.name}: exactly the figures of ${f.name}`);
      assert.ok(Object.values(s).every((v) => v === null || (Number.isFinite(v) && v >= 0)), `${p.name} ${f.name}: ${JSON.stringify(s)}`);
      assert.ok(s.top <= s.runs + 0.5 && (s.hundreds === 0) === (s.top < 100) && s.fifties + s.hundreds <= s.matches, `${p.name} ${f.name}: scores`);
      assert.equal(s.wickets === 0, s.best === null, `${p.name} ${f.name}: the best bowling needs a wicket`);
      // Runs for each wicket, runs in each over and balls for each wicket: each of them follows from the other two, so a
      // slip in one shows at once. All three are there, or none (no wicket, or too few overs to say anything).
      const rates = [s.bowling, s.economy, s.perWicket];
      assert.ok(rates.every((v) => v === null) || (s.wickets > 0 && rates.every((v) => v !== null)), `${p.name} ${f.name}: ${rates}`);
      if (s.bowling !== null) assert.ok(Math.abs((s.perWicket * s.economy) / 6 / s.bowling - 1) < 0.012, `${p.name} ${f.name}: ${rates} don't fit together`);
      assert.ok(s.hundreds * 100 + s.fifties * 50 <= s.runs && (s.average === null || s.average <= s.runs), `${p.name} ${f.name}: runs`);
      if (f === IPL) assert.ok(s.fours * 4 + s.sixes * 6 <= s.runs && s.awards <= s.matches, `${p.name}: boundaries and awards`);
      else assert.ok(s.fives * 5 <= s.wickets && (s.fives > 0) === (s.best !== null && Math.ceil(s.best / 1000) >= 5), `${p.name}: five-wicket hauls`);
      if (f === IPL) assert.ok(Object.hasOwn(TEAMS, r.team), p.name);
      else assert.ok(!r.team && r.cups.every((y) => y >= 1975), p.name);
    }
  }
});

test('the figures are the ones printed on real cards', () => {
  const written = (name, format) => Object.fromEntries(format.attributes.map((a) => [a.key, writeStat(a, byName(name)[format.key].stats[a.key]) || 'N/A']));
  const kohli = written('Virat Kohli', IPL);
  assert.deepEqual([kohli.runs, kohli.top, kohli.average, kohli.strike, kohli.hundreds, kohli.fifties, kohli.wickets, kohli.economy, kohli.sixes], ['9336', '113*', '40.41', '134.79', '9', '68', '4', '8.79', '316']);
  const marsh = written('Mitchell Marsh', IPL);
  assert.deepEqual([marsh.matches, marsh.runs, marsh.average, marsh.wickets, marsh.economy], ['68', '1855', '30.91', '37', '8.51']);
  const sachin = written('Sachin Tendulkar', ODI);
  assert.deepEqual([sachin.matches, sachin.runs, sachin.top, sachin.average, sachin.wickets, sachin.catches, sachin.hundreds, sachin.fifties], ['463', '18426', '200*', '44.83', '154', '140', '49', '96']);
  assert.equal(sachin.strike, 'N/A', 'nobody has it for a career that began in 1989, so nothing is made up');
  assert.deepEqual([kohli.fours, kohli.awards, sachin.fives, sachin.perWicket], ['844', '22', '2', '52.29']);
  assert.deepEqual(['Sunil Narine', 'Ravichandran Ashwin', 'Mohammed Shami'].map((n) => written(n, ODI).economy), ['4.12', '4.93', '5.58'], 'each of these was wrong once');
});

test('a 0 can’t be called and never wins, also where the lowest figure is the best', () => {
  const card = (id, stats) => ({ id, no: id, name: `P${id}`, stats: { ...Object.fromEntries(IPL.attributes.map((a) => [a.key, null])), ...stats } });
  const cards = [card(1, { matches: 20, runs: 300, hundreds: 0, wickets: 0, economy: 0 }), card(2, { matches: 10, runs: 200, hundreds: 0, wickets: 0, economy: 9 }), card(3, { matches: 5, runs: 100, hundreds: 0, wickets: 2, economy: 11 }), card(4, { matches: 6, runs: 50, hundreds: 0, wickets: 0, economy: 8 })];
  const start = () => {
    const m = createMatch({ playerIds: [1, 2], cards, attributes: IPL.attributes, config: { ...defaultConfig(), cardLimit: 4 }, limits: LIMITS, rng: () => 0 });
    Object.assign(m, { decks: { 1: [1, 3], 2: [2, 4] }, phase: 'deal', pot: [] });
    begin(m);
    Object.assign(m, { callerId: 1, contenders: [1, 2] });
    return m;
  };
  const m = start();
  assert.deepEqual(callable(m, 1), ['matches', 'runs'], 'no 0 among them');
  assert.throws(() => callStat(m, { userId: 1, stat: 'hundreds', turn: m.turn }), /no value/);
  // In a tie-break the next cards are compared by the same figure, and there a 0 can turn up.
  const low = start();
  low.callerId = 2;
  callStat(low, { userId: 2, stat: 'economy', turn: low.turn });
  assert.equal(low.showdown.winnerId, 2, 'an economy rate of 0 means that somebody has not bowled');
  // The stars don’t praise it either.
  assert.notEqual(marksOf(cards, IPL.attributes)[1]?.economy, 1);
});

test('figures that were wrong or old: checked on 29 December 2026', () => {
  const at = (name, format) => { const { matches, runs, average, wickets, catches } = byName(name)[format].stats; return [matches, runs, average, wickets, catches]; };
  assert.deepEqual(at('KL Rahul', 'odi'), [107, 3618, 50.95, 0, 92]);
  assert.deepEqual(at('Shreyas Iyer', 'odi'), [87, 3203, 43.87, 0, 34]);
  assert.deepEqual(at('Ishan Kishan', 'odi'), [37, 1270, 42.33, 0, 22]);
  assert.deepEqual(at('Ravindra Jadeja', 'odi'), [215, 2936, 32.26, 236, 83]);
  assert.deepEqual(['Virat Kohli', 'MS Dhoni', 'Ravindra Jadeja', 'Suresh Raina', 'Zaheer Khan', 'Chris Gayle'].map((n) => byName(n).ipl.stats.matches), [283, 278, 268, 205, 100, 142]);
});

test('a player with both formats has two separate cards', () => {
  const p = byName('Virat Kohli');
  const [ipl, odi] = ['ipl', 'odi'].map((f) => cardOf(p, f));
  assert.notEqual(ipl.stats.runs, odi.stats.runs);
  assert.deepEqual([ipl.art.team, odi.art.team, odi.art.cups], ['RCB', null, [2011]]);
  assert.ok('sixes' in ipl.stats && !('sixes' in odi.stats));
});

test('each format only deals its own players', () => {
  const [ipl, odi] = ['ipl', 'odi'].map((f) => deckOf(f, ORIGINALS).cards.map((c) => c.name));
  assert.ok(ipl.includes('Vaibhav Sooryavanshi') && !odi.includes('Vaibhav Sooryavanshi'));
  assert.ok(odi.includes('Kapil Dev') && !ipl.includes('Kapil Dev'));
  assert.ok(ipl.length >= LIMITS.maxDeck && odi.length >= LIMITS.maxDeck, 'enough for the biggest match');
});

test('a wicketkeeper with one lucky ball is no star bowler: the bowling rates need enough overs', () => {
  for (const [name, f] of [['Adam Gilchrist', 'ipl'], ['MS Dhoni', 'odi'], ['Brian Lara', 'odi']]) {
    const { stats } = cardOf(byName(name), f);
    assert.ok(stats.wickets > 0 && stats.best !== null, 'the wicket is there');
    assert.deepEqual([stats.bowling, stats.economy, stats.perWicket], [null, null, null], name);
  }
});

test('a star where a player is good and a dot where they are weak, worked out from the figures', () => {
  for (const f of FORMATS) {
    const { set, cards } = deckOf(f.key, ORIGINALS);
    const marks = marksOf(cards, set.attributes);
    const of = (name, sign) => Object.entries(marks[cards.find((c) => c.name === name).id]).filter(([, v]) => v === sign).map(([k]) => k);
    if (f === IPL) {
      assert.deepEqual(of('Jasprit Bumrah', 1).filter((k) => !['matches', 'awards'].includes(k)), ['wickets', 'bowling', 'economy', 'perWicket', 'best'], 'the best at taking wickets');
      assert.ok(['runs', 'average', 'sixes'].every((k) => of('Jasprit Bumrah', -1).includes(k)));
      assert.ok(['runs', 'hundreds', 'fours', 'sixes'].every((k) => of('Virat Kohli', 1).includes(k)));
    } else assert.ok(['wickets', 'economy', 'fives'].every((k) => of('Muttiah Muralitharan', 1).includes(k)) && of('Sachin Tendulkar', 1).includes('runs'));
    let stars = 0;
    for (const c of cards) for (const [key, mark] of Object.entries(marks[c.id])) {
      // Counted once more, in the plain way: how many of the other cards does this figure beat?
      const { better } = attr(f, key);
      const others = cards.filter((x) => x !== c);
      const beaten = others.filter((x) => x.stats[key] === null || (better === 'low' ? c.stats[key] < x.stats[key] : c.stats[key] > x.stats[key])).length / others.length;
      assert.ok(c.stats[key] !== null, `${c.name}: N/A is neither good nor weak`);
      assert.ok(mark === 1 ? beaten >= 0.5 : beaten <= 0.2, `${c.name}, ${key}: beats ${beaten}`);
      if (mark === 1) stars++;
    }
    assert.ok(cards.filter((c) => Object.values(marks[c.id]).includes(1)).length / cards.length > 0.9, 'nearly every card has something to go by');
    assert.ok(stars / cards.length < f.attributes.length / 3, 'and a star stays something special');
  }
});

test('figures are read and written the same way', () => {
  const [top, best, average, runs] = ['top', 'best', 'average', 'runs'].map((k) => attr(IPL, k));
  assert.ok(readStat(top, '113*') > readStat(top, '113') && readStat(top, '114') > readStat(top, '113*'));
  assert.ok(readStat(best, '5/32') > readStat(best, '5/33') && readStat(best, '5/60') > readStat(best, '4/5') && readStat(best, '1/3') > readStat(best, '0/0'));
  for (const [a, all] of [[top, ['0', '7*', '113*', '264']], [best, ['1/14', '5/32', '6/0', '10/74']], [average, ['40.41', '0.00', '100.10']], [runs, ['0', '18426']]]) for (const t of all) assert.equal(writeStat(a, readStat(a, t)), t);
  assert.equal(readStat(runs, '18,426'), 18426);
  for (const none of ['', null, 'N/A', '–']) assert.equal(readStat(average, none), null);
  for (const [a, t] of [[top, '12/3'], [best, '113*'], [best, '11/2'], [runs, '12.5'], [average, 'abc'], [runs, '-4']]) assert.equal(readStat(a, t), undefined, t);
});

/* ---------- comparing */

const duel = (format, names, stat) => {
  const deck = deckOf(format, ORIGINALS);
  const cards = names.map((n) => deck.cards.find((c) => c.name === n));
  const m = createMatch({ playerIds: names.map((_, i) => i + 1), cards: [...cards, ...deck.cards.filter((c) => !cards.includes(c)).slice(0, names.length)], attributes: deck.set.attributes, config: defaultConfig(), rng: () => 0 });
  for (const [i, c] of cards.entries()) m.decks[i + 1] = [c.id, ...m.decks[i + 1].filter((id) => !cards.some((x) => x.id === id))];
  begin(m);
  m.callerId = 1;
  callStat(m, { userId: 1, stat, turn: m.turn });
  return names[(m.showdown.winnerId ?? 0) - 1] ?? 'tie';
};

test('every statistic is won by the right card: highest, or lowest for the three bowling rates', () => {
  assert.deepEqual(FORMATS.map((f) => f.attributes.filter((a) => a.better === 'low').map((a) => a.key)), [['bowling', 'economy', 'perWicket'], ['bowling', 'economy', 'perWicket']]);
  assert.equal(duel('ipl', ['MS Dhoni', 'Virat Kohli', 'Rashid Khan'], 'runs'), 'Virat Kohli');
  assert.equal(duel('ipl', ['Virat Kohli', 'Rashid Khan', 'Mitchell Marsh'], 'economy'), 'Rashid Khan');
  assert.equal(duel('odi', ['Shane Warne', 'Glenn McGrath', 'Sachin Tendulkar'], 'bowling'), 'Glenn McGrath');
  assert.equal(duel('odi', ['Sachin Tendulkar', 'Rashid Khan', 'Shane Warne'], 'best'), 'Rashid Khan');
  assert.equal(duel('odi', ['Virat Kohli', 'Rohit Sharma', 'Sachin Tendulkar'], 'top'), 'Rohit Sharma');
  assert.equal(duel('ipl', ['Sunil Narine', 'Kagiso Rabada', 'Shane Watson'], 'perWicket'), 'Kagiso Rabada');
  assert.equal(duel('ipl', ['Virat Kohli', 'AB de Villiers', 'Chris Gayle'], 'awards'), 'AB de Villiers');
  assert.equal(duel('ipl', ['Virat Kohli', 'Shikhar Dhawan', 'Chris Gayle'], 'fours'), 'Virat Kohli');
  assert.equal(duel('odi', ['Muttiah Muralitharan', 'Waqar Younis', 'Wasim Akram'], 'fives'), 'Waqar Younis');
});

test('a card without a figure can’t win with it, and the player can’t call it', () => {
  assert.equal(duel('ipl', ['Virat Kohli', 'MS Dhoni', 'KL Rahul'], 'wickets'), 'Virat Kohli');
  const deck = deckOf('ipl', ORIGINALS);
  const dhoni = deck.cards.find((c) => c.name === 'MS Dhoni');
  const m = createMatch({ playerIds: [1, 2], cards: [dhoni, ...deck.cards.filter((c) => c !== dhoni).slice(0, 3)], attributes: deck.set.attributes, config: defaultConfig(), rng: () => 0 });
  m.decks[1] = [dhoni.id, ...m.decks[1].filter((id) => id !== dhoni.id)];
  m.decks[2] = m.decks[2].filter((id) => id !== dhoni.id);
  begin(m);
  m.callerId = 1;
  assert.ok(!viewMatch(m, 1).callable.includes('bowling'));
  assert.throws(() => callStat(m, { userId: 1, stat: 'bowling', turn: m.turn }), /no value/);
});

test('a statistic most cards lack is not played, until the figures are there', () => {
  assert.ok(!deckOf('odi', ORIGINALS).set.attributes.some((a) => a.key === 'strike'));
  assert.ok(deckOf('ipl', ORIGINALS).set.attributes.some((a) => a.key === 'strike'));
  const cards = [{ stats: { strike: 90, runs: 1 } }, { stats: { strike: null, runs: 2 } }];
  assert.ok(played(ODI.attributes.filter((a) => ['strike', 'runs'].includes(a.key)), cards).some((a) => a.key === 'strike'), 'half of them is enough');
});

/* ---------- the player manager */

const NEW = (over) => ({ name: 'New Player', country: 'India', role: 'Bowler', ipl: { team: 'CSK', years: '2026–2026', stats: { matches: '14', runs: '30', top: '12*', wickets: '21', bowling: '18.45', economy: '7.9', best: '4/17', catches: '3' } }, ...over });

test('everybody can look, only an admin can change', async () => {
  const p = await account();
  const { body } = await api('/cricket/players', { token: p.token });
  assert.deepEqual([body.players.length, body.admin, body.most], [ORIGINALS.length, false, 150]);
  const { id } = body.players[0];
  for (const [method, url, b] of [['POST', '/cricket/players', NEW()], ['PUT', `/cricket/players/${id}`, { enabled: false }], ['DELETE', `/cricket/players/${id}`], ['DELETE', `/cricket/players/${id}/photo`]]) {
    assert.deepEqual(await api(url, { token: p.token, method, body: b }).then((r) => [r.status, r.body.error]), [403, 'Only an admin can change the players.'], `${method} ${url}`);
  }
  assert.equal((await api('/cricket/players', {})).status, 401);
  assert.equal((await api('/cricket/players', { token: admin.token })).body.admin, true);
});

test('an admin adds, changes, switches off and deletes a player, each format apart', async () => {
  const call = (method, url, body) => api(`/cricket/players${url}`, { token: admin.token, method, body });
  const made = (await call('POST', '', NEW())).body.player;
  assert.deepEqual([made.ipl.stats.wickets, made.ipl.stats.top, made.ipl.stats.best, made.ipl.stats.strike, made.odi], [21, 12.5, 3983, null, null]);
  assert.equal((await call('POST', '', NEW({ name: 'new player' }))).status, 409, 'no name twice');
  for (const [bad, why] of [[{ name: 'X' }, /name/], [{ name: 'Someone', country: 'Mars' }, /country/], [{ name: 'Someone', role: 'Umpire' }, /batsman/], [{ name: 'Someone', ipl: null }, /IPL figures, ODI figures, or both/], [{ name: 'Someone', ipl: { ...NEW().ipl, team: 'XYZ' } }, /IPL team/], [{ name: 'Someone', ipl: { team: 'CSK', stats: { best: '113' } } }, /Best bowling can’t be read. Write it like 5\/32/], [{ name: 'Someone', ipl: { team: 'CSK', stats: {} } }, /at least one figure/]]) {
    const r = await call('POST', '', NEW(bad));
    assert.equal(r.status, 400, JSON.stringify(bad));
    assert.match(r.body.error, why);
  }
  const deck = async (key) => (await api('/cricket/formats', { token: admin.token })).body.sets.find((s) => s.key === key);
  const { enabled } = await deck('ipl');
  const both = (await call('PUT', `/${made.id}`, { odi: { years: '2026–2026', cups: [2027, 2027], stats: { matches: '3', runs: '5', wickets: '9' } } })).body.player;
  assert.deepEqual([both.ipl.stats.wickets, both.odi.stats.wickets, both.odi.cups], [21, 9, [2027]]);
  await call('PUT', `/${made.id}`, { ipl: { enabled: false } });
  assert.equal((await deck('ipl')).enabled, enabled - 1, 'off in the IPL');
  assert.equal((await api(`/cricket/players/${made.id}`, { token: admin.token })).body.player.odi.enabled, true, 'and still there for ODIs');
  await call('PUT', `/${made.id}`, { enabled: false });
  assert.equal((await api(`/cricket/players/${made.id}`, { token: admin.token })).body.player.ipl.stats.wickets, 21, 'nothing is lost by switching off');

  const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(900, 7)]);
  const photo = (await api(`/cricket/players/${made.id}/photo`, { token: admin.token, method: 'PUT', raw: jpeg, type: 'image/jpeg' })).body.player.upload;
  assert.equal((await api(`/cricket/photos/${photo}`)).status, 200, 'opens without signing in, for an image tag');
  assert.equal((await api(`/cricket/players/${made.id}/photo`, { token: admin.token, method: 'PUT', raw: Buffer.from('not a picture at all'), type: 'image/jpeg' })).status, 400);
  assert.equal((await call('DELETE', `/${made.id}`)).status, 200);
  assert.equal((await api(`/cricket/photos/${photo}`)).status, 404, 'the photo goes with the player');
  const original = (await api('/cricket/players', { token: admin.token })).body.players[0];
  assert.equal((await call('DELETE', `/${original.id}`)).status, 403, 'the game’s own can only be switched off');
});

test('never more than 150 players, also when two admins add at once', async () => {
  const before2 = (await api('/cricket/players', { token: admin.token })).body.players.length;
  const tries = await Promise.all(Array.from({ length: 150 - before2 + 3 }, (_, i) => api('/cricket/players', { token: admin.token, method: 'POST', body: NEW({ name: `Extra ${i}` }) })));
  assert.equal(tries.filter((r) => r.status === 201).length, 150 - before2);
  assert.match(tries.find((r) => r.status === 400).body.error, /150 players at most/);
  assert.equal((await api('/cricket/players', { token: admin.token })).body.players.length, 150);
  for (const r of tries) if (r.body.player) await api(`/cricket/players/${r.body.player.id}`, { token: admin.token, method: 'DELETE' });
});

test('a new version of the app leaves an admin’s changes alone and corrects the rest', async () => {
  const { createPlayerStore } = await import('../src/games/cricket/store.js');
  const players = (await api('/cricket/players', { token: admin.token })).body.players;
  const [mine, other] = [players.find((p) => p.name === 'Kapil Dev'), players.find((p) => p.name === 'Ian Botham')];
  const written = Object.fromEntries(ODI.attributes.map((a) => [a.key, writeStat(a, mine.odi.stats[a.key])]));
  await api(`/cricket/players/${mine.id}`, { token: admin.token, method: 'PUT', body: { odi: { ...mine.odi, stats: { ...written, strike: '95.07' } } } });
  await app.store.sql.query("UPDATE cricket_records SET stats = jsonb_set(stats, '{runs}', '1') WHERE player_id = $1", [other.id]);
  const again = await createPlayerStore(app.store, { admins: ['cricket_admin'] });
  assert.equal((await again.read(mine.id)).odi.stats.strike, 95.07);
  assert.equal((await again.read(mine.id)).odi.stats.runs, mine.odi.stats.runs);
  assert.equal((await again.read(other.id)).odi.stats.runs, other.odi.stats.runs, 'an untouched one reads as in players.js again');
  assert.equal((await again.list()).length, players.length, 'nobody twice');
});

/* ---------- at the table */

for (const [format, n] of [[IPL, 2], [ODI, 3], [IPL, 5], [ODI, 8]]) {
  test(`a whole ${format.name} match with ${n} players: only its cards, its figures, one winner with every card`, async () => {
    const players = await room(n, { setId: format.id, cardLimit: n < 5 ? 16 : 24, turnSeconds: 45 });
    for (const p of players) p.seen = [];
    assert.equal(players[1].state.set.name, format.name, 'everybody sees the format in the lobby');
    const off = new Set(['strike']);
    assert.deepEqual(players[0].state.set.attributes.map((a) => a.key), format.attributes.map((a) => a.key).filter((k) => format === IPL || !off.has(k)));
    assert.equal((await players[1].emit('cricket:start')).ok, false, 'only the host');
    for (const p of players) await p.emit('cricket:ready', { ready: true });
    assert.ok((await players[0].emit('cricket:start')).ok);
    const eligible = new Set(ORIGINALS.filter((p) => p[format.key]).map((p) => p.name));
    const turns = new Set();
    for (const end = Date.now() + 25_000; ;) {
      if (Date.now() > end) throw new Error('the match took too long');
      const { match } = players[0].state;
      if (match?.phase === 'done') break;
      const p = players.find((x) => x.id === x.state?.match?.callerId);
      const m = p?.state.match;
      if (m?.phase === 'choose' && !turns.has(m.turn) && m.callable.length) {
        turns.add(m.turn);
        const key = m.callable[m.turn % m.callable.length];
        if (m.turn === 1) {
          const wrong = players.find((x) => x !== p);
          assert.match((await wrong.emit('cricket:pick', { stat: key, turn: m.turn })).error, /not your turn/);
          assert.match((await p.emit('cricket:pick', { stat: 'chest', turn: m.turn })).error, /Pick one of the stats/);
        }
        const done = await p.emit('cricket:pick', { stat: key, turn: m.turn });
        assert.ok(done.ok || /already|over|Wait/.test(done.error), done.error);
        // A second tap. By then the next turn may have begun, even that of somebody else: refused all the same.
        if (m.turn === 1) assert.match((await p.emit('cricket:pick', { stat: key, turn: m.turn })).error, /already|not your turn|Wait/);
      }
      await new Promise((r) => setTimeout(r, 2));
    }
    await until(() => players.every((p) => p.state.match.phase === 'done'), 'the end');
    const { result, total, counts } = players[0].state.match;
    assert.equal(result.reason, 'all_cards');
    assert.equal(counts[result.winnerId], total);
    for (const p of players) for (const s of p.seen) for (const [owner, card] of Object.entries(s.match?.cards ?? {})) {
      assert.ok(eligible.has(card.name) && card.art.format === format.key, `${card.name} in ${format.name}`);
      if (s.match.phase === 'choose') assert.equal(Number(owner), p.id, 'before the call, nobody else’s card is sent');
    }
    await app.games.cricket.rooms.settled();
    const { games } = (await api('/stats', { token: players[0].token })).body;
    assert.equal(games.cricket.played, 1);
    assert.equal(games.wwe.played, 0, 'not among the WWE matches');
    close(players);
  });
}

test('a running match keeps its figures, whatever an admin changes', async () => {
  const players = await room(2, { setId: ODI.id, cardLimit: 8 });
  await players[1].emit('cricket:ready', { ready: true });
  await players[0].emit('cricket:start');
  await until(() => players.every((p) => p.state.match?.phase === 'choose'), 'the first turn');
  const mine = players[0].state.match.cards[players[0].id];
  const before2 = mine.stats.matches;
  const p = await app.games.cricket.players.read(mine.id);
  const stats = Object.fromEntries(ODI.attributes.map((a) => [a.key, writeStat(a, p.odi.stats[a.key])]));
  assert.equal((await api(`/cricket/players/${mine.id}`, { token: admin.token, method: 'PUT', body: { odi: { ...p.odi, stats: { ...stats, matches: '1' } } } })).status, 200);
  await players[0].emit('cricket:sync');
  assert.equal(players[0].state.match.cards[players[0].id].stats.matches, before2);
  await api(`/cricket/players/${mine.id}`, { token: admin.token, method: 'PUT', body: { odi: { ...p.odi, stats } } });
  close(players);
});

test('the format is chosen for the whole room, and only by the host', async () => {
  const players = await room(2, { setId: ODI.id });
  assert.equal((await players[1].emit('cricket:config', { config: { setId: IPL.id } })).ok, false);
  assert.ok((await players[0].emit('cricket:config', { config: { setId: IPL.id } })).ok);
  await until(() => players[1].state.set.name === 'IPL', 'the new format');
  assert.match((await players[0].emit('cricket:config', { config: { setId: 7 } })).error, /card set was not found/);
  close(players);
});

test('a match has 52 cards, and nobody can have the top cards opened', async () => {
  const players = await room(3, { setId: IPL.id, openCards: true });
  const [host] = players;
  assert.deepEqual([host.state.config.openCards, host.state.config.cardLimit], [undefined, 0]);
  assert.equal((await host.emit('cricket:config', { config: { cardLimit: 53 } })).error, 'A match uses 4 to 52 cards.');
  assert.ok((await host.emit('cricket:config', { config: { openCards: true, cardLimit: 0 } })).ok);
  assert.equal(host.state.config.openCards, undefined);
  const meta = (await api('/meta')).body.games.cricket;
  assert.deepEqual(meta.limits, LIMITS, 'the same as in WWE Cards');
  assert.ok((await host.emit('cricket:start')).ok);
  await until(() => players.every((p) => p.state.match?.phase === 'choose'), 'for the first call');
  assert.equal(host.state.match.total, 52);
  for (const p of players) assert.deepEqual(Object.keys(p.state.match.cards), [String(p.id)], 'only your own card');
  assert.ok(Object.values(host.state.match.cards[host.id].marks).every((v) => v === 1 || v === -1), 'with its stars and dots');
  close(players);
});
