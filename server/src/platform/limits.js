// How much one phone, or one address, may ask of the server. Far above what playing needs, even eight players who all connect
// their voices at once: it only stops a broken or a bad phone from using up what belongs to everybody.

/** `burst` at once, then `each` a second. Gives back a function that says whether one more is all right. */
export function bucket({ burst, each, now = Date.now }) {
  let left = burst;
  let at = now();
  return () => {
    const t = now();
    left = Math.min(burst, left + (Math.max(0, t - at) / 1000) * each); // a clock can also be set back
    at = t;
    if (left < 1) return false;
    left -= 1;
    return true;
  };
}

/** So many requests from one address in a minute. Whole offices and mobile networks can share an address, so it is a lot. */
export function perMinute(most, now = Date.now) {
  let minute = 0;
  let seen = new Map();
  return (key) => {
    const m = Math.floor(now() / 60_000);
    if (m !== minute) [minute, seen] = [m, new Map()];
    const n = (seen.get(key) ?? 0) + 1;
    seen.set(key, n);
    return n <= most;
  };
}

/** Whose request is it? Render's visitors all come through Cloudflare, which writes down the real address and lets nobody fake it. */
export const addressOf = (req) => (process.env.RENDER && req.headers['cf-connecting-ip']) || req.ip;
