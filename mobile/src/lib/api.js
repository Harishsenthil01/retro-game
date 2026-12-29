import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { secure } from './storage';
import { isLanAddress } from './discover';
import { said, tr } from '../platform/language';

// What proves who is signed in (server/src/sessions.js). The access token is good for a quarter of an hour and only lives in memory.
// The refresh token gets the next one; it is good once, and lies in the phone's secure keystore. An account that was signed in with
// an app before 2.5.0, or on an older server, has one long token instead, which is changed for a session as soon as possible.
const SERVER_KEY = 'rr_server';
const LONG_KEY = 'rr_token';
const REFRESH_KEY = 'retro.refresh';
// Where the online game server lives. A release build gets it at build time
// (EXPO_PUBLIC_SERVER_URL=https://your-server … npm run apk); no computer or Wi-Fi address is built in.
// Players can still enter an address on the sign-in screen. Empty = online play isn't set up.
const builtIn = process.env.EXPO_PUBLIC_SERVER_URL || Constants.expoConfig?.extra?.serverUrl || '';
let serverUrl = builtIn || (Platform.OS === 'web' && __DEV__ ? 'http://localhost:4000' : '');
/** The address and its settings only show in builds made without a server (for developers). */
export const showServer = !builtIn;
let token = null; // the access token, or the long one
let until = Infinity; // when it runs out
let refreshToken = null;
let renewing = null;

export const normalizeServer = (u) => {
  let s = String(u || '').trim().replace(/\/+$/, '');
  if (s && !/^https?:\/\//i.test(s)) s = `http://${s}`;
  return s;
};

/** Read once, whoever asks first: a second look could bring back a refresh token that has been used meanwhile. */
let loaded = null;
export const loadSession = () => (loaded ??= readSession());
async function readSession() {
  const [long, refresh, s] = await Promise.all([secure.get(LONG_KEY), secure.get(REFRESH_KEY), secure.get(SERVER_KEY)]);
  refreshToken = refresh;
  token = refresh ? null : long;
  until = refresh ? 0 : Infinity;
  // With a built-in server there is no address setting, so drop one saved by an earlier version.
  if (s && !builtIn) serverUrl = s;
  else if (s) await secure.del(SERVER_KEY);
  return { signedIn: hasSession(), serverUrl };
}
export const getToken = () => token;
/** Is somebody signed in on this phone? Whether the server still agrees shows with the next request. */
export const hasSession = () => Boolean(token || refreshToken);
/** Does this phone have a session of its own at the server? Not with an older server. */
export const hasShortTokens = () => Boolean(refreshToken);
/** What this phone tells the server about itself when it signs in, for the list of signed-in phones. */
export const thisPhone = () => ({ session: 1, device: Platform.select({ web: 'Web browser', default: Constants.deviceName || (Platform.OS === 'ios' ? 'iPhone' : 'Android phone') }), app: Constants.expoConfig?.version ?? '' });

/** Signed in, renewed or changed: `{ token, refreshToken, expiresIn }`. What isn't in it stays. Kept on the phone before it is used. */
export async function setSession(given) {
  if (!given) {
    token = refreshToken = null;
    until = Infinity;
    await Promise.all([secure.del(LONG_KEY), secure.del(REFRESH_KEY)]);
    return;
  }
  if (given.refreshToken) {
    await secure.set(REFRESH_KEY, given.refreshToken);
    refreshToken = given.refreshToken;
    await secure.del(LONG_KEY);
  } else if (!refreshToken) await secure.set(LONG_KEY, given.token);
  token = given.token;
  until = given.expiresIn ? Date.now() + given.expiresIn * 1000 : refreshToken ? 0 : Infinity;
}

/** The next access token. However many ask at the same moment, the refresh token is used once. */
function renew() {
  renewing ??= (async () => {
    try {
      for (let again = 0; ; again++) {
        try {
          await setSession(await ask('/auth/refresh', { method: 'POST', body: { ...thisPhone(), refreshToken }, bare: true }));
          return token;
        } catch (e) {
          if (e.data?.code !== 'busy' || again > 2) throw e;
          await new Promise((done) => { setTimeout(done, 300); });
        }
      }
    } finally {
      renewing = null;
    }
  })();
  return renewing;
}
/** A token that is still good for a while. Without internet it throws, like any other request. */
export async function freshToken() {
  if (!refreshToken || (token && Date.now() < until - 30_000)) return token;
  return renew();
}
/** The app was updated, or its server: the long token becomes a session. Nothing happens if the server doesn't know them. */
export async function changeLongToken() {
  if (refreshToken || !token) return;
  const given = await ask('/auth/session', { method: 'POST', body: thisPhone() }).catch(() => null);
  if (given) await setSession(given);
}
/** Signing out: the server ends the session. It isn't waited for; without internet it runs out by itself. */
export function endSession() {
  if (refreshToken) ask('/auth/logout', { method: 'POST', body: { refreshToken }, bare: true }).catch(() => {});
}
export const getServer = () => serverUrl;
export async function setServer(u) {
  serverUrl = normalizeServer(u);
  await secure.set(SERVER_KEY, serverUrl);
}

export class ApiError extends Error {
  /** `data`: everything the server said, for screens that go on from an error. */
  constructor(status, message, data = {}) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

/** `raw: { bytes, type }` sends a file (a photo) as it is instead of JSON. */
export async function api(path, options = {}) {
  if (!serverUrl || !refreshToken) return ask(path, options);
  await freshToken();
  try {
    return await ask(path, options);
  } catch (e) {
    // Our clock may be wrong, or the server has just started afresh: once more with a new token. A second no is a no.
    if (e.status !== 401 || e.data?.code !== 'unauthenticated' || path.startsWith('/auth/')) throw e;
    await renew();
    return ask(path, options);
  }
}

/** One request. `bare`: without saying who is asking. */
async function ask(path, { method = 'GET', body, raw, bare, timeout = method === 'POST' && !isLanAddress(serverUrl) ? 75000 : 12000 } = {}) {
  if (!serverUrl) throw new ApiError(0, tr('common.error.noServer'));
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeout);
  let res;
  try {
    res = await fetch(`${serverUrl}/api${path}`, {
      method,
      signal: ctrl.signal,
      headers: { 'content-type': raw?.type ?? 'application/json', ...(token && !bare ? { authorization: `Bearer ${token}` } : {}) },
      body: raw ? raw.bytes : body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, tr('common.error.unreachable'));
  } finally {
    clearTimeout(timer);
  }
  // The host answers 502–504 itself while a sleeping server starts: same as "not reachable yet".
  if (res.status >= 502 && res.status <= 504) throw new ApiError(0, tr('common.error.waking'));
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, said(data.error) || tr('common.error.any'), data);
  return data;
}
