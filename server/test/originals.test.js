// The 150 original WWE cards are fixed. This fails if a name, number or photo among them changes.
// New cards go after them, so they don't affect it. (There were 200 until the user cut them down on 27 December 2026.)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { BUILT_IN } from '../src/games/wwe/superstars.js';

const first = BUILT_IN.cards.slice(0, 150);
const photos = fileURLToPath(new URL('../../mobile/assets/wrestlers/', import.meta.url));
const print = (parts) => parts.reduce((hash, part) => hash.update(part), createHash('sha256')).digest('hex');

test('the 150 original cards are as they were made', () => {
  assert.equal(print([JSON.stringify([BUILT_IN.attributes, first])]), 'cd9adb24a932971102aef18c21920d869261398e530adeaf2ee8ab42abda7063');
});

test('every card has a number, a name and a photo of its own', () => {
  for (const pick of [(c) => c.no, (c) => c.name, (c) => c.art.stock]) assert.equal(new Set(BUILT_IN.cards.map(pick)).size, BUILT_IN.cards.length);
});

test('every photo has a card, and every card says who took its photo and under which licence', { skip: !existsSync(photos) && 'mobile app not present' }, () => {
  const source = readFileSync(fileURLToPath(new URL('../../mobile/src/games/wwe/photos.js', import.meta.url)), 'utf8');
  const stocks = BUILT_IN.cards.map((c) => c.art.stock).sort();
  assert.deepEqual(readdirSync(photos).filter((f) => f.endsWith('.jpg')).map((f) => f.slice(0, -4)).sort(), stocks);
  assert.deepEqual([...source.matchAll(/^ {2}'?([\w-]+)'?: require\(/gm)].map((m) => m[1]).sort(), stocks);
  const credits = [...source.matchAll(/^ {2}\{ id: '([^']+)', name: .+?, artist: (?:'.+?'|".+?"), licence: '([^']+)'.* page: ['"]https:\/\/commons\.wikimedia\.org\/wiki\/File:/gm)];
  assert.deepEqual(credits.map((m) => m[1]).sort(), stocks);
  // Only licences that allow an app that is sold, and the changes made for the cards.
  for (const [, id, licence] of credits) assert.match(licence, /^(CC0|CC BY(-SA)? \d\.\d|Public domain)$/, id);
});

test('their photos are as they were made', { skip: !existsSync(photos) && 'mobile app not present' }, () => {
  assert.equal(print(first.map((c) => readFileSync(`${photos}${c.art.stock}.jpg`))), 'd9cebc8a68df16c9f0cf06f61dc1e22d43986c6666fbb565f7ac8496fc138b51');
});
