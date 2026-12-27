// Cricket Cards on one phone (mobile/src/games/cricket/match.js): IPL and ODI matches by the phone's copy of the rules,
// the time to read your card before a computer plays, and how good the computers are.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { app, missing, openSqlite, phoneCode } from './phone.js';

const opts = { skip: missing };
let dir, repo, cricket, host, wweSolo, players, formats, engine, adapter;
before(async () => {
  if (missing) return;
  dir = mkdtempSync(join(tmpdir(), 'phone-cricket-'));
  const db = await openSqlite(join(dir, 'game.db'));
  await phoneCode({ sqlite: () => db });
  repo = await import(app('db/repo.js'));
  ({ match: cricket, host } = await import(app('games/cricket/match.js')));
  ({ solo: wweSolo } = await import(app('games/wwe/computer/match.js')));
  formats = await import(app('games/cricket/local/formats.js'));
  players = await import(app('games/cricket/local/players.js'));
  engine = await import(app('games/wwe/local/engine.js'));
  adapter = await import(app('games/wwe/computer/WWEAIAdapter.js'));
  const real = globalThis.setTimeout;
  globalThis.setTimeout = (fn, ms, ...rest) => real(fn, ms / 1000, ...rest); // time runs a thousand times faster in here
});
after(() => dir && rmSync(dir, { recursive: true, force: true }));

const deck = (key) => { const { set, cards } = players.deckOf(key, players.ORIGINALS); return { ...set, cards }; };
const tick = () => new Promise((r) => { setTimeout(r, 2000); });

for (const [key, count] of [['ipl', 2], ['odi', 4], ['ipl', 8]]) {
  test(`${key}: ${count} people pass the phone round until somebody has every card`, opts, async () => {
    const people = await Promise.all(Array.from({ length: count }, (_, i) => repo.addPlayer(`Player ${key} ${count} ${i}`)));
    const { id: setId, name } = formats.formatOf(key);
    await cricket.startMatch({ players: people, rules: { ...cricket.localGame.defaultConfig, setId, cardLimit: count * 3, turnSeconds: 0 }, deck: deck(key) });
    await cricket.openTable();
    const owners = new Set(players.ORIGINALS.filter((p) => p[key]).map((p) => p.name));
    for (let i = 0; i < 6000; i++) {
      const t = cricket.currentTable();
      assert.equal(t.game, 'cricket');
      assert.equal(t.set.name, name);
      if (t.status === 'finished') break;
      if (t.waiting) {
        assert.deepEqual(t.match.cards, {}, 'nobody sees a card before the phone is in the right hands');
        cricket.takePhone();
        const { match, me } = cricket.currentTable();
        assert.ok(owners.has(match.cards[me].name));
        assert.ok(match.callable.length > 0 && match.callable.every((k) => match.cards[me].stats[k] !== null), 'N/A is never offered');
        cricket.pickStat({ stat: match.callable[match.turn % match.callable.length], turn: match.turn });
      }
      await tick();
    }
    const { match } = cricket.currentTable();
    assert.equal(match.result.reason, 'all_cards');
    assert.equal(match.counts[match.result.winnerId], count * 3);
    await cricket.settled();
    assert.equal(await repo.activeMatch('cricket'), null, 'it is over, so the phone doesn’t keep it');
    cricket.closeTable();
  });
}

test('a match on this phone waits where it was left, apart from one of WWE Cards', opts, async () => {
  const people = await Promise.all(['Asha', 'Balu'].map((n) => repo.addPlayer(n)));
  await cricket.startMatch({ players: people, rules: { ...cricket.localGame.defaultConfig, setId: 2 }, deck: deck('odi') });
  await cricket.settled();
  cricket.closeTable();
  assert.equal(await repo.activeMatch('wwe'), null);
  assert.equal(await cricket.openTable(), true);
  assert.equal(cricket.currentTable().set.name, 'ODI / World Cup');
  cricket.closeTable();
});

/* ---------- against the computer: time to read */

