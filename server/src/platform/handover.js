// One server after the other.
//
// The rooms live in the memory of one server. When a new version is put online, the host starts the new server while the old
// one still has everybody's matches, for about a minute. Each of them having its own idea of a match would throw people back
// or lose their room. So the new one asks the old one to hand over before it reads the rooms: the old one saves every match as
// it is at that moment and takes nobody any more, and the phones connect to the new one by themselves.
//
// `server:open` in the database says which server is the one in charge. It is gone after a proper end (also when a free
// server falls asleep), so that nobody is asked who isn't there.
import crypto from 'node:crypto';

const FLAG = 'server:open';
const FRESH = 60_000; // so old may a request to hand over be
const COMES_BACK = 180_000; // the new server hasn't replaced the old one after so long: it must have failed

export function createHandover({ store, seal, stop, goOn, url = process.env.RENDER_EXTERNAL_URL, ask = fetch, now = Date.now, comesBack = COMES_BACK }) {
  const id = crypto.randomUUID();
  const sign = (who, at) => seal(`handover:${who}:${at}`);
  let given = false; // another server has the matches now
  let timer = null;

  return {
    id,
    get given() { return given; },

    /** Before the rooms are read: the server before this one saves them and lets go. */
    async take() {
      const other = await store.getMeta(FLAG);
      if (other && other !== id && url) {
        const at = now();
        await ask(`${url}/api/handover`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ id, at, seal: sign(id, at) }),
          signal: AbortSignal.timeout(6000),
        }).catch(() => {}); // it isn't there any more, or is an older version: then what was saved last counts
      }
      await store.setMeta(FLAG, id);
    },

    /** A new server asks for the matches. False if it isn't one of ours. */
    async give({ id: who, at, seal: theirs } = {}) {
      if (typeof who !== 'string' || typeof theirs !== 'string' || who === id || !(Math.abs(now() - at) < FRESH)) return false;
      const right = Buffer.from(sign(who, at));
      const got = Buffer.from(theirs);
      if (right.length !== got.length || !crypto.timingSafeEqual(right, got)) return false;
      if (!given) {
        given = true;
        await stop();
        timer = setTimeout(async () => {
          given = false;
          await store.setMeta(FLAG, id);
          await goOn();
        }, comesBack);
        timer.unref();
      }
      return true;
    },

    /** The end of this server. The matches are only saved if they are still ours: a newer server may be ahead by now. True if they were. */
    async end() {
      clearTimeout(timer);
      if (given || (await store.getMeta(FLAG)) !== id) return false;
      await stop();
      await store.dropMeta(FLAG);
      return true;
    },
  };
}
