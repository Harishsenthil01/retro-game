// Writes docs/api/: every web address and every live message of the server, read from the server itself, so that nothing is
// forgotten and nothing is made up. Run it after adding one: npm run api-docs
//
//   retro-game.postman_collection.json   for Postman (Import), or any tool that reads its format (v2.1)
//   README.md                            the same to read, with the live messages
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createApp } from '../src/app.js';

delete process.env.DATABASE_URL; // an empty database in memory, never a real one
const OUT = fileURLToPath(new URL('../../docs/api/', import.meta.url));

/** What an address is for, and an example of what it takes. A new one without a line here is still listed. */
const ABOUT = {
  'GET /api/health': 'Is the server alive?',
  'GET /api/health/ready': 'Is the database there as well? For looking after an update, not for constant checks',
  'POST /api/auth/refresh': ['The next access token, and the next refresh token; the old one is used up', { refreshToken: '' }],
  'POST /api/auth/session': ['For an app that was just updated: its long token becomes a session', { device: 'Pixel 9', app: '2.5.0' }],
  'POST /api/auth/logout': ['Sign out this phone', { refreshToken: '' }],
  'GET /api/me/sessions': 'The phones I am signed in on',
  'POST /api/me/sessions/end': ['Sign one of them out ({ id }), or all others ({ others: true })', { others: true }],
  'GET /api/meta': 'What an app needs to start: games, rules, limits, ways to sign in, versions',
  'POST /api/handover': 'Only between two servers of ours, during an update',
  'POST /api/crash': ['A problem in the app, without a name', { app: '2.4.0', system: 'android 36', screen: '/hub', message: 'Example' }],
  'POST /api/auth/register': ['A new account', { username: 'test_player', password: 'secret12', email: 'test@example.com' }],
  'POST /api/auth/login': ['Sign in with a name or an email', { username: 'test_player', password: 'secret12' }],
  'POST /api/auth/google/start': 'A question that Google’s answer has to contain',
  'POST /api/auth/google': ['Sign in with Google’s answer', { idToken: '' }],
  'POST /api/auth/apple/start': 'A question that Apple’s answer has to contain',
  'POST /api/auth/apple': ['Sign in with Apple’s answer. The name only comes along the first time', { idToken: '', fullName: 'Maya Iyer' }],
  'POST /api/auth/forgot': ['An email with a link for a new password', { email: 'test@example.com', language: 'en' }],
  'POST /api/auth/link': ['What is this link from an email for?', { code: '' }],
  'POST /api/auth/link/use': ['Use it: a new password, or an email that is confirmed', { code: '', username: 'test_player', password: 'secret13' }],
  'GET /api/me': 'My account, my settings and the rooms I am in',
  'PUT /api/me': ['A new name', { username: 'new_name' }],
  'PUT /api/me/preferences': ['Language, sounds and so on', { language: 'ta' }],
  'PUT /api/me/password': ['A new password; every other phone is signed out', { current: 'secret12', password: 'secret13' }],
  'POST /api/me/email': ['Another email', { email: 'test@example.com', language: 'en' }],
  'POST /api/me/google': ['Connect Google', { idToken: '' }],
  'DELETE /api/me/google': 'Disconnect Google',
  'POST /api/me/apple': ['Connect an Apple Account', { idToken: '' }],
  'DELETE /api/me/apple': 'Disconnect the Apple Account',
  'POST /api/me/delete': ['Delete my account for good', { password: 'secret12' }],
  'PUT /api/me/config': 'My rules for Raja Rani',
  'DELETE /api/me/config': 'Back to the usual rules',
  'GET /api/stats': 'My numbers in every game',
  'GET /api/lobby/:code': 'Which game does this room code belong to?',
  'GET /api/voice/ways': 'How my voice finds its way (STUN, TURN)',
  'GET /api/social/': 'My friends, requests, invitations and news',
  'GET /api/social/find': 'Find a player: ?q=name or number',
  'GET /api/social/player/:id': 'Somebody’s profile',
  'POST /api/social/ask/:id': 'Ask to be friends',
  'POST /api/social/answer/:id': ['Answer a request', { yes: true }],
  'DELETE /api/social/friend/:id': 'End a friendship',
  'PUT /api/social/favourite/:id': ['A star for a friend', { on: true }],
  'PUT /api/social/block/:id': ['Block somebody, or not any more', { on: true }],
  'POST /api/social/report/:id': ['Report somebody', { reason: 'name', text: '' }],
  'GET /api/social/reports': 'Reports, for the people in ADMIN_USERS',
  'PUT /api/social/suspend/:id': ['Shut an account out or let it in again, for the people in ADMIN_USERS', { on: true, why: '' }],
  'PUT /api/me/display-name': ['What I want to be called, in any script', { displayName: 'Ravi K' }],
  'GET /api/chat/': 'My conversations: the last message, and how many I haven’t read',
  'GET /api/chat/:id': 'What a friend and I have written, 30 at a time: ?before=the oldest one I have',
  'POST /api/chat/report': ['Report something somebody wrote to me ({ message }) or at my table ({ game, code, no })', { message: 1 }],
  'GET /api/rank/': 'My XP, level, achievements, and rating and numbers in every game',
  'GET /api/rank/:game': 'The ranking list of one game: ?of=friends or all',
  'GET /api/rank/:game/results': 'My last 20 matches in a game',
  'GET /api/rank/:game/last': 'What my newest match did to my rating',
  'PUT /api/social/avatar': ['My picture', { avatar: 'adult-f1' }],
  'PUT /api/social/privacy': ['Who may ask, invite and see me', { asks: 'played', invites: 'friends', online: true, seen: true, ranked: true, writes: 'friends' }],
  'POST /api/wwe/sets': ['A card set of my own', { name: 'My set' }],
  'POST /api/cricket/sets': ['A set of cricketers of my own', { name: 'My set', format: 'ipl' }],
  'POST /api/social/read': 'All news read',
  'POST /api/social/play': ['Make a room and invite friends, by their account numbers', { to: [1], game: 'ace' }],
  'POST /api/social/invite/:id': ['Answer an invitation', { yes: true }],
  'DELETE /api/social/invite/:id': 'Take an invitation back',
  'POST /api/social/link': ['A link into the room I am in', { game: 'ace', code: 'ABC123' }],
  'GET /api/social/link': 'My link that recommends the app',
  'GET /api/social/link/:token': 'What does this link lead to?',
  'POST /api/social/link/:token': 'Follow it into the room',
  'POST /api/social/came': ['I came through a friend’s recommendation', { token: '' }],
  'PUT /api/social/device': ['This phone takes notifications', { token: '', platform: 'android' }],
  'DELETE /api/social/device': ['And not any more', { token: '' }],
  'GET /api/rooms/:code': 'A room of Raja Rani, before coming in',
  'GET /api/rooms/:code/players': 'Who sits there, with their numbers',
  'GET /terms': 'The rules for everybody who plays', 'GET /privacy': 'What the app keeps', 'GET /delete-account': 'Delete an account without the app',
  'GET /auth/action': 'Behind a link from an email', 'GET /auth/done': 'After a new password on Firebase’s page', 'GET /auth/confirmed': 'After confirming an email there',
  'GET /i/:token': 'An invitation into a room', 'GET /get/:token': 'A recommendation of the app', 'GET /wordmark.png': 'The logo',
  'GET /.well-known/assetlinks.json': 'Links belong to the Android app', 'GET /.well-known/apple-app-site-association': 'Links belong to the iPhone app',
};
/** WWE Cards and Cricket Cards have the same kinds of things to manage. */
const KIND = [[/\/formats$/, 'IPL and ODI, and my own sets'], [/\/sets\/:id\/stats/, 'One stat of all cards of my set'], [/\/sets\/:id\/cards$/, 'A new card for my set'], [/\/sets/, 'Card sets: all, one, a new one, change, delete'], [/\/cards\/:id\/photo$/, 'The photo of a card of mine (send the picture itself)'], [/\/cards/, 'Change or delete a card of mine'], [/\/players\/:id\/photo$/, 'The photo of a cricketer (admins; send the picture itself)'], [/\/players/, 'The cricketers; only admins change them'], [/\/photos\/:id$/, 'An uploaded photo'], [/\/rooms\/:code$/, 'A room, before coming in']];
const OLD = ['/history', '/profile', '/ace/stats']; // kept for app 2.0.0
const NAMES = { auth: 'Signing in', me: 'My account', social: 'Friends and invitations', rank: 'Ratings and rankings', chat: 'Messages', wwe: 'WWE Cards', bingo: 'Paper Bingo', ace: 'Ace in Cards', cricket: 'Cricket Cards' };