const ME = 1;
const owner = { id: 21, name: 'Anbu' };
const breath = () => new Promise((r) => { setImmediate(r); });
async function wait(done, what) {
  for (const end = Date.now() + 8000; !done(); await breath()) if (Date.now() > end) throw new Error(`timed out waiting ${what}`);
}
/** A match against `count` computers, up to the first moment with something to read. The person plays the first stat on their own turns. */
async function reading(s, { count = 2, level = 'medium', turnSeconds = 45, key = 'ipl' } = {}) {
  await s.start({ owner, count, level, rules: { setId: 1, turnSeconds }, deck: key === 'wwe' ? await wweDeck() : deck(key) });
  await s.open({ owner: owner.id });
  return next(s);
}
async function next(s) {
  let turn = 0;
  await wait(() => {
    const { match, reading: r, status } = s.currentTable();
    if (r || status === 'finished') return true;
    if (match.phase === 'choose' && match.callerId === ME && match.turn !== turn) { ({ turn } = match); s.play({ stat: match.callable[0], turn }); }
    return false;
  }, 'for something to read');
  return s.currentTable();
}
async function wweDeck() {
  const { BUILT_IN } = await import(app('games/wwe/local/superstars.js'));
  return { id: null, name: BUILT_IN.name, attributes: BUILT_IN.attributes, cards: BUILT_IN.cards.map((c) => ({ ...c, id: c.no })) };
}

test('15 seconds to read your new card before a computer plays: the same with every clock and on every level', opts, async () => {
  for (const [i, turnSeconds] of [0, 20, 30, 40, 45, 60, 90].entries()) {
    const level = ['easy', 'medium', 'hard'][i % 3];
    const t = await reading(host, { turnSeconds, level, count: 1 + (i % 7), key: i % 2 ? 'odi' : 'ipl' });
    assert.equal(t.config.turnSeconds, turnSeconds);
    assert.equal(t.reading.deadline - t.reading.opened, 15_000, `${turnSeconds} s, ${level}`);
    const { match } = t;
    assert.ok(match.phase === 'choose' && match.callerId !== ME, 'it is a computer’s turn');
    assert.deepEqual([t.thinking, match.deadline], [null, null], 'which waits');
    assert.deepEqual(Object.keys(match.cards), [String(ME)], 'your own card lies open, and nobody else’s');
    host.close();
  }
});

test('nobody plays while you read, and then the computer does', opts, async () => {
  const t = await reading(host);
  const { turn } = t.match;
  const start = t.reading.opened;
  let last = t;
  await wait(() => { const now = host.currentTable(); if (now.reading) { assert.deepEqual([now.match.turn, now.match.phase], [turn, 'choose']); last = now; } return !now.reading; }, 'for the end of the 15 seconds');
  assert.ok(Date.now() - start >= 13, `it was over after ${Date.now() - start} s`); // time runs a thousand times faster in here
  assert.equal(last.match.turn, turn);
  await wait(() => host.currentTable().match.phase === 'reveal', 'for the computer’s call');
  assert.equal(host.currentTable().match.turn, turn, 'in the same turn');
  host.close();
});

test('a break while you read keeps the time that is left; on your own turn and once you are out there is none', opts, async () => {
  const t = await reading(host);
  const real = Date.now;
  try {
    Date.now = () => t.reading.opened + 6000;
    host.hold();
    assert.deepEqual([host.currentTable().paused, host.currentTable().reading], [true, null]);
    Date.now = () => t.reading.opened + 60_000;
    host.carryOn();
    const { reading: r } = host.currentTable();
    assert.deepEqual([r.deadline - Date.now(), r.deadline - r.opened], [9000, 15_000]);
  } finally { Date.now = real; }
  // To the end: reading is only ever offered for a computer's turn, with a card you haven't had on your own turn just before.
  let turns = 0;
  for (let i = 0; i < 2000 && host.currentTable().status !== 'finished'; i++) {
    const now = await next(host);
    if (!now.reading) break;
    turns++;
    assert.ok(now.match.callerId !== ME && now.match.counts[ME] > 0 && !now.watching);
    const { turn } = now.match;
    await wait(() => host.currentTable().match.turn > turn || host.currentTable().status === 'finished', 'for the computer');
  }
  assert.ok(turns > 0 && host.currentTable().status === 'finished');
  await host.settled();
  host.close();
});

