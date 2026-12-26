// COPY of server/src/games/ace/winner.js, for Pass & Play on the phone. Change it there, then run: npm run copy-rules
// Kept in sync by server/test/engine-copy.test.js, which fails if the two ever differ.

// Ace in Cards: when the match is over, and who has won it.
// The app runs a copy of this file for Pass & Play: after a change, run `npm run copy-rules`.

/** Why the match is over after this round, or null. `left`: how many are still in it. Losing puts nobody out. */
export const afterRound = ({ config, round, left }) => (left < 2 ? 'last_player' : round >= config.rounds ? 'rounds' : null);

/**
 * Everyone from first to last. Those still in come first: the fewest penalty cards wins, then the most
 * rounds won, and if that is the same too they share the place. At the end whoever left, the last one first.
 */
export function standings({ seats, out, penalties, won }) {
  const gone = new Map(out.map((o, i) => [o.userId, { ...o, order: i }]));
  const rows = seats.map((userId) => {
    const o = gone.get(userId);
    return { userId, penalties: penalties[userId].length, won: won[userId], out: o?.why ?? null, order: o?.order ?? -1 };
  });
  const group = (r) => (r.out === null ? 0 : r.out === 'limit' ? 1 : 2); // 'limit': only in matches begun with an app up to 2.1.1
  const compare = (a, b) => group(a) - group(b) || (group(a) ? b.order - a.order : a.penalties - b.penalties || b.won - a.won);
  rows.sort(compare);
  let rank = 0;
  return rows.map(({ order, ...r }, i) => {
    if (i === 0 || compare(rows[i - 1], rows[i]) !== 0) rank = i + 1;
    return { ...r, rank };
  });
}
