// COPY of server/src/games/ace/penalty.js, for Pass & Play on the phone. Change it there, then run: npm run copy-rules
// Kept in sync by server/test/engine-copy.test.js, which fails if the two ever differ.

// Ace in Cards: the penalty cards. They move from player to player: whoever loses a round takes one, whoever wins a round
// gets rid of one. That is the same in every match: nobody can choose it away, and nobody is ever put out for having many.
// The app runs a copy of this file for Pass & Play: after a change, run `npm run copy-rules`.

import { RANKS, SUITS } from './deck.js';

/** Their order: the Ace of Spades, then Clubs, Diamonds and Hearts, then the four Kings, down to the Two of Hearts. */
export const SEQUENCE = Object.freeze(RANKS.flatMap((r) => SUITS.map((s) => r + s)));
/** The card with this number in the order, from 1. Matches and logs keep the numbers. */
export const penaltyFor = (n) => SEQUENCE[n - 1];
export const penaltyCards = (list) => list.map(penaltyFor);

/**
 * What a finished round does to the penalty cards. `penalties`: userId -> the numbers of the cards they have; it is changed.
 *   The loser takes the first card of the order that they don't have yet. If somebody has it, it moves from there to them;
 *   otherwise it is a new one. All other cards stay where they are.
 *   The winner has one card less: the one that has just moved from them to the loser, or else the last one they have.
 * Returns { card, from, back }: the loser's card, who had it before (or null), and the number the winner gave back (or null).
 */
export function moveCards(penalties, { winnerId, loserId }) {
  const has = (id, n) => penalties[id].includes(n);
  const drop = (id, n) => { penalties[id] = penalties[id].filter((x) => x !== n); };
  const card = SEQUENCE.findIndex((_, i) => !has(loserId, i + 1)) + 1;
  const from = Object.keys(penalties).map(Number).find((id) => has(id, card)) ?? null;
  if (from !== null) drop(from, card);
  penalties[loserId] = [...penalties[loserId], card].sort((a, b) => a - b);
  let back = null;
  if (winnerId !== null && winnerId !== loserId && winnerId !== from && penalties[winnerId].length) {
    back = Math.max(...penalties[winnerId]);
    drop(winnerId, back);
  }
  return { card, from, back };
}
