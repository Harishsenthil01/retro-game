// Only the two mistakes that stop the app on somebody's phone: a name that doesn't exist, and a hook that isn't always called
// (then turning the phone is enough for a crash). `npm run check`, and with every upload to GitHub. All other advice: `npm run lint`.
const expoConfig = require('eslint-config-expo/flat');

module.exports = [
  { ignores: ['dist/*', 'android/*', 'ios/*'] },
  ...[expoConfig].flat(2).map((part) => (part.rules ? { ...part, rules: {} } : part)),
  { files: ['src/**/*.js'], linterOptions: { reportUnusedDisableDirectives: 'off' }, rules: { 'no-undef': 'error', 'react-hooks/rules-of-hooks': 'error' } },
];
