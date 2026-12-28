import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { createFirebase } from './firebase.js';
import { createGoogle } from './google.js';
import { hash, matches } from './platform/passwords.js';

const USERNAME_RE = /^[A-Za-z0-9_]{3,20}$/;
const EMAIL_RE = /^[^\s@<>",;]{1,64}@[^\s@<>",;]+\.[^\s@<>",;]{2,}$/;
const MAIL_PAUSE = 60_000; // between two emails of a kind to the same address

/** What a phone may keep with the account: the settings of the app, and which values they can have. */
const PREFERENCES = {
  language: ['en', 'ta', 'hi'],
  level: ['easy', 'medium', 'hard'],
  speed: ['relaxed', 'normal', 'quick'],
  sound: [true, false],
  music: [true, false],
  vibration: [true, false],
};

export async function createAuth(store, { google: googleOptions, firebase: firebaseOptions } = {}) {
  // Use JWT_SECRET when given; otherwise keep a generated one in the database so
  // sessions survive restarts without any setup.
  const secret = process.env.JWT_SECRET || (await store.setMetaIfMissing('jwt_secret', crypto.randomBytes(48).toString('hex')));
  const google = createGoogle({ secret, ...googleOptions });
  // Kept with the accounts, so that a new JWT_SECRET doesn't shut us out of our entries at Firebase.
  const firebase = createFirebase({ secret: await store.setMetaIfMissing('firebase_secret', crypto.randomBytes(32).toString('hex')), ...firebaseOptions });

  const sign = (user) => jwt.sign({ sub: user.id, name: user.username, s: user.session ?? 0 }, secret, { expiresIn: '30d' });
  const verify = (token) => {
    try {
      const p = jwt.verify(token, secret);
      return { id: Number(p.sub), username: p.name, issuedAt: (p.iat ?? 0) * 1000, session: p.s ?? 0 };
    } catch {
      return null;
    }
  };
  const session = (user, more) => ({ token: sign(user), user: ownUser(user), preferences: user.preferences ?? {}, ...more });
  const taken = (e) => e.code === '23505' || String(e.message).includes('unique');

  /**
   * The signed-in user, or null. A token outlives its account when the account is deleted, so look
   * the account up too (and refuse a token older than the account: the id belongs to someone new).
   * A new password ends every session from before it.
   */
  async function authenticate(token) {
    const claim = token ? verify(token) : null;
    if (!claim) return null;
    const user = await store.getUser(claim.id);
    if (!user || user.session !== claim.session || new Date(user.created_at).getTime() - claim.issuedAt > 5 * 60_000) return null;
    return { id: user.id, username: user.username };
  }

  // Tiny in-memory limiter for login/register attempts.
  const attempts = new Map();
  const limited = (key, most = 30) => {
    const now = Date.now();
    const list = (attempts.get(key) ?? []).filter((t) => now - t < 10 * 60_000);
    list.push(now);
    attempts.set(key, list);
    if (attempts.size > 5000) for (const [k, l] of attempts) if (now - l.at(-1) > 10 * 60_000) attempts.delete(k);
    return list.length > most;
  };

  const goodName = (username, wrong = 'Username must be 3–20 letters, numbers or underscores.') => {
    const name = String(username ?? '').trim();
    if (!USERNAME_RE.test(name)) throw new HttpError(400, wrong);
    return name;
  };
  const goodPassword = (password) => {
    const p = String(password ?? '');
    if (p.length < 6 || p.length > 100) throw new HttpError(400, 'Password must be at least 6 characters.');
    return p;
  };
  const goodEmail = (email) => {
    const e = String(email ?? '').trim().toLowerCase();
    if (e.length > 200 || !EMAIL_RE.test(e)) throw new HttpError(400, 'That doesn’t look like an email address.');
    return e;
  };
  /** Nobody else may have proved this address. */
  const freeEmail = async (email, id = null) => {
    if ((await store.findUsersByEmail(email)).some((u) => u.email_verified && u.id !== id)) throw new HttpError(409, 'That email belongs to another account.');
    return email;
  };

  /* ---------- emails */

  const mailed = new Map(); // "reset:address" -> when the last email of that kind went there

  /** what: 'reset' or 'confirm'. At most one a minute; false if the last one is still on its way. */
  async function mail(what, address, language, more) {
    const key = `${what}:${address}`;
    const now = Date.now();
    if (now - (mailed.get(key) ?? 0) < MAIL_PAUSE) return false;
    mailed.set(key, now);
    if (mailed.size > 2000) for (const [k, at] of mailed) if (now - at > MAIL_PAUSE) mailed.delete(k);
    try {
      await firebase[what](address, language, more);
      return true;
    } catch (e) {
      mailed.delete(key); // the next try isn't held up by one that failed
      throw e;
    }
  }

  /** This address is proved: nobody else keeps it. */
  async function proved(user, email, more = {}) {
    await freeEmail(email, user.id);
    await store.dropEmailClaims(email, user.id);
    try {
      return await store.updateUser(user.id, { email, email_verified: true, confirm_email: null, ...more });
    } catch (e) {
      if (taken(e)) throw new HttpError(409, 'That email belongs to another account.');
      throw e;
    }
  }

  /** The link that proves an address. Which account it was for is kept, for `lookAfter`. */
  async function askToConfirm(user, address, language) {
    const sent = await mail('confirm', address, language);
    if (sent) await store.updateUser(user.id, { confirm_email: address });
    return sent;
  }

  /**
   * If the links in the emails open Firebase's own page, nobody tells us when one has proved an address. So we ask, whenever
   * the app asks for the account. Only if no other account names that address: whose it is couldn't be told then.
   */
  const asked = new Map(); // user -> when Firebase was last asked
  async function lookAfter(user) {
    if (!firebase.on || !user?.email || user.email_verified || user.confirm_email !== user.email || Date.now() - (asked.get(user.id) ?? 0) < 2500) return user;
    asked.set(user.id, Date.now());
    if (asked.size > 2000) asked.clear();
    const look = (async () => {
      if (!(await firebase.confirmed(user.email)) || (await store.findUsersByEmail(user.email)).some((u) => u.id !== user.id)) return user;
      return proved(user, user.email);
    })().catch((e) => { console.error('address not looked up:', e.message); return user; });
    return Promise.race([look, new Promise((done) => { setTimeout(done, 2500, user).unref(); })]); // the app doesn't wait for long
  }

  /* ---------- username and password */

  async function register(username, password, { email, language } = {}) {
    const name = goodName(username);
    const secretWord = goodPassword(password);
    if (!String(email ?? '').trim()) throw new HttpError(400, 'Please enter your email address too. Without it nobody can help you when you forget your password.');
    const address = await freeEmail(goodEmail(email));
    if (await store.findUserByName(name)) throw new HttpError(409, 'That username is taken.');
    try {
      const user = await store.createUser(name, await hash(secretWord), { email: address });
      let verifySent = false;
      if (firebase.on) verifySent = await askToConfirm(user, address, language).catch((e) => { console.error('confirmation email failed:', e.message); return false; });
      return session(user, { verifySent });
    } catch (e) {
      if (taken(e)) throw new HttpError(409, 'That username is taken.');
      throw e;
    }
  }

  /** The accounts somebody can mean: by name, or by email. */
  const meant = async (login) => {
    const text = String(login ?? '').trim();
    if (!text) return [];
    return text.includes('@') ? store.findUsersByEmail(text) : [await store.findUserByName(text)].filter(Boolean);
  };

  async function login(name, password) {
    const users = await meant(name);
    for (const user of users) {
      if (user.password_hash && (await matches(String(password ?? ''), user.password_hash))) return session(await store.updateUser(user.id, { last_login: new Date() }));
    }
    const fresh = await renewed(users, String(password ?? ''));
    if (fresh) return session(fresh, { renewed: true });
    if (users.length && users.every((u) => !u.password_hash)) throw new HttpError(401, 'This account signs in with Google. Tap “Continue with Google”.');
    throw new HttpError(401, 'Wrong username or password.');
  }

  /**
   * A forgotten password that was set on Firebase's own page: it isn't known here yet. The first sign-in with it brings it, and
   * it becomes the account's password. Only while a link for it is out (`reset_email`; the entry was ours when it was sent, so
   * nobody but the owner of the mailbox can have changed it), and only if it is newer than the password we have.
   */
  async function renewed(users, password) {
    if (!firebase.on || password.length < 6 || password.length > 100) return null;
    const waiting = users.filter((u) => u.password_hash && u.email && u.reset_email === u.email.toLowerCase());
    if (!waiting.length) return null;
    const [user] = waiting;
    const address = user.reset_email;
    const found = await firebase.renewed(address, password).catch((e) => { console.error('new password not looked up:', e.message); return null; });
    if (!found || (user.password_at && found.since <= new Date(user.password_at).getTime())) return null;
    if (waiting.length > 1) throw new HttpError(409, 'Several accounts have this email. Sign in with your username instead.');
    const password_hash = await hash(password);
    const alone = (await store.findUsersByEmail(address)).every((u) => u.id === user.id);
    await found.settle();
    await store.endReset(address);
    return store.updateUser(user.id, { password_hash, password_at: new Date(), session: user.session + 1, last_login: new Date(), ...(alone && { email_verified: true, confirm_email: null }) });
  }

  async function rename(userId, username) {
    const name = goodName(username, 'Name must be 3–20 letters, numbers or underscores.');
    const other = await store.findUserByName(name);
    if (other && other.id !== userId) throw new HttpError(409, 'That name is taken.');
    try {
      await store.renameUser(userId, name);
      return session(await store.getUser(userId));
    } catch (e) {
      if (taken(e)) throw new HttpError(409, 'That name is taken.');
      throw e;
    }
  }

  /* ---------- a forgotten password, and the links in emails */

  const needFirebase = () => { if (!firebase.on) throw new HttpError(503, 'Email isn’t available yet. Please try again later.'); };
  const oldLink = () => new HttpError(400, 'This link is too old or was used already.');

  /** Whose accounts an address can open: the one that has proved it, or else all that name it. */
  const holders = async (address) => {
    const found = await store.findUsersByEmail(address);
    return found[0]?.email_verified ? found.slice(0, 1) : found;
  };
  /** Whoever only uses Google has no password here, and gets none this way: Google gives them back their account. */
  const withPassword = async (address) => (await holders(address)).filter((u) => u.password_hash);

  /**
   * Firebase sends a link for a new password. The answer is the same, and just as quick, whether there is such an
   * account or not, so nobody can find out who has one.
   */
  function forgot(email, language) {
    needFirebase();
    const address = goodEmail(email);
    if (limited(`mail:${address}`, 5)) throw new HttpError(429, 'Too many attempts. Try again in a few minutes.');
    withPassword(address)
      .then(async (users) => {
        if (!users.length) return;
        const waiting = users.some((u) => u.reset_email === address);
        if (!(await mail('reset', address, users[0].preferences?.language ?? language, { waiting }))) return;
        for (const u of users) await store.updateUser(u.id, { reset_email: address });
      })
      .catch((e) => console.error('password email failed:', e.message));
    return { ok: true };
  }

  async function open(code) {
    needFirebase();
    const found = await firebase.look(typeof code === 'string' ? code : '');
    if (!found) throw oldLink();
    const users = await (found.kind === 'reset' ? withPassword : holders)(found.email);
    if (!users.length) throw oldLink(); // the account is gone, or has another address by now
    return { ...found, users };
  }

  /** What a link is for, and whose account it opens. The page behind the link asks this first (platform/pages.js). */
  async function link(code) {
    const { kind, email, users } = await open(code);
    return { kind, email, usernames: users.map((u) => u.username) };
  }

  /** The link is used, once: for the new password, or to prove the address. `username`: which one, if several share the address. */
  async function useLink({ code, username, password }) {
    const found = await open(code);
    const { kind, email, users } = found;
    const user = users.length === 1 ? users[0] : users.find((u) => u.username === username);
    if (!user) throw oldLink();
    if (kind === 'confirm') {
      if (!user.email_verified) await freeEmail(email, user.id);
      if (!(await firebase.use(code, found))) throw oldLink();
      if (!user.email_verified) await proved(user, email);
      return { kind, username: user.username };
    }
    const password_hash = await hash(goodPassword(password));
    if (!(await firebase.use(code, found))) throw oldLink();
    // Whoever reads this mailbox owns the address, unless other accounts name it as well: they keep theirs.
    // Everybody who was signed in has to sign in again.
    const alone = (await store.findUsersByEmail(email)).every((u) => u.id === user.id);
    await store.endReset(email);
    const result = session(await store.updateUser(user.id, { password_hash, password_at: new Date(), session: user.session + 1, ...(alone && { email_verified: true }) }));
    return { kind, username: user.username, result };
  }

  async function changePassword(userId, current, password) {
    const secretWord = goodPassword(password);
    const user = await store.getUser(userId);
    if (user.password_hash && !(await matches(String(current ?? ''), user.password_hash))) throw new HttpError(400, 'The current password is wrong.');
    return session(await store.updateUser(userId, { password_hash: await hash(secretWord), password_at: new Date(), session: user.session + 1 }));
  }

  /** Deleting an account for good, only for whoever knows its password (or, with Google alone, types its name). */
  async function deleteAccount(userId, { password, username }) {
    const user = await store.getUser(userId);
    if (user.password_hash) {
      if (!(await matches(String(password ?? ''), user.password_hash))) throw new HttpError(400, 'Wrong password.');
    } else if (String(username ?? '').trim().toLowerCase() !== user.username.toLowerCase()) {
      throw new HttpError(400, 'Type your username to delete the account.');
    }
    return user;
  }

  /* ---------- the email of an account */

  /** Saved at once, and proved by the link that goes there. */
  async function setEmail(userId, email, language) {
    const address = await freeEmail(goodEmail(email), userId);
    let user = await store.getUser(userId);
    if (user.email !== address) user = await store.updateUser(userId, { email: address, email_verified: false, reset_email: null, confirm_email: null });
    if (firebase.on && !user.email_verified) {
      await askToConfirm(user, address, language).catch((e) => {
        console.error('confirmation email failed:', e.message);
        throw new HttpError(503, 'The email couldn’t be sent. Please try again later.');
      });
    }
    return { user: ownUser(user), sent: firebase.on && !user.email_verified };
  }
  /** After an account is deleted: Firebase needn't know its address any longer. */
  async function forgetEmail(address) {
    if (!firebase.on || !address || (await store.findUsersByEmail(address)).length) return;
    await firebase.forget(address);
  }

  /* ---------- Google */

  const googleOn = () => { if (!google.on) throw new HttpError(503, 'Google sign-in isn’t switched on yet.'); };
  const whoIs = async (idToken) => {
    googleOn();
    const person = await google.verify(String(idToken ?? ''));
    if (!person) throw new HttpError(401, 'Google sign-in didn’t work. Please try again.');
    return person;
  };
  /** What Google knows and the account doesn't have yet. */
  const facts = (person, user) => ({ google_sub: person.sub, full_name: person.name ?? user.full_name, photo: person.photo ?? user.photo, last_login: new Date() });

  /** A free username made from somebody's name. */
  async function freeName(person) {
    const from = (text) => String(text ?? '').normalize('NFKD').replace(/[^A-Za-z0-9_ .-]/g, '').trim().replace(/[ .-]+/g, '_').slice(0, 15);
    const base = [from(person.name), from(person.email.split('@')[0])].find((x) => x.replace(/_/g, '').length >= 3) ?? 'player';
    for (let i = 0; i < 30; i++) {
      const name = i === 0 ? base : `${base}${crypto.randomInt(i < 10 ? 100 : 100_000)}`;
      if (!(await store.findUserByName(name))) return name;
    }
    return `player_${crypto.randomBytes(5).toString('hex')}`;
  }

  /**
   * Continue with Google: into the account that belongs to this person, or into a new one.
   * An account can have the same email without having proved it. Then it isn't simply handed over, because anybody
   * could have written that address there: its password is asked for once (`password`), or the person starts afresh (`fresh`).
   */
  async function withGoogle(idToken, { password, fresh } = {}) {
    const person = await whoIs(idToken);
    const known = await store.findUserByGoogle(person.sub);
    if (known) {
      person.done();
      return session(await store.updateUser(known.id, facts(person, known)));
    }
    const same = await store.findUsersByEmail(person.email);
    const owner = same.find((u) => u.email_verified);
    if (owner) {
      // The same person a moment ago (two taps at once) is no stranger.
      if (owner.google_sub && owner.google_sub !== person.sub) throw new HttpError(409, 'That email belongs to another account.');
      person.done();
      return session(await store.updateUser(owner.id, facts(person, owner)));
    }
    if (same.length && !fresh) {
      const mine = password === undefined ? null : (await Promise.all(same.map(async (u) => (u.password_hash && (await matches(String(password), u.password_hash)) ? u : null)))).find(Boolean);
      if (password !== undefined && !mine) throw new HttpError(400, 'Wrong password.');
      if (!mine) throw new HttpError(409, 'An account with this email exists already.', { connect: { username: same[0].username, email: person.email } });
      person.done();
      return session(await proved(mine, person.email, facts(person, mine)));
    }
    for (let i = 0; ; i++) {
      try {
        const user = await store.createUser(await freeName(person), null, { email: person.email, emailVerified: true, fullName: person.name, photo: person.photo, googleSub: person.sub });
        await store.dropEmailClaims(person.email, user.id);
        person.done();
        return session(user, { isNew: true });
      } catch (e) {
        if (!taken(e)) throw e;
        // Two taps at once: the other one has just made the account. Or somebody took the name.
        const there = await store.findUserByGoogle(person.sub);
        if (there) return session(there);
        if (i >= 3) throw new HttpError(409, 'That username is taken.');
      }
    }
  }

  async function connectGoogle(userId, idToken) {
    const person = await whoIs(idToken);
    const known = await store.findUserByGoogle(person.sub);
    if (known && known.id !== userId) throw new HttpError(409, 'That Google account is connected to another player.');
    const user = await store.getUser(userId);
    person.done();
    const free = !(await store.findUsersByEmail(person.email)).some((u) => u.email_verified && u.id !== userId);
    // Google has verified the address, so an account without a proved one gets it as well.
    if (free && !user.email_verified) return { user: ownUser(await proved(user, person.email, facts(person, user))) };
    return { user: ownUser(await store.updateUser(userId, facts(person, user))) };
  }
  async function disconnectGoogle(userId) {
    const user = await store.getUser(userId);
    if (!user.password_hash) throw new HttpError(400, 'Set a password first, or you couldn’t sign in any more.');
    return { user: ownUser(await store.updateUser(userId, { google_sub: null, photo: null })) };
  }

  /* ---------- settings */

  async function setPreferences(userId, given) {
    const good = Object.fromEntries(Object.entries(given ?? {}).filter(([key, v]) => Object.hasOwn(PREFERENCES, key) && PREFERENCES[key].includes(v)));
    return { preferences: (await store.savePreferences(userId, good))?.preferences ?? {} };
  }

  const middleware = async (req, res, next) => {
    let user;
    try {
      user = await authenticate((req.headers.authorization ?? '').replace(/^Bearer\s+/i, ''));
    } catch (e) {
      console.error('sign-in check failed', e);
      return res.status(503).json({ error: 'The game server is busy. Please try again.' });
    }
    if (!user) return res.status(401).json({ error: 'Please sign in again.' });
    req.user = user;
    next();
  };

  return {
    register, login, lookAfter, rename, authenticate, middleware, limited, forgot, link, useLink, changePassword, deleteAccount, setEmail, forgetEmail,
    withGoogle, connectGoogle, disconnectGoogle, setPreferences,
    startGoogle: () => { googleOn(); return google.start(); },
    /** Lets the next email to an address go out at once; for tests. */
    forgetPause: (address) => { for (const what of ['reset', 'confirm']) mailed.delete(`${what}:${address}`); attempts.delete(`mail:${address}`); },
    /** Which session a token belongs to; a new password starts the next one. */
    sessionOf: (token) => verify(token)?.session ?? -1,
    /** A mark that only a server with the same secret can make (platform/handover.js). */
    seal: (text) => crypto.createHmac('sha256', secret).update(text).digest('hex'),
    /** What this server can do, for the sign-in page. */
    can: { google: google.on, email: firebase.on },
  };
}

/** What other players may know about somebody. */
export const publicUser = (u) => ({ id: u.id, username: u.username, createdAt: u.created_at });

/** What somebody sees of their own account. */
export const ownUser = (u) => ({
  ...publicUser(u),
  email: u.email ?? null,
  emailVerified: !!u.email_verified,
  fullName: u.full_name ?? null,
  photo: u.photo ?? null,
  avatar: u.avatar ?? null, // the picture they have chosen (social/avatars.js)
  providers: [u.password_hash && 'password', u.google_sub && 'google'].filter(Boolean),
  lastLogin: u.last_login ?? null,
});

export class HttpError extends Error {
  /** `more` goes to the phone next to the message. */
  constructor(status, message, more = {}) {
    super(message);
    this.status = status;
    this.more = more;
  }
}
