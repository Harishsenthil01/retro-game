// What somebody gets for playing, whichever game it is: experience (XP), a level, and achievements. None of it says how good they
// are at a game, and none of it changes a rating: every game has its own for that (platform/rating.js).
//
// XP is worked out from the numbers that are kept anyway, so it can't be collected twice, and whoever has played for a long time
// had it from the first day.
export const XP = { match: 20, win: 30, draw: 10 };
const sum = (games, key) => games.reduce((n, g) => n + (g[key] ?? 0), 0);
const best = (games, key) => Math.max(0, ...games.map((g) => g[key] ?? 0));

/** `games`: their row of every game, { game, played, wins, draws, … } */
export const xpOf = (games) => XP.match * sum(games, 'played') + XP.win * sum(games, 'wins') + XP.draw * sum(games, 'draws');

/** Level 2 needs 100 XP, and every level 100 more than the one before it: 100, 300, 600, 1,000 … */
const from = (level) => 50 * level * (level - 1);
export function levelOf(xp) {
  let level = 1;
  while (xp >= from(level + 1)) level++;
  return { level, from: from(level), next: from(level + 1) };
}

/** `have` (games, all): how far they are, out of `need`. `all`: how many games there are on Retro Game. */
export const ACHIEVEMENTS = [
  { id: 'first_match', need: 1, have: (g) => sum(g, 'played') },
  { id: 'matches_25', need: 25, have: (g) => sum(g, 'played') },
  { id: 'matches_100', need: 100, have: (g) => sum(g, 'played') },
  { id: 'first_win', need: 1, have: (g) => sum(g, 'wins') },
  { id: 'wins_10', need: 10, have: (g) => sum(g, 'wins') },
  { id: 'wins_50', need: 50, have: (g) => sum(g, 'wins') },
  { id: 'all_games', need: null, have: (g) => g.filter((x) => x.played > 0).length },
  { id: 'all_wins', need: null, have: (g) => g.filter((x) => x.wins > 0).length },
  { id: 'streak_3', need: 3, have: (g) => best(g, 'best_streak') },
  { id: 'big_table', need: 1, have: () => 0 }, // won against four others or more: only the match itself can say it
  { id: 'rating_1300', need: 1300, have: (g) => best(g, 'peak') },
  { id: 'rating_1500', need: 1500, have: (g) => best(g, 'peak') },
];

/** Which ones these numbers are enough for. `match`: the one that has just ended, { of, outcome }. */
export function earned(games, all, match) {
  return ACHIEVEMENTS.filter((a) => a.have(games) >= (a.need ?? all) || (a.id === 'big_table' && match?.outcome === 'win' && match.of >= 5)).map((a) => a.id);
}
