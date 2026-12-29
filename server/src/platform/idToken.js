import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { log } from './log.js';

/**
 * The tokens Google (google.js) and Apple (apple.js) sign for somebody who has picked their account in the phone's own window.
 * They are checked here, never on the phone: the signature, that it was made for this app, that it is fresh, and that it
 * answers a question this server has asked (the nonce), once.
 */
const FRESH = 10 * 60_000; // how long somebody can take in that window

/** Somebody's public keys, fetched when needed and kept for as long as they say. */
function publicKeys(name, address) {
  let kept = { until: 0, keys: [] };
  return async (kid) => {
    if (Date.now() > kept.until || !kept.keys.some((k) => k.kid === kid)) {
      const res = await fetch(address, { signal: AbortSignal.timeout(8000) });
      if (!res.ok) throw new Error(`${name}'s keys: ${res.status}`);
      const seconds = Number(res.headers.get('cache-control')?.match(/max-age=(\d+)/)?.[1]) || 3600;
      kept = { until: Date.now() + seconds * 1000, keys: (await res.json()).keys };
    }
    return kept.keys.find((k) => k.kid === kid) ?? null;
  };
}

/** `name`: 'Google' or 'Apple'. `audiences`: the ids of this app there. `keyFor(kid)` is given by the tests. */
export function createIdTokens({ name, secret, audiences, issuers, keys, keyFor = publicKeys(name, keys) }) {
  const seal = (text) => crypto.createHmac('sha256', secret).update(`${name.toLowerCase()}:${text}`).digest('base64url');
  const used = new Map(); // nonces that have done their work → when they can be forgotten

  return {
    /** A question for the window. It is sealed, so it still counts after the server has restarted. */
    nonce() {
      const text = `${Date.now() + FRESH}.${crypto.randomBytes(16).toString('base64url')}`;
      return `${text}.${seal(text)}`;
    },

    /** What is in the token: { claims, done } or null. Call done() once the token has been used. */
    async read(idToken) {
      try {
        const { kid } = jwt.decode(idToken, { complete: true }).header;
        const key = await keyFor(kid);
        if (!key) return null;
        const claims = jwt.verify(idToken, crypto.createPublicKey({ key, format: 'jwk' }), { algorithms: ['RS256'], audience: audiences, issuer: issuers });
        const nonce = String(claims.nonce ?? '');
        const [until, random, sealed] = nonce.split('.');
        const right = Buffer.from(seal(`${until}.${random}`));
        const given = Buffer.from(sealed ?? '');
        if (right.length !== given.length || !crypto.timingSafeEqual(right, given) || Number(until) < Date.now() || used.has(nonce)) return null;
        if (!claims.sub) return null;
        return {
          claims,
          done() {
            for (const [n, t] of used) if (t < Date.now()) used.delete(n);
            used.set(nonce, Number(until));
          },
        };
      } catch (e) {
        if (!(e instanceof jwt.JsonWebTokenError) && !(e instanceof TypeError)) log.error(`${name} sign-in check failed:`, e.message);
        return null;
      }
    },
  };
}
