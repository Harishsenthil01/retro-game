/**
 * Everything about accounts that the server does: signing in with a name, an email, Google or Apple, and changing the account. One place for all games. What happens on the phone after it is in SessionManager.js
 * and state/auth.js.
 */
import { api, ApiError, thisPhone } from '../../lib/api';
import { language, tr } from '../language';
import { askApple } from './AppleAuthService';
import { askGoogle } from './GoogleAuthService';

const post = (path, body) => api(path, { method: 'POST', body: body ?? {} });

/** `login`: the username or the email of the account. */
export const signIn = (login, password) => post('/auth/login', { username: login, password, ...thisPhone() });
export const signUp = ({ username, password, email }) => post('/auth/register', { username, password, email: email || undefined, language: language(), ...thisPhone() });

/* ---------- Google and Apple. `way`: 'google' or 'apple' */

export const NAMES = { google: 'Google', apple: 'Apple' };
let answer = null; // what came out of the window, kept while the app asks which account it belongs to: { way, idToken, fullName }

/** Opens the window of Google or Apple. Null if the person closed it. */
async function ask(way) {
  const start = await post(`/auth/${way}/start`);
  try {
    if (way === 'apple') return await askApple(start);
    const idToken = await askGoogle(start);
    return idToken && { idToken };
  } catch (e) {
    throw new ApiError(400, tr(`account.${way}.${e.reason ?? 'failed'}`));
  }
}

/**
 * Into the account that belongs to this Google or Apple Account, or into a new one. Resolves to null if the person closed
 * the window. If an account with the same email exists that nobody has proved, the error has
 * `data.connect`: call this again with its `password`, or with `fresh` for a new account.
 */
export async function continueWith(way, { password, fresh } = {}) {
  if (answer?.way !== way || (password === undefined && !fresh)) {
    const given = await ask(way);
    answer = given && { ...given, way };
  }
  if (!answer) return null;
  const result = await post(`/auth/${way}`, { idToken: answer.idToken, fullName: answer.fullName, password, fresh, ...thisPhone() });
  answer = null;
  return result;
}
export async function connect(way) {
  const given = await ask(way);
  return given && post(`/me/${way}`, { idToken: given.idToken });
}
export const disconnect = (way) => api(`/me/${way}`, { method: 'DELETE' });

/* ---------- the phones that are signed in */

export const phones = () => api('/me/sessions').then((r) => r.sessions);
export const endPhone = (id) => post('/me/sessions/end', { id });
export const endOtherPhones = () => post('/me/sessions/end', { others: true });

/* ---------- password and email */

/** Firebase sends a link for a new password to this address. The page it opens is the server's (server/src/platform/pages.js); from there it goes back to the sign-in page. */
export const askForLink = (email) => post('/auth/forgot', { email, language: language() });
export const changePassword = (current, password) => api('/me/password', { method: 'PUT', body: { current, password } });
/** Saves the email of the account. If it isn't proved yet, Firebase sends a link to it: { user, sent } */
export const setEmail = (email) => post('/me/email', { email, language: language() });
/**
 * For good. `password`, or `username` for an account that only has Google or Apple. `apple`: the account must also leave the list of apps
 * at Apple, which only its owner can ask for, so Apple's window opens once more. Resolves to null if they closed it.
 */
export async function deleteAccount(proof, { apple } = {}) {
  const given = apple ? await ask('apple') : undefined;
  return given === null ? null : post('/me/delete', { ...proof, appleCode: given?.code });
}
export const changeName = (username) => api('/me', { method: 'PUT', body: { username } });
export const setDisplayName = (displayName) => api('/me/display-name', { method: 'PUT', body: { displayName } });
