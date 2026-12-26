// What the computers of Raja Rani remember. An observer who knows only what everybody at the table has seen follows every
// card through all swaps; no computer, on no level, may point at somebody who is known not to have the wanted card.
import { before, test } from 'node:test';
import assert from 'node:assert/strict';
import { app, missing, phoneCode } from './phone.js';

const opts = { skip: missing };
let E, C, Adapter;
before(async () => {
  if (missing) return;
  await phoneCode();
  E = await import(app('game/engine.js'));
  C = await import(app('game/config.js'));
  Adapter = (await import(app('games/raja-rani/computer/RajaRaniAIAdapter.js'))).RajaRaniAIAdapter;
});

/** One round, all players computers. Returns [guesses, wrong ones, guesses that everybody could have seen to be wrong]. */
function round(n, level, rule) {
  const ids = Array.from({ length: n }, (_, i) => i + 1);
  const deck = ['raja', 'rani', 'mandri', 'senapati', 'guru', 'poet', 'merchant', 'police', 'soldier', 'thief'].slice(0, n).map((id, i) => ({ id, name: id, amount: 100 * (n - i) }));
  const cards = [...deck.keys()];
  for (let i = n - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [cards[i], cards[j]] = [cards[j], cards[i]]; }
  const hands = Object.fromEntries(ids.map((id, i) => [id, cards[i]]));
  const first = ids.find((id) => hands[id] === 0);
  const r = { number: 1, phase: 'seeking', seats: ids, deck, hands, step: 0, seekerId: first, revealed: { [first]: 0 }, cleared: [], misses: 0, penalties: {}, stats: {}, log: [], turn: 0 };
  const config = { ...C.defaultConfig(), wrongGuessRule: rule, maxMissesPerTurn: 0, penaltyAmount: 100 };
  const ai = new Adapter();
  const memory = Object.fromEntries(ids.map((id) => [id, ai.memory()]));
  const look = () => ids.forEach((id) => ai.observe(memory[id], E.viewRound(r, id), id));
  let isnt = Object.fromEntries(ids.map((id) => [id, new Set()])); // what everybody knows somebody does NOT hold
  const count = [0, 0, 0];
  look();
  for (let moves = 0; r.phase === 'seeking'; moves++) {
    if (moves > 400) break; // easy players may take long after shuffles
    const me = r.seekerId;
    const view = E.viewRound(r, me);
    const target = view.targetRole;
    const legal = ai.legal(view, me);
    const accused = ai.choose({ view, me, legal, memory: memory[me], level, rng: Math.random });
    count[0]++;
    if (isnt[accused].has(target)) count[2]++;
    const right = r.hands[accused] === target;
    E.applyGuess(r, { seekerId: me, accusedId: accused, config });
    if (!right) {
      count[1]++;
      if (rule === 'swap') { isnt[me] = new Set([...isnt[accused], target]); isnt[accused] = new Set(); } // the accused's card is with the hunter now
      else if (rule === 'reshuffle') isnt = Object.fromEntries(ids.map((id) => [id, new Set()]));
      else isnt[accused].add(target);
    }
    look();
  }
  return count;
}

for (const rule of ['swap', 'reshuffle', 'penalty']) {
  test(`${rule}: no computer points at somebody who is known not to have the card`, opts, () => {
    const wrong = {};
    for (const level of ['easy', 'medium', 'hard']) {
      const sum = [0, 0, 0];
      for (let g = 0; g < 700; g++) round(3 + (g % 8), level, rule).forEach((v, i) => { sum[i] += v; });
      assert.equal(sum[2], 0, `${level}: ${sum[2]} of ${sum[0]} guesses were known to be wrong`);
      wrong[level] = sum[1] / sum[0];
    }
    if (rule === 'swap') assert.ok(wrong.hard <= wrong.easy, `a harder computer isn't wrong more often: ${JSON.stringify(wrong)}`);
  });
}
