// The worst case: the server is killed in the middle of five matches, without a word and without saving anything first (out of
// memory, a power cut). A real process, a real database on disk. After the next start every match has to be where it was: the
// same cards in every hand, nothing played twice, the same turn, and time on the clock. An end the server knows about
// (an update, a restart) is in server.test.js.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { closeSockets, connect } from './sockets.js';

const START = fileURLToPath(new URL('../src/index.js', import.meta.url));
const GAMES = ['raja', 'wwe', 'bingo', 'ace', 'cricket'];
const event = (g, what) => (g !== 'raja' ? `${g}:${what}` : ['create', 'join'].includes(what) ? `room:${what}` : `game:${what}`);
const wait = (ms) => new Promise((done) => { setTimeout(done, ms); });
const until = async (ok, what, ms = 25_000) => { for (const end = Date.now() + ms; !ok(); await wait(15)) if (Date.now() > end) assert.fail(`waited in vain ${what}`); };
const freePort = () => new Promise((done) => { const s = net.createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => done(port)); }); });

let dir, port, server;
async function start() {
  const { DATABASE_URL, RENDER, RENDER_EXTERNAL_URL, ...env } = process.env; // never a real database
  server = spawn(process.execPath, [START], { env: { ...env, PORT: port, DATA_DIR: path.join(dir, 'pg') }, stdio: ['ignore', 'pipe', 'pipe'] });
  let said = '';
  server.stdout.on('data', (d) => { said += d; });
  server.stderr.on('data', (d) => { said += d; });
  await until(() => /restored rooms: (\d+)/.test(said) || server.exitCode !== null, 'for the server to start');
  assert.equal(server.exitCode, null, said);
  return Number(said.match(/restored rooms: (\d+)/)[1]);
}
const kill = () => new Promise((done) => { server.once('exit', done); server.kill('SIGKILL'); });
before(async () => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rr-crash-')); port = await freePort(); });
after(async () => { closeSockets(); if (server?.exitCode === null && !server.killed) await kill(); fs.rmSync(dir, { recursive: true, force: true }); });

let serial = 0;
let heard = 0; // when a table last changed
async function person(g) {
  const username = `k${(++serial).toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  const { token, user } = await (await fetch(`http://127.0.0.1:${port}/api/auth/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username, password: 'secret12', email: `${username}@example.com` }) })).json();
  const p = { id: user.id };
  p.join = async () => {
    p.socket?.close();
    p.view = null;
    p.socket = connect(`http://127.0.0.1:${port}`, { auth: { token }, transports: ['websocket'], forceNew: true });
    p.socket.on(g === 'raja' ? 'room:state' : `${g}:state`, (s) => { p.view = s; heard = Date.now(); });
    await new Promise((done) => { p.socket.on('connect', done); });
  };
  p.emit = (what, payload = {}) => new Promise((done, fail) => { p.socket.timeout(5000).emit(event(g, what), payload, (e, r) => (e ? fail(new Error(`no answer to ${event(g, what)}`)) : done(r))); });
  await p.join();
  return p;
}

/** The next move of whoever's turn it is, if somebody can move just now. */
async function move(g, people) {
  const now = (p) => (g === 'raja' ? p.view?.round : p.view?.match);
  if (g === 'raja') {
    if (people[0].view?.status === 'round_end') return void (await people[0].emit('next'));
    const p = people.find((x) => now(x)?.phase === 'seeking' && now(x).seekerId === x.id);
    if (p) return (await p.emit('guess', { accusedId: now(p).candidates[0], turn: now(p).turn })).ok;
  } else if (g === 'bingo') {
    const p = people.find((x) => now(x)?.phase === 'choose' && now(x).callerId === x.id);
    if (p) return (await p.emit('call', { number: now(p).mine.grid.flat().find((n) => !now(p).called.includes(n)), turn: now(p).turn })).ok;
  } else if (g === 'ace') {
    const p = people.find((x) => now(x)?.phase === 'play' && now(x).turnId === x.id);
    if (!p) return false;
    const { hand, table, turn } = now(p), same = hand.filter((c) => table.length && c.at(-1) === table[0].card.at(-1));
    return (await p.emit('play', { card: (same.length ? same : hand)[0], turn })).ok;
  } else {
    const p = people.find((x) => now(x)?.phase === 'choose' && now(x).callerId === x.id);
    if (p) return (await p.emit('pick', { stat: now(p).callable[0], turn: now(p).turn })).ok;
  }
  return false;
}

/** What must not change: all that a player holds and sees, except clocks and who is online. */
function held(g, view) {
  if (g === 'raja') {
    const { number, turn, myRole, revealed, seekerId, targetRole, misses, penalties, log } = view.round;
    return { number, turn, myRole, revealed, seekerId, targetRole, misses, penalties, moves: log.length, totals: view.game.totals, history: view.game.history.length };
  }
  const m = view.match;
  if (g === 'bingo') return { turn: m.turn, phase: m.phase, called: m.called, grid: m.mine.grid, lines: m.mine.lines };
  if (g === 'ace') return { round: m.round, turn: m.turn, phase: m.phase, hand: [...m.hand].sort(), pile: m.pile, table: m.table, counts: m.counts, waste: m.waste, penalties: m.penalties };
  return { round: m.round, turn: m.turn, phase: m.phase, counts: m.counts, pot: m.pot, callerId: m.callerId, card: m.cards?.[view.me]?.id ?? null, showdown: m.showdown };
}

test('killed in the middle of five matches: every one goes on where it was', async () => {
  assert.equal(await start(), 0);
  const tables = await Promise.all(GAMES.map(async (g) => {
    const people = await Promise.all([person(g), person(g), person(g)]);
    const { ok, code, error } = await people[0].emit('create', { config: g === 'cricket' ? { setId: 1 } : undefined });
    assert.ok(ok, `${g}: ${error}`);
    for (const p of people.slice(1)) assert.ok((await p.emit('join', { code })).ok);
    if (g === 'bingo') {
      await until(() => people[0].view?.config?.mode, 'for the rules of Bingo');
      const { mode } = people[0].view.config;
      for (const p of people) { await p.emit('sheet', { way: 'random', mode }); await p.emit('ready', { ready: true, mode }); }
    }
    const go = await people[0].emit('start', { mode: people[0].view?.config?.mode });
    assert.ok(go.ok, `${g}: ${go.error}`);
    return { g, people, moves: 0 };
  }));

  // Everybody plays for a while. The end comes just after a card in Ace and a move in every other game that can make one.
  const end = Date.now() + 14_000;
  await Promise.all(tables.map(async (t) => {
    while (Date.now() < end) { if (await move(t.g, t.people)) t.moves++; await wait(t.g === 'ace' || t.g === 'bingo' ? 350 : 120); }
  }));
  await until(() => tables[3].people.some((p) => p.view.match.phase === 'play' && p.view.match.turnId === p.id), 'for a turn in Ace');
  assert.ok(await move('ace', tables[3].people));
  await move('bingo', tables[2].people);
  // A move is in the database a quarter of a second later. The clocks of five tables go on, so wait until none has just changed.
  await until(() => Date.now() - heard > 400, 'for a quiet moment');
  const before = tables.map((t) => t.people.map((p) => held(t.g, p.view)));
  await kill();
  for (const t of tables) for (const p of t.people) p.socket.close();

  assert.equal(await start(), GAMES.length, 'all five rooms are back');
  await Promise.all(tables.flatMap((t) => t.people.map((p) => p.join())));
  await until(() => tables.every((t) => t.people.every((p) => p.view?.match || p.view?.round)), 'for the matches');
  const wrong = [];
  for (const [i, t] of tables.entries()) {
    assert.ok(t.moves > 0, `${t.g}: nobody moved`);
    for (const [k, p] of t.people.entries()) {
      try { assert.deepEqual(held(t.g, p.view), before[i][k]); } catch (e) { wrong.push(`${t.g}, player ${k + 1}, after ${t.moves} moves: ${e.message.split('\n').filter((l) => /^[+-] /.test(l)).slice(0, 6).join(' ')}`); }
    }
  }
  assert.deepEqual(wrong, []);

  // And they can play on: the next move counts, once.
  for (const t of tables) {
    for (const until_ = Date.now() + 12_000; ;) { if (await move(t.g, t.people)) break; assert.ok(Date.now() < until_, `${t.g}: nobody can play on`); await wait(60); }
  }
});
