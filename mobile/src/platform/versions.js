/** Is version `a` older than `b`? The same rule as on the server (server/src/platform/versions.js). */
export function older(a, b) {
  const [mine, other] = [a, b].map((v) => (/^\d+(\.\d+)*$/.test(String(v ?? '')) ? String(v).split('.').map(Number) : null));
  if (!mine || !other) return false; // not sure: never lock somebody out
  for (let i = 0; i < Math.max(mine.length, other.length); i++) if ((mine[i] ?? 0) !== (other[i] ?? 0)) return (mine[i] ?? 0) < (other[i] ?? 0);
  return false;
}

/** What to tell the player: 'closed' (repairs), 'must' (this app is too old to play online), 'may' (there is a newer one), or null. */
export function verdict(app, mine) {
  if (!app) return null; // no internet, or a server from before this was there
  if (app.closed) return 'closed';
  if (older(mine, app.least)) return 'must';
  return older(mine, app.newest) ? 'may' : null;
}
