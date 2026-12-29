// Voices that go over the server use its internet, and a host gives only so much of it: Render's free plan 5 GB a month
// (December 2026). Beyond that Render stops every free service of the account until the next month, the whole game too. So
// voices have an allowance of their own. When it is used up, phones that can reach each other directly still talk, the
// others don't, and everybody can go on playing.
//
//   VOICE_GB   gigabytes a month for voices over the server. On Render 3 unless it is set, anywhere else no limit.
import { log } from './log.js';

const GB = 1e9;

export function createAllowance({ store, gb = process.env.VOICE_GB ?? (process.env.RENDER ? '3' : ''), now = Date.now }) {
  const most = Number(gb) > 0 ? Number(gb) * GB : Infinity;
  const monthOf = (t) => new Date(t).toISOString().slice(0, 7);
  let month = monthOf(now());
  let used = 0;
  let saved = 0;
  let checked = now();
  let told = false;
  const key = () => `voice:${month}`;

  return {
    most,
    get used() { return used; },
    async load() {
      used = saved = Number(await store.getMeta(key())) || 0;
    },
    /** So many bytes are about to go out. False when there is nothing left. */
    spend(bytes) {
      const t = now();
      if (t - checked > 60_000) {
        checked = t;
        if (monthOf(t) !== month) {
          month = monthOf(t);
          used = saved = 0;
          told = false;
        }
      }
      if (used >= most) {
        if (!told) log.warn(`Voices have used their ${gb} GB for ${month}. Until next month they only go directly from phone to phone (VOICE_GB changes that).`);
        told = true;
        return false;
      }
      used += bytes;
      return true;
    },
    async save() {
      if (used === saved) return;
      saved = used;
      await store.setMeta(key(), String(Math.round(used)));
    },
  };
}
