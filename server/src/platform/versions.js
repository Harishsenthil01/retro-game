// What the server says about the app: how old it may be, whether there is a newer one, where to get it, and whether the server
// is closed for repairs. Three settings on the host; a change starts the server again, and every app hears it when it opens.
//
//   APP_LEAST     2.4.0   Older apps can't play online any more, and are asked to update. Matches that are running go on.
//   APP_NEWEST    2.5.0   Whoever has an older one sees that there is a new one, and may go on.
//   MAINTENANCE   1       Closed: nobody gets in, and every match waits in the database (for up to 24 hours).
//
// Games on one phone and against the computer need no server, so they always work. The addresses are the ones that
// invitations use too: PLAY_STORE_URL or APK_URL, and APP_STORE_URL.
import { log } from './log.js';

const parts = (version) => /^\d+(\.\d+)*$/.test(String(version ?? '')) ? String(version).split('.').map(Number) : null;

/** Is version `a` older than `b`? An app that doesn't say its version is from before 2.3.0. */
export function older(a, b) {
  const least = parts(b);
  if (!least) return false;
  const mine = parts(a) ?? [0];
  for (let i = 0; i < Math.max(mine.length, least.length); i++) if ((mine[i] ?? 0) !== (least[i] ?? 0)) return (mine[i] ?? 0) < (least[i] ?? 0);
  return false;
}

export function createVersions(env = process.env) {
  const known = (version) => (parts(version?.trim()) ? version.trim() : null);
  const least = known(env.APP_LEAST);
  const closed = /^(1|true|yes|on)$/i.test(env.MAINTENANCE?.trim() ?? '');
  for (const name of ['APP_LEAST', 'APP_NEWEST']) if (env[name] && !known(env[name])) log.warn(`${name} is not a version like 2.4.0, so it does nothing.`);
  return {
    closed,
    tooOld: (version) => Boolean(least) && older(version, least),
    /** For the app, with everything else it asks for when it starts (/api/meta). */
    meta: { least, newest: known(env.APP_NEWEST), closed, get: { android: env.PLAY_STORE_URL || env.APK_URL || null, ios: env.APP_STORE_URL || null } },
  };
}
