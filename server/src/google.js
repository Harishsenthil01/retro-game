import { createIdTokens } from './platform/idToken.js';

/**
 * Google sign-in. The phone shows Google's own window; what comes back is a token that Google has signed, and
 * platform/idToken.js checks it. Google must also have verified the email in it. No Google password ever comes near this app.
 *
 * It is switched on with GOOGLE_CLIENT_ID, the id of the "Web application" client in the Google Cloud console
 * (several ids: with commas between them). The phone app gets the id from here, so it doesn't have to be built again.
 */

/** `clientIds` and `keyFor(kid)` are given by the tests. */
export function createGoogle({ secret, clientIds = (process.env.GOOGLE_CLIENT_ID ?? '').split(',').map((x) => x.trim()).filter(Boolean), keyFor }) {
  const tokens = createIdTokens({
    name: 'Google', secret, audiences: clientIds, keyFor,
    issuers: ['https://accounts.google.com', 'accounts.google.com'], keys: 'https://www.googleapis.com/oauth2/v3/certs',
  });
  return {
    on: clientIds.length > 0,

    /** What the phone needs to open Google's window. */
    start: () => ({ clientId: clientIds[0], nonce: tokens.nonce() }),

    /** Who it is: { sub, email, name, photo, done } or null. */
    async verify(idToken) {
      const { claims: p, done } = (await tokens.read(idToken)) ?? {};
      if (!p?.email || p.email_verified !== true) return null;
      return {
        sub: String(p.sub),
        email: String(p.email).toLowerCase(),
        name: String(p.name ?? p.given_name ?? '').slice(0, 80) || null,
        photo: /^https:\/\/[\w.-]+\.googleusercontent\.com\//.test(p.picture ?? '') ? p.picture.slice(0, 400) : null,
        done,
      };
    },
  };
}
