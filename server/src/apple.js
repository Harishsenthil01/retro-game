import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { log } from './platform/log.js';
import { createIdTokens } from './platform/idToken.js';

/**
 * Sign in with Apple, on iPhones and iPads. Apple asks for it in every app that has Google's button (App Review
 * Guidelines, 4.8). The phone shows Apple's own window; the token that comes back is checked in platform/idToken.js. Whoever wants
 * can hide their email there: then Apple gives them an address of its own that passes emails on.
 *
 * It works without any setting, because the only id it needs is that of the app (APPLE_APP_ID, if it ever changes).
 *
 * Whoever deletes their account must also be taken off Apple's list of apps they sign in to. For that Apple wants a
 * key: APPLE_TEAM_ID, APPLE_KEY_ID and APPLE_PRIVATE_KEY (the text of the .p8 file). Without them everything else works.
 */
const APPLE = 'https://appleid.apple.com';
const list = (text) => String(text ?? '').split(',').map((x) => x.trim()).filter(Boolean);
const RELAY = /@privaterelay\.appleid\.com$/;

/** `appIds`, `keyFor(kid)`, `key` and `ask` (a fetch) are given by the tests. */
export function createApple({
  secret, appIds = list(process.env.APPLE_APP_ID || 'com.rajarani.game'), keyFor, ask = fetch,
  key = { team: process.env.APPLE_TEAM_ID, id: process.env.APPLE_KEY_ID, text: process.env.APPLE_PRIVATE_KEY?.replace(/\\n/g, '\n') },
}) {
  const tokens = createIdTokens({ name: 'Apple', secret, audiences: appIds, issuers: APPLE, keys: `${APPLE}/auth/keys`, keyFor });
  const canEnd = !!(key.team && key.id && key.text);

  /** Our own signature, good for five minutes. */
  const signed = () => jwt.sign({}, crypto.createPrivateKey(key.text), { algorithm: 'ES256', keyid: key.id, issuer: key.team, audience: APPLE, subject: appIds[0], expiresIn: 300 });
  const post = async (path, fields) => {
    const res = await ask(`${APPLE}/auth/${path}`, { method: 'POST', body: new URLSearchParams({ client_id: appIds[0], client_secret: signed(), ...fields }), signal: AbortSignal.timeout(8000) });
    const text = await res.text();
    if (!res.ok) throw new Error(`Apple said ${res.status} to ${path}: ${text.match(/"error"\s*:\s*"(\w+)"/)?.[1] ?? ''}`); // never the whole answer: a token can be in it
    return text ? JSON.parse(text) : {};
  };

  return {
    on: appIds.length > 0,
    canEnd,

    /** What the phone needs to open Apple's window. */
    start: () => ({ nonce: tokens.nonce() }),

    /** Who it is: { sub, email, hidden, name, photo, done } or null. `email` can be missing, with an Apple Account of a school or a company. */
    async verify(idToken) {
      const { claims: p, done } = (await tokens.read(idToken)) ?? {};
      if (!p) return null;
      const email = p.email && String(p.email_verified) === 'true' ? String(p.email).toLowerCase() : null;
      return { sub: String(p.sub), email, hidden: !!email && RELAY.test(email), name: null, photo: null, done };
    },

    /** Takes this app off somebody's list at Apple. `code`: what their phone got from Apple's window a moment ago. True if it worked. */
    async end(code) {
      if (!canEnd || !code) return false;
      try {
        const { refresh_token: token } = await post('token', { grant_type: 'authorization_code', code: String(code) });
        await post('revoke', { token, token_type_hint: 'refresh_token' });
        return true;
      } catch (e) {
        log.error('An account is deleted here, but Apple still lists the app for it:', e.message);
        return false;
      }
    },
  };
}
