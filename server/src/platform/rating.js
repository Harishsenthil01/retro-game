// How good somebody is at one game, as a number: Elo, for any number of players. Every game has its own; nothing here ever looks
// at another game. Everybody starts at 1,200. After a match each player is compared with each other one: a better place than
// somebody with a higher number brings a lot, a better place than somebody weaker only a little.
export const START = 1200;
const LEAST = 100;
const NEW = 10; // so many matches a number moves quickly, until it fits
export const AGAIN = 10; // so often a day two people count for each other's numbers: nobody can collect points against a second account

/** How likely `a` is to end before `b`. */
export const expected = (a, b) => 1 / (1 + 10 ** ((b - a) / 400));

/**
 * `players`: [{ userId, rank, rating, rated }], where `rated` is how many matches have counted for them so far.
 * `counts` (a, b): may these two be compared? → Map userId → their new number. Whoever nobody could be compared with isn't in it.
 */
export function rate(players, counts = () => true) {
  const next = new Map();
  for (const me of players) {
    const others = players.filter((o) => o !== me && counts(me.userId, o.userId));
    if (!others.length) continue;
    const mine = me.rating ?? START;
    const more = others.reduce((sum, o) => sum + (me.rank < o.rank ? 1 : me.rank === o.rank ? 0.5 : 0) - expected(mine, o.rating ?? START), 0) / others.length;
    next.set(me.userId, Math.max(LEAST, Math.round(mine + (me.rated < NEW ? 40 : 24) * more)));
  }
  return next;
}

/** 'win', 'draw' or 'loss'. A shared first place is won, unless everybody shares it or nobody won: that is a draw. */
export function outcome(rank, all) {
  if (rank === null || rank === undefined || all.every((r) => r === rank)) return 'draw';
  return rank === 1 ? 'win' : 'loss';
}
