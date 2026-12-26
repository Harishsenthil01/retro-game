// COPY of server/src/games/ace/config.js, for Pass & Play on the phone. Change it there, then run: npm run copy-rules
// Kept in sync by server/test/engine-copy.test.js, which fails if the two ever differ.

// Ace in Cards: limits, the choices a host can make, and the cleaner that every incoming config passes
// through. Nothing here knows about sockets or the database.
// The app runs a copy of this file for Pass & Play: after a change, run `npm run copy-rules`.

export const LIMITS = {
  minPlayers: 2,
  maxPlayers: 8,
  rounds: { min: 1, max: 52 }, // one penalty card each
  turnSeconds: { min: 10, max: 120 }, // or 0: no clock
};

/** How long each step is shown, in ms. */
export const PACE = {
  dealMs: 5400, // the cards go round, yours turn over, and there is a moment to look at them
  outMs: 1900, // everybody followed suit: the cards are shown and go out of the round
  cutMs: 2900, // somebody cut: the pile goes to whoever played the highest card
  resultMs: 21000, // the penalty card flies to the loser, and the result of the round stays up. The host can go on sooner.
  graceMs: 800, // after the clock reaches zero: online, a tap made just in time may still be on its way
};

export function defaultConfig() {
  // `limit` is fixed: apps up to 2.1.1 look at it. There a host could set how many penalty cards put a player out; the user had that taken away.
  return { maxPlayers: 5, rounds: 4, turnSeconds: 20, limit: 'none' };
}

export function sanitizeConfig(raw) {
  const errors = [];
  const src = raw && typeof raw === 'object' ? raw : {};
  const config = defaultConfig();

  const number = (key, { min, max }, message) => {
    if (src[key] === undefined) return;
    const n = Math.round(Number(src[key]));
    if (n >= min && n <= max) config[key] = n;
    else errors.push(message);
  };
  number('maxPlayers', { min: LIMITS.minPlayers, max: LIMITS.maxPlayers }, `Players must be between ${LIMITS.minPlayers} and ${LIMITS.maxPlayers}.`);
  number('rounds', LIMITS.rounds, `Rounds must be between ${LIMITS.rounds.min} and ${LIMITS.rounds.max}.`);
  if (src.turnSeconds === 0) config.turnSeconds = 0;
  else number('turnSeconds', LIMITS.turnSeconds, `The turn timer must be ${LIMITS.turnSeconds.min} to ${LIMITS.turnSeconds.max} seconds.`);
  return { config, errors };
}
