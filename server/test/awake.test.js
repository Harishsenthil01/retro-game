import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resting, stayAwake } from '../src/platform/awake.js';

const india = (time) => Date.parse(`2026-12-27T${time}:00+05:30`);

test('it rests from 3 to 6 at night in India, and at no other time', () => {
  for (const [time, rests] of [['02:59', false], ['03:00', true], ['05:59', true], ['06:00', false], ['13:00', false], ['23:30', false]]) assert.equal(resting('3-6', india(time)), rests, time);
  for (const [time, rests] of [['22:59', false], ['23:00', true], ['04:59', true], ['05:00', false]]) assert.equal(resting('23-5', india(time)), rests, `across midnight, ${time}`);
  for (const never of ['', undefined, 'never', '3']) assert.equal(resting(never, india('04:00')), false);
});

test('a month with 31 days stays well below the free hours that all services share', () => {
  let hours = 0;
  for (let h = 0; h < 31 * 24; h++) if (!resting('3-6', india('00:00') + h * 3600_000)) hours++;
  assert.equal(hours, 651);
});

test('it visits its own public address, not at night, and an answer that fails does no harm', async () => {
  const seen = [];
  let time = india('20:00');
  const stop = stayAwake({ url: 'https://game.example', hours: '3-6', every: 4, now: () => time, visit: (url) => { seen.push(url); return Promise.reject(new Error('no answer')); } });
  await new Promise((r) => setTimeout(r, 60));
  assert.ok(seen.length >= 2 && seen.every((u) => u === 'https://game.example/api/health'));
  time = india('04:00');
  await new Promise((r) => setTimeout(r, 10));
  const n = seen.length;
  await new Promise((r) => setTimeout(r, 40));
  assert.equal(seen.length, n, 'at night it lets the server sleep');
  stop();
});

test('on any other computer nothing happens', async () => {
  let n = 0;
  stayAwake({ url: undefined, every: 2, visit: async () => { n++; } })();
  stayAwake({ url: '', every: 2, visit: async () => { n++; } });
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(n, 0);
});