test('in WWE Cards the computers wait just as long', opts, async () => {
  const t = await reading(wweSolo, { key: 'wwe' });
  assert.equal(t.reading.deadline - t.reading.opened, 15_000);
  assert.notEqual(t.match.callerId, ME);
  const { turn } = t.match;
  await wait(() => { const now = wweSolo.currentTable(); return !now.reading && now.match.phase === 'reveal'; }, 'for the computer’s call');
  assert.equal(wweSolo.currentTable().match.turn, turn, 'in the same turn');
  wweSolo.close();
});

/** How well two colours can be told apart, from 1 to 21, as the web's accessibility rules (WCAG) count it. */
const part = (v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const rgb = (hex) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255);
const light = ([r, g, b]) => 0.2126 * part(r) + 0.7152 * part(g) + 0.0722 * part(b);
const contrast = (a, b) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
/** `colour` with black over it. */
const under = (colour, black) => colour.map((v) => v * (1 - black));

test('the letters on the cards can be read on the colours of every team and every country', opts, async () => {
  globalThis.require ??= () => 0; // the flags are pictures
  const { CARD, countrySide, teamSide } = await import(app('games/cricket/sides.js'));
  const { COUNTRIES, TEAMS } = formats;
  const white = rgb('#ffffff');
  const reads = (what, a, b, least) => { const c = contrast(a, b); assert.ok(c >= least, `${what}: ${c.toFixed(1)} to 1, but it needs ${least}`); };
  for (const [name, side, ipl] of [...Object.keys(TEAMS).map((t) => [t, teamSide(t), true]), ...COUNTRIES.map((c) => [c, countrySide(c), false])]) {
    const [main, deep, trim] = [side.main, side.deep, side.trim].map(rgb);
    reads(`${name}, the side in the bar`, white, deep, 7);
    reads(`${name}, the player's name`, ipl ? deep : rgb(CARD.ink), rgb(CARD.paper), 7);
    if (!ipl) continue; // an ODI card has the role in white on the same dark colour, and its figures on white paper
    reads(`${name}, the badge`, trim, deep, 4.5);
    reads(`${name}, the number and the role`, rgb(CARD.dark), trim, 4.5);
    for (const ground of [main, deep]) {
      reads(`${name}, the figures`, rgb(CARD.figure), under(ground, 0.5), 4.5);
      reads(`${name}, what they are called`, white, under(ground, 0.5), 4.5);
    }
  }
  reads('figures on white paper', rgb(CARD.ink), rgb('#eaf0f8'), 7);
});

/** Whole matches of one level against another, without clocks: how many of them the first wins. */
function duel(key, one, two, games) {
  const { attributes, cards } = deck(key);
  const extra = adapter.strengths({ attributes, cards });
  let seed = 11;
  const rng = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  let won = 0;
  for (let g = 0; g < games; g++) {
    const levels = g % 2 ? { 1: two, 2: one } : { 1: one, 2: two }; // they swap seats, so nobody gains by starting
    const m = engine.createMatch({ playerIds: [1, 2], cards, attributes, config: { cardLimit: 40, maxRounds: 40, tieRule: 'repick', nextTurn: 'winner', leftover: 'deal' }, rng: (n) => Math.floor(rng() * n) });
    const minds = { 1: new adapter.WWEAIAdapter(), 2: new adapter.WWEAIAdapter() };
    const memory = { 1: minds[1].memory(), 2: minds[2].memory() };
    engine.begin(m);
    while (m.phase !== 'done') {
      const id = m.callerId;
      const view = engine.viewMatch(m, id);
      const legal = minds[id].legal(view, id);
      engine.callStat(m, { userId: id, stat: minds[id].choose({ view, me: id, legal, memory: memory[id], level: levels[id], extra, rng }), turn: m.turn });
      for (const p of [1, 2]) minds[p].observe(memory[p], engine.viewMatch(m, p));
      engine.advance(m);
    }
    if (levels[m.result.winnerId] === one) won++;
  }
  return won / games;
}
test('the computers are better on a harder level, in both formats', opts, () => {
  for (const key of ['ipl', 'odi']) {
    const [hard, medium] = [duel(key, 'hard', 'easy', 160), duel(key, 'medium', 'easy', 160)];
    assert.ok(hard > 0.72 && medium > 0.62, `${key}: hard beats easy in ${hard}, medium in ${medium}`);
    assert.ok(duel(key, 'hard', 'medium', 240) > 0.5, `${key}: hard against medium`);
  }
});
