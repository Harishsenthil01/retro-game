/**
 * How the app is put together. Nothing is changed here, except for a version without some games (src/games/registry.js):
 *
 *   EXPO_PUBLIC_LEAVE_OUT=wwe,cricket
 *
 * Their screens then lead to the dashboard, and their posters, names, pictures and tunes don't get into the app at all. An app store
 * doesn't want hidden games, and pictures of real people without their permission would still be handed out with the app.
 */
const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
const out = (process.env.EXPO_PUBLIC_LEAVE_OUT ?? '').split(',').map((x) => x.trim()).filter(Boolean);

if (out.length) {
  const at = (...p) => path.join(__dirname, ...p) + (p.at(-1).includes('.') ? '' : path.sep);
  const screens = out.map((id) => at('src', 'app', '(app)', id));
  const games = out.map((id) => at('src', 'games', id));
  const pictures = out.flatMap((id) => [at('assets', 'names', `${id}.png`)]);
  const tunes = out.map((id) => at('assets', 'sound', `tune-${id}.m4a`));
  const file = (...p) => ({ type: 'sourceFile', filePath: path.join(__dirname, ...p) });
  const asset = (...p) => ({ type: 'assetFiles', filePaths: [path.join(__dirname, ...p)] });
  const inside = (folders, name) => folders.some((f) => name.startsWith(f));

  config.resolver.resolveRequest = (context, name, platform) => {
    const found = context.resolveRequest(context, name, platform);
    const where = found.filePath ?? found.filePaths?.[0] ?? '';
    if (inside(screens, where)) return file('src', 'platform', 'missing', 'LeftOut.js');
    if (inside(games, where) && !inside(games, context.originModulePath)) return file('src', 'platform', 'missing', 'nothing.js');
    if (pictures.includes(where)) return asset('assets', 'notify.png');
    if (tunes.includes(where)) return asset('assets', 'sound', 'tune-ace.m4a');
    return found;
  };
}

module.exports = config;
