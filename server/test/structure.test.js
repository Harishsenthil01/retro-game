// How the server is put together: one program, but of parts that can be taken apart (a modular monolith). These tests keep it that
// way: a part only uses the parts below it, no game knows another one, and every address is written down in docs/api.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from '../src/app.js';

delete process.env.DATABASE_URL;
const SRC = fileURLToPath(new URL('../src/', import.meta.url));

/** The parts, and which others each one may use. app.js and index.js put everything together, so they may use all. */
const PARTS = {
  platform: [],
  game: ['platform'], //                             the rules of Raja Rani
  'games/wwe': ['platform'],
  'games/bingo': ['platform'],
  'games/ace': ['platform'],
  'games/cricket': ['platform', 'games/wwe'], //     the same table with other cards: decided on 24 December 2026
  auth: ['platform', 'google', 'apple', 'firebase', 'sessions'],
  sessions: [], //                                   the phones that are signed in, and their tokens
  google: ['platform'], apple: ['platform'], firebase: [], ice: ['platform'], voiceRelay: [],
  db: ['platform', 'sessions'],
  voice: ['game'], //                                only for the kind of error it throws
  rooms: ['game', 'platform'], //                    the tables of Raja Rani
  chat: ['platform'], //                             knows neither games nor friends: app.js hands it what it may ask
  ranking: ['platform'], //                          lists, results and awards: knows no game, only their ids
  social: ['platform'],
};
const partOf = (file) => {
  const [first, second, third] = relative(SRC, file).split(sep);
  if (first === 'games' && third) return `games/${second}`;
  return second ? first : first.replace(/\.js$/, '');
};
const files = readdirSync(SRC, { recursive: true }).filter((f) => f.endsWith('.js')).map((f) => join(SRC, f));

test('every part only uses the parts it may use, and no game knows another one', () => {
  const wrong = [];
  for (const file of files) {
    const part = partOf(file);
    if (['app', 'index', 'games'].includes(part)) continue;
    if (!PARTS[part]) { wrong.push(`${part}: a new part. Say in this test what it may use.`); continue; }
    for (const [, path] of readFileSync(file, 'utf8').matchAll(/(?:from|import\()\s*'(\.[^']+)'/g)) {
      const other = partOf(join(dirname(file), path));
      if (other !== part && !PARTS[part].includes(other)) wrong.push(`${relative(SRC, file)} uses ${other}`);
    }
  }
  assert.deepEqual(wrong, []);
});

test('every web address and live message is in docs/api (npm run api-docs)', async () => {
  const docs = readFileSync(new URL('../../docs/api/README.md', import.meta.url), 'utf8');
  const { item } = JSON.parse(readFileSync(new URL('../../docs/api/retro-game.postman_collection.json', import.meta.url), 'utf8'));
  const requests = item.flatMap((group) => group.item);
  assert.ok(requests.length > 80);
  for (const r of requests) assert.ok(r.request.description, `${r.name}: say what it is for in server/scripts/api-docs.mjs`);

  const app = await createApp({ clientDir: '/nowhere' });
  const missing = [];
  const walk = (stack) => {
    for (const l of stack) {
      if (l.handle?.stack && !l.route) walk(l.handle.stack);
      if (!l.route || /history$|^\/profile$/.test(l.route.path)) continue; // only app 2.0.0 asks for those
      for (const m of Object.keys(l.route.methods)) if (!requests.some((r) => r.request.method === m.toUpperCase() && r.name.endsWith(l.route.path))) missing.push(`${m.toUpperCase()} ${l.route.path}`);
    }
  };
  walk(app.app.router.stack);
  for (const g of Object.values(app.games)) for (const event of Object.keys(g.events({ id: 1, username: 'x' }))) if (!docs.includes(`\`${event}\``)) missing.push(event);
  await app.close();
  assert.deepEqual(missing, []);
});