const app = await createApp({ clientDir: '/nowhere' });
await new Promise((done) => { app.server.listen(0, '127.0.0.1', done); });
const url = `http://127.0.0.1:${app.server.address().port}`;

// Express doesn't keep the beginning of an address, so every beginning is tried: the right one answers.
const found = [];
const walk = (stack, inside) => { for (const l of stack) { if (l.route) for (const m of Object.keys(l.route.methods)) found.push([m.toUpperCase(), l.route.path, inside]); else if (l.handle?.stack) walk(l.handle.stack, l.handle); } };
walk(app.app.router.stack, null);
const { token } = await (await fetch(`${url}/api/auth/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'docs', password: 'secret12', email: 'docs@example.com' }) })).json();
const list = [];
const CLOSED = (await (await fetch(`${url}/api/me`)).text()).split(',"requestId"')[0]; // what the server says to somebody who isn't signed in
for (const [method, path] of found) {
  for (const start of ['', '/wwe', '/bingo', '/ace', '/cricket', '/social', '/rank', '/chat'].map((g) => `/api${g}`).concat('')) {
    const full = start + path;
    if (start === '/api/chat' && !/^\/(:id|report)?$/.test(path)) continue;
    if (start === '/api/rank' && !/^\/(:game.*)?$/.test(path)) continue; // `:game` there answers to any word
    if (list.some((x) => x.method === method && x.path === full)) continue;
    if (full === '/api/me/delete') { list.push({ method, path: full, open: false }); break; } // not tried: it would end the account this is asked with
    const ask = (headers) => fetch(url + full.replace(/:\w+/g, 'x'), { method, redirect: 'manual', headers });
    const res = await ask({ authorization: `Bearer ${token}` });
    const text = await res.text();
    const hidden = ABOUT[`${method} ${full}`]; // only admins hear that it exists
    if ((/^\{"error":"Not found"/.test(text) && !hidden) || (res.status === 404 && /Cannot (GET|POST|PUT|DELETE)/.test(text))) continue;
    list.push({ method, path: full, open: !full.startsWith('/api') || !(await (await ask({})).text()).startsWith(CLOSED) });
  }
}

// The live messages: what the server listens to, read from a connection.
const listens = new Set();
const { io: phone } = await import('socket.io-client');
const socket = phone(url, { auth: { token, app: '9.9.9' }, transports: ['websocket'] });
await new Promise((done) => { socket.on('connect', done); });
for (const s of app.io.sockets.sockets.values()) for (const name of s.eventNames()) if (!['disconnect', 'error', 'disconnecting'].includes(String(name))) listens.add(String(name));
socket.close();

const about = ({ method, path }) => { const a = ABOUT[`${method} ${path}`]; return Array.isArray(a) ? { text: a[0], body: a[1] } : { text: a ?? KIND.find(([like]) => like.test(path))?.[1] ?? '' }; };
const groupOf = (path) => { const [, first, second] = path.split('/'); return first !== 'api' ? 'Web pages' : NAMES[second] ?? 'General'; };
const wanted = list.filter((x) => !OLD.some((o) => x.path === `/api${o}` || x.path.endsWith('/history')));
wanted.sort((a, b) => a.path.localeCompare(b.path) || a.method.localeCompare(b.method));
const groups = {};
for (const x of wanted) (groups[groupOf(x.path)] ??= []).push(x);
const ORDER = ['General', 'Signing in', 'My account', 'Friends and invitations', 'Messages', 'Ratings and rankings', 'Raja Rani', 'WWE Cards', 'Cricket Cards', 'Paper Bingo', 'Ace in Cards', 'Web pages'].filter((g) => groups[g]);

const request = (x) => {
  const { text, body } = about(x);
  const parts = x.path.split('/').slice(1);
  return {
    name: `${x.method} ${x.path}`,
    request: {
      method: x.method, description: text, ...(x.open && { auth: { type: 'noauth' } }),
      header: x.method === 'GET' ? [] : [{ key: 'Content-Type', value: 'application/json' }],
      url: { raw: `{{server}}${x.path}`, host: ['{{server}}'], path: parts, variable: parts.filter((p) => p.startsWith(':')).map((p) => ({ key: p.slice(1), value: '' })) },
      ...(x.method !== 'GET' && { body: { mode: 'raw', raw: JSON.stringify(body ?? {}, null, 2), options: { raw: { language: 'json' } } } }),
    },
    // Signing in keeps the token for every other request.
    ...(/^\/api\/auth\/(login|register)$/.test(x.path) && { event: [{ listen: 'test', script: { type: 'text/javascript', exec: ["pm.test('signed in', () => pm.expect(pm.response.code).to.be.oneOf([200, 201]));", "pm.collectionVariables.set('token', pm.response.json().token);"] } }] }),
  };
};
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(`${OUT}retro-game.postman_collection.json`, `${JSON.stringify({
  info: { name: 'Retro Game', description: 'Made by server/scripts/api-docs.mjs from the server itself. Sign in first: the token is then used everywhere. Use a server of your own (npm run dev), not the one people play on.', schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json' },
  auth: { type: 'bearer', bearer: [{ key: 'token', value: '{{token}}', type: 'string' }] },
  variable: [{ key: 'server', value: 'http://localhost:4000' }, { key: 'token', value: '' }],
  item: ORDER.map((name) => ({ name, item: groups[name].map(request) })),
}, null, 2)}\n`);

const table = (rows) => rows.map((x) => `| ${x.method} | \`${x.path}\` | ${x.open ? 'no' : 'yes'} | ${about(x).text} |`).join('\n');
const live = {};
for (const name of [...listens].sort()) { const [first] = name.split(':'); (live[{ room: 'Raja Rani', game: 'Raja Rani', voice: 'Raja Rani' }[first] ?? NAMES[first] ?? 'Every game'] ??= []).push(name); }
fs.writeFileSync(`${OUT}README.md`, `# The server's addresses and messages

Written by \`npm run api-docs\` from the server itself. Don't change this file by hand.

**With Postman:** *Import* → \`retro-game.postman_collection.json\`. Start a server of your own (\`npm run dev\`), send *POST /api/auth/register* or *login* once, and every other request is signed in. Don't try things out on the server people play on.

Answers are JSON. A mistake comes back as \`{ "error": "a sentence for the player" }\` and a \`code\` for the app (\`invalid\`, \`not_allowed\`, \`unauthenticated\`, \`session_over\`, \`forbidden\`, \`not_found\`, \`conflict\`, \`gone\`, \`too_large\`, \`too_many_requests\`, \`unavailable\`, \`server_error\`, \`weak_password\`), with 400, 401 (sign in again), 403, 404, 409, 410, 413, 429 (too often), 500 or 503 (starting, or closed for repairs). \`requestId\` is the number of the request in the server's log.

${ORDER.map((name) => `## ${name}\n\n| | Address | Signed in | |\n|---|---|---|---|\n${table(groups[name])}`).join('\n\n')}

## Live messages (Socket.IO)

Connect with \`{ auth: { token, app: '2.4.0' } }\`. Every message is answered with \`{ ok: true, … }\` or \`{ ok: false, error }\`. After every change the server sends each player their own view: \`room:state\` for Raja Rani, \`<game>:state\` for the others. Voices don't go through Socket.IO.

| | The server listens to |
|---|---|
${Object.entries(live).sort().map(([name, all]) => `| ${name} | ${all.map((e) => `\`${e}\``).join(', ')} |`).join('\n')}
`);
const silent = wanted.filter((x) => !about(x).text);
console.log(`${wanted.length} addresses, ${listens.size} live messages → docs/api/`);
if (silent.length) console.log('without a description:', silent.map((x) => `${x.method} ${x.path}`).join(', '));
await app.close();
process.exit();
