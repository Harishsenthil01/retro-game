// Every game through nothing but the contract (src/platform/contract.js): the test doesn't know a single rule. It starts matches,
// lets players do what the game says they may do, tries what it says they may not, writes matches down in the middle and reads them
// again, and looks at who has won. A new game is tested by being registered.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PLAYS } from '../src/games/index.js';
import { load, refusal, register, save } from '../src/platform/contract.js';
import { defaultConfig as raja } from '../src/game/config.js';
import { defaultConfig as wwe } from '../src/games/wwe/config.js';
import { defaultConfig as bingo } from '../src/games/bingo/config.js';
import { defaultConfig as ace } from '../src/games/ace/config.js';
import { BUILT_IN } from '../src/games/wwe/superstars.js';

/** Random numbers that come out the same again. `whole`: the way most games ask, rng(n); Raja Rani asks for 0 to 1. */
const dice = (seed, whole) => { let a = seed * 7919 + 1; const next = () => { a = (a * 48271) % 2147483647; return a / 2147483647; }; return whole ? (n) => Math.floor(next() * n) : next; };
const cards = BUILT_IN.cards.map((c, i) => ({ ...c, id: i + 1, enabled: true }));
/** What a match of each game is started with, besides the players. */
const WITH = {
  'raja-rani': (n) => ({ config: { ...raja(), rounds: 3, maxPlayers: n, roles: Array.from({ length: n }, (_, i) => ({ id: `r${i}`, name: `Role ${i}`, amount: 1000 - i * 100, icon: 'crown', color: 'gold', enabled: true })) } }),
  wwe: () => ({ config: { ...wwe(), maxRounds: 40 }, cards, attributes: BUILT_IN.attributes }),
  cricket: () => ({ config: { ...wwe(), maxRounds: 40 }, cards, attributes: BUILT_IN.attributes }),
  bingo: () => ({ config: bingo() }),
  ace: () => ({ config: { ...ace(), rounds: 2 } }),
};
/** A match without the times in it, which are never the same. */
const plain = (state) => JSON.stringify(state, (key, v) => (['at', 'startedAt', 'finishedAt'].includes(key) ? 0 : key === 'id' && v > 1e12 ? 0 : v));
const NONSENSE = [undefined, null, {}, { turn: 1 }, { card: 'ZZ', turn: 1 }, { number: -1, turn: 1 }, { stat: '__proto__', turn: 1 }, { accusedId: 'x', turn: 1 }, { winner: 1, score: 9999, over: true }];

for (const play of Object.values(PLAYS)) {
  test(`${play.id}: whole matches, with forbidden moves, late players and people who leave`, () => {
    const { min, max } = play.players;
    const whole = play.id !== 'raja-rani';
    let moves = 0, refused = 0;
    for (const n of [...new Set([min, Math.ceil((min + max) / 2), max])]) {
      for (let seed = 1; seed <= 4; seed++) {
        const playerIds = Array.from({ length: n }, (_, i) => 101 + i);
        const chance = dice(seed * 31 + n), leavers = seed === 4 ? 0.01 : 0;
        let state = play.start({ playerIds, ...WITH[play.id](n), rng: dice(seed, whole) });
        let twin = load(save(state)); // the same match, written down and read again: it has to go on in exactly the same way
        assert.deepEqual(twin, state, 'a match is plain data');
        const [rngA, rngB] = [dice(seed + 50, whole), dice(seed + 50, whole)];
        const both = (fn) => { fn(state, rngA); fn(twin, rngB); };
        for (let i = 0; !play.over(state); i++) {
          assert.ok(i < 20_000, 'every match ends');
          const who = play.turn(state);
          if (who === null) { both((s, rng) => play.step(s, { rng })); continue; }
          assert.ok(playerIds.includes(who));
          const may = play.moves(state, who);
          assert.ok(may.length > 0, 'whoever has the turn can do something');
          const other = playerIds.find((id) => id !== who);
          if (i % 7 === 0) {
            const was = save(state);
            assert.deepEqual(play.moves(state, other), []);
            for (const [id, move] of [[other, may[0]], [999, may[0]], [who, { ...may[0], turn: may[0].turn - 1 }], ...NONSENSE.map((x) => [who, x])]) {
              const why = refusal(play, state, id, move);
              assert.ok(typeof why === 'string' && why.length > 5, `${JSON.stringify(move)} of ${id} was taken`);
              try { play.move(state, id, move); assert.fail('taken'); } catch (e) { assert.equal(e.message, why); }
              refused++;
            }
            assert.equal(save(state), was, 'what is refused changes nothing');
            for (const id of playerIds) assert.equal(typeof JSON.stringify(play.view(state, id)), 'string');
          }
          const luck = chance();
          if (luck < leavers) both((s) => play.leave(s, who));
          else if (luck < 0.06) both((s, rng) => play.timeUp(s, { rng }));
          else {
            const move = may[Math.floor(chance() * may.length)];
            both((s, rng) => play.move(s, who, move, { rng }));
            moves++;
          }
          if (i % 25 === 0) twin = load(save(twin));
        }
        assert.equal(plain(twin), plain(state), 'written down and read again, it ended in the same way');

        // The end: who has won, and what everybody gets.
        const results = play.results(state);
        assert.equal(play.turn(state), null);
        for (const id of playerIds) { assert.deepEqual(play.moves(state, id), []); assert.ok(refusal(play, state, id, { turn: 1 })); }
        assert.equal(play.early(state), false);
        if (!results.length) { assert.ok(leavers, 'only when everybody has left before anything happened'); continue; }
        assert.deepEqual(results.map((r) => r.userId).sort(), playerIds);
        const winners = play.winners(state);
        assert.deepEqual(results.filter((r) => r.rank === 1).map((r) => r.userId).sort(), [...winners].sort());
        for (const r of results) {
          assert.ok(r.rank === null || (r.rank >= 1 && r.rank <= n));
          assert.ok(Number.isFinite(r.score) && typeof r.stats === 'object');
          assert.ok(!(r.gone && winners.includes(r.userId) && results.some((x) => !x.gone && x.rank !== 1 && x.rank !== null)), 'nobody wins who has left before others who stayed');
        }
      }
    }
    assert.ok(moves > 100 && refused > 100, `${moves} moves, ${refused} refused`);
  });

  test(`${play.id}: stopped by the host`, () => {
    const playerIds = Array.from({ length: play.players.min + 1 }, (_, i) => 1 + i);
    const whole = play.id !== 'raja-rani', rng = dice(3, whole);
    const state = play.start({ playerIds, ...WITH[play.id](playerIds.length), rng });
    for (let i = 0; i < 400 && !play.results(state).length && !play.over(state); i++) {
      const who = play.turn(state);
      if (who === null) play.step(state, { rng }); else play.move(state, who, play.moves(state, who)[0], { rng });
      if (i > 60 || (whole && play.id !== 'ace' && i > 6)) break;
    }
    if (play.over(state)) return;
    play.stop(state);
    assert.ok(play.over(state));
    if (play.results(state).length) assert.equal(play.early(state), true);
  });
}

test('a game that can’t do everything isn’t registered', () => {
  const { ace: whole } = PLAYS;
  assert.throws(() => register({ ...whole, winners: undefined }), /can’t be registered\. Missing: winners/);
  assert.throws(() => register({ ...whole, players: { min: 1, max: 4 } }), /players/);
  assert.throws(() => register({}), /without an id/);
  assert.equal(Object.keys(PLAYS).length, 5);
});
