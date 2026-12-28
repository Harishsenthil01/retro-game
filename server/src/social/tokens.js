// Invitation links. What is in them can't be read or changed by anybody: the server locks it with a key of its own, so a link
// gives away neither the room's code nor who made it, and nobody can make one up. Nothing has to be stored for them either.
import crypto from 'node:crypto';

const DAY = 86_400;
export const LINK_LASTS = DAY; // seconds; a room rarely lives longer

/** `secret`: text that only this server and the ones after it know. */
export function createTokens(secret, now = Date.now) {
  const key = crypto.createHash('sha256').update(`invitations:${secret}`).digest();
  const seal = (parts) => {
    const iv = crypto.randomBytes(12);
    const c = crypto.createCipheriv('aes-256-gcm', key, iv);
    return Buffer.concat([iv, c.update(JSON.stringify(parts)), c.final(), c.getAuthTag()]).toString('base64url');
  };
  const open = (token) => {
    try {
      const b = Buffer.from(String(token), 'base64url');
      if (b.length < 30 || b.length > 300) return null;
      const d = crypto.createDecipheriv('aes-256-gcm', key, b.subarray(0, 12));
      d.setAuthTag(b.subarray(-16));
      return JSON.parse(Buffer.concat([d.update(b.subarray(12, -16)), d.final()]).toString());
    } catch {
      return null; // not one of ours
    }
  };
  return {
    room: (game, code, from) => seal(['r', game, code, from, Math.floor(now() / 1000) + LINK_LASTS]),
    app: (from) => seal(['a', from]),
    /** { kind: 'room', game, code, from, over } or { kind: 'app', from }, or null. */
    read(token) {
      const p = open(token);
      if (p?.[0] === 'r') return { kind: 'room', game: p[1], code: p[2], from: p[3], over: p[4] * 1000 < now() };
      return p?.[0] === 'a' ? { kind: 'app', from: p[1] } : null;
    },
  };
}

// Everybody's own number, to be found by without spelling a name: "RG 482 0913". It is worked out from the account's id in both
// directions, so there can't be two the same, and it doesn't tell how many accounts there are.
const PRIME = 9_999_991, STEP = 7_654_321;
let back = 1n;
for (let e = BigInt(PRIME - 2), b = BigInt(STEP); e > 0n; e >>= 1n) { // the inverse of STEP
  if (e & 1n) back = (back * b) % BigInt(PRIME);
  b = (b * b) % BigInt(PRIME);
}
export const numberOf = (id) => String(Number((BigInt(id) * BigInt(STEP)) % BigInt(PRIME))).padStart(7, '0');
export function idOf(number) {
  const digits = String(number).replace(/^\s*rg/i, '').replace(/[\s-]/g, '');
  return /^\d{7}$/.test(digits) ? Number((BigInt(digits) * back) % BigInt(PRIME)) : null;
}
