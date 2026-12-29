// What a game has to be able to do, so that the platform can play it without knowing its rules. Every game has one file `play.js`
// that says how; server/test/contract.test.js plays all of them through nothing but these functions.
//
// `state` is everything there is to know about one match, as plain data: it can be written down and read again at any moment.
// Only the server has it. A phone gets view(state, userId) and sends moves. What a phone says about winners, points or ratings is
// never asked for, and there is nowhere to send it.
//
//   id, players      its name for the platform, and how few and how many can play: { min, max }. No two games need be alike here
//   start            ({ playerIds, config, rng, … }) → state     a new match, dealt and ready
//   turn             (state) → userId | null                     who has to move now. null: nobody, it goes on by itself
//   moves            (state, userId) → [move]                    everything this player may do now
//   move             (state, userId, move)                       checks the move and carries it out, or throws a PlayError with a
//                                                                sentence for the player and changes nothing
//   step             (state, { rng })                            goes on where nobody has to do anything: after the deal, after a result
//   timeUp           (state, { rng })                            whoever has the turn has run out of time
//   leave            (state, userId)                             somebody is out for good; the others play on, or it is over
//   stop             (state)                                     the host ends it here
//   over             (state) → boolean
//   early            (state) → boolean                           over only because the host stopped it: no ratings change then
//   winners          (state) → [userId]                          can be several, or nobody
//   results          (state) → [{ userId, rank, score, stats, gone }]   once it is over. rank 1 is first, equal ranks share a place,
//                                                                null: nobody won. `gone`: they left before the end
//   view             (state, userId) → what this player may see
//
// The rest is the same for every game and lives in platform/: rooms, clocks, saving (rooms.js), people who are missing
// (absence.js), and what follows from a result: numbers, ratings, places (gameStore.js, rating.js).
const DOES = ['start', 'turn', 'moves', 'move', 'step', 'timeUp', 'leave', 'stop', 'over', 'early', 'winners', 'results', 'view'];

/** Checks when the server starts that a game can do all of it. */
export function register(play) {
  const missing = DOES.filter((name) => typeof play?.[name] !== 'function');
  if (!/^[a-z][a-z-]+$/.test(play?.id ?? '')) missing.push('id');
  if (!(play?.players?.min >= 2 && play.players.max >= play.players.min)) missing.push('players');
  if (missing.length) throw new Error(`The game ${play?.id ?? '(without an id)'} can’t be registered. Missing: ${missing.join(', ')}. See platform/contract.js`);
  return Object.freeze({ ...play });
}

/** A match written down, and read again. */
export const save = (state) => JSON.stringify(state);
export const load = (text) => JSON.parse(text);

/** Why this move isn't allowed, or null if it is. Tried on a copy, so nothing changes. */
export function refusal(play, state, userId, move) {
  try {
    play.move(structuredClone(state), userId, move);
    return null;
  } catch (e) {
    if (!e.expose) throw e; // not a rule, but a mistake in the game
    return e.message;
  }
}
