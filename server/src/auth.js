import { log } from './platform/log.js';
import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { createFirebase } from './firebase.js';
import { createApple } from './apple.js';
import { rude } from './platform/words.js';
import { createGoogle } from './google.js';
import { HttpError } from './platform/errors.js';
import { hash, matches, old, weak } from './platform/passwords.js';
import { ACCESS_SECONDS, createSessions } from './sessions.js';

export { HttpError };

const USERNAME_RE = /^[A-Za-z0-9_]{3,20}$/;
const DISPLAY = /^[\p{L}\p{M}\p{N}\u200c\u200d .'’-]{1,24}$/u; // letters of any script with their marks; no signs that hide or turn other text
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

export async function createAuth(store, { google: googleOptions, apple: appleOptions, firebase: firebaseOptions } = {}) {
  // Use JWT_SECRET when given; otherwise keep a generated one in the database so
  // sessions survive restarts without any setup.
  const secret = process.env.JWT_SECRET || (await store.setMetaIfMissing('jwt_secret', crypto.randomBytes(48).toString('hex')));
  const google = createGoogle({ secret, ...googleOptions });
  const apple = createApple({ secret, ...appleOptions });
  // Kept with the accounts, so that a new JWT_SECRET doesn't shut us out of our entries at Firebase.
  const firebase = createFirebase({ secret: await store.setMetaIfMissing('firebase_secret', crypto.randomBytes(32).toString('hex')), ...firebaseOptions });

  const sessions = createSessions(store.sql);
  /** Apps up to 2.4.0 can't renew a token, so theirs is good for 30 days. LEGACY_TOKENS=off ends that, once nobody has them any more. */
  const legacy = process.env.LEGACY_TOKENS !== 'off';
  const sign = (user) => (legacy ? jwt.sign({ sub: user.id, name: user.username, s: user.session ?? 0 }, secret, { expiresIn: '30d' }) : undefined);
  const access = (user, { id, generation }) => jwt.sign({ sub: user.id, name: user.username, s: user.session ?? 0, sid: id, g: generation }, secret, { expiresIn: ACCESS_SECONDS });
  const verify = (token) => {
    try {
      const p = jwt.verify(token, secret, { algorithms: ['HS256'] });
      return { id: Number(p.sub), username: p.name, issuedAt: (p.iat ?? 0) * 1000, session: p.s ?? 0, sid: p.sid ?? null, generation: p.g ?? 0, only: p.p ?? null };
    } catch {
      return null;
    }
  };
  /** Whoever gets this is signed in. Every way of signing in ends here, so nobody who is suspended comes past it. */
  const session = (user, more) => {
    if (user.suspended_at) throw new HttpError(403, 'This account is suspended.', { why: user.suspended_why ?? null });
    return { token: sign(user), user: ownUser(user), preferences: user.preferences ?? {}, ...more };
  };
  const taken = (e) => e.code === '23505' || String(e.message).includes('unique');

  /**
   * The signed-in user, or null. A token outlives its account when the account is deleted, so look
   * the account up too (and refuse a token older than the account: the id belongs to someone new).
   * A new password ends every session from before it.
   */
  async function authenticate(token, only = null) {
    const claim = token ? verify(token) : null;
    if (!claim || claim.only !== only || (!claim.sid && !legacy)) return null;
    // A token of a session ends with it, at once: when somebody signs out, or another phone signs this one out.
    const user = claim.sid ? await sessions.account(claim.id, claim.sid, only ? 0 : claim.generation) : await store.getUser(claim.id);
    if (!user || user.suspended_at || user.session !== claim.session || new Date(user.created_at).getTime() - claim.issuedAt > 5 * 60_000) return null;
    return { id: user.id, username: user.username, sid: claim.sid };
  }

  /* ---------- a phone and its two tokens (sessions.js) */

  /** Signed in with an app that can renew its token: it gets a session of its own instead of the long token. */
  async function openSession(result, device) {
    const s = await sessions.open(result.user.id, device);
    return { ...result, token: access(await store.getUser(result.user.id), s), refreshToken: s.refresh, expiresIn: ACCESS_SECONDS };
  }

  async function refresh(given, device) {
    const r = await sessions.renew(given, device);
    if (r.busy) throw new HttpError(409, 'Please try again.', { code: 'busy' });
    if (r.gone === 'reused') log.warn('a refresh token was used twice, so its session was ended', { user: r.userId, session: r.id });
    const user = r.gone ? null : await store.getUser(r.userId);
    if (!user || user.suspended_at) throw new HttpError(401, 'Please sign in again.', { code: 'session_over', why: user ? 'suspended' : r.gone });
    return { token: access(user, r), refreshToken: r.refresh, expiresIn: ACCESS_SECONDS };
  }

  /** Signing out with the refresh token of this phone. An unknown one does nothing. */
  async function signOut(given) {
    const mine = await sessions.owner(given);
    if (mine) await sessions.end(mine.id, 'signed_out');
    return mine;
  }

  /** The same phone with a new token, after a new name or password. An older app has no session and keeps the long token it was given. */
  const again = async (result, sid) => (sid ? { ...result, token: access(await store.getUser(result.user.id), { id: sid, generation: await sessions.generation(sid) }), expiresIn: ACCESS_SECONDS } : result);

  /** For the voices only: the app's own piece for them connects again by itself, long after an access token has run out. */
  const voiceToken = async (user) => { const u = await store.getUser(user.id); return jwt.sign({ sub: u.id, s: u.session ?? 0, sid: user.sid, p: 'voice' }, secret, { expiresIn: '12h' }); };
  const forVoice = async (token) => (await authenticate(token, 'voice')) ?? authenticate(token);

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
    if (rude(name)) throw new HttpError(400, 'Please choose another name. Children play here too.');
    return name;
  };
  const goodPassword = (password, username) => {
    const p = String(password ?? '');
    const why = weak(p, username);
    if (why) throw new HttpError(400, why, { code: 'weak_password' });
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
    })().catch((e) => { log.error('address not looked up:', e.message); return user; });
    return Promise.race([look, new Promise((done) => { setTimeout(done, 2500, user).unref(); })]); // the app doesn't wait for long
  }

  /* ---------- username and password */

  async function register(username, password, { email, language } = {}) {
    const name = goodName(username);
    const secretWord = goodPassword(password, name);
    if (!String(email ?? '').trim()) throw new HttpError(400, 'Please enter your email address too. Without it nobody can help you when you forget your password.');
    const address = await freeEmail(goodEmail(email));
    if (await store.findUserByName(name)) throw new HttpError(409, 'That username is taken.');
    try {
      const user = await store.createUser(name, await hash(secretWord), { email: address });
      let verifySent = false;
      if (firebase.on) verifySent = await askToConfirm(user, address, language).catch((e) => { log.error('confirmation email failed:', e.message); return false; });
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

  const nobody = hash(crypto.randomUUID());
  async function login(name, password) {
    const users = await meant(name);
    const typed = String(password ?? '').slice(0, 200);
    for (const user of users) {
      if (!user.password_hash || !(await matches(typed, user.password_hash))) continue;
      return session(await store.updateUser(user.id, { last_login: new Date(), ...(old(user.password_hash) && { password_hash: await hash(typed) }) }));
    }
    if (!users.length) await matches(typed, await nobody); // as slow as with a real account: the time doesn't tell which names exist
    const fresh = await renewed(users, typed);
    if (fresh) return session(fresh, { renewed: true });
    if (users.length && users.every((u) => !u.password_hash)) throw new HttpError(401, users.some((u) => u.google_sub) ? 'This account signs in with Google. Tap “Continue with Google”.' : 'This account signs in with Apple. Tap “Continue with Apple” on an iPhone.');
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
    const found = await firebase.renewed(address, password).catch((e) => { log.error('new password not looked up:', e.message); return null; });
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
      .catch((e) => log.error('password email failed:', e.message));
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
    const user = await store.getUser(userId);
    const secretWord = goodPassword(password, user.username);
    if (user.password_hash && !(await matches(String(current ?? ''), user.password_hash))) throw new HttpError(400, 'The current password is wrong.');
    return session(await store.updateUser(userId, { password_hash: await hash(secretWord), password_at: new Date(), session: user.session + 1 }));
  }

  /** Deleting an account for good, only for whoever knows its password (or, with Google or Apple alone, types its name). */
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
        log.error('confirmation email failed:', e.message);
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

  /* ---------- Google and Apple. `way`: 'google' or 'apple' */

  const WAYS = {
    google: { at: google, sub: 'google_sub', off: 'Google sign-in isn’t switched on yet.', failed: 'Google sign-in didn’t work. Please try again.', other: 'That Google account is connected to another player.' },
    apple: { at: apple, sub: 'apple_sub', off: 'Apple sign-in isn’t switched on yet.', failed: 'Apple sign-in didn’t work. Please try again.', other: 'That Apple Account is connected to another player.' },
  };
  const switchedOn = (way) => { if (!WAYS[way].at.on) throw new HttpError(503, WAYS[way].off); };
  const whoIs = async (way, idToken) => {
    switchedOn(way);
    const person = await WAYS[way].at.verify(String(idToken ?? ''));
    if (!person) throw new HttpError(401, WAYS[way].failed);
    return person;
  };
  /** What Google or Apple knows and the account doesn't have yet. */
  const facts = (way, person, user) => ({ [WAYS[way].sub]: person.sub, full_name: person.name ?? user.full_name, photo: person.photo ?? user.photo, last_login: new Date() });

  /** A free username made from somebody's name. */
  async function freeName(person) {
    const from = (text) => String(text ?? '').normalize('NFKD').replace(/[^A-Za-z0-9_ .-]/g, '').trim().replace(/[ .-]+/g, '_').slice(0, 15);
    const base = [from(person.name), !person.hidden && from(person.email.split('@')[0])].find((x) => x && x.replace(/_/g, '').length >= 3 && !rude(x)) ?? 'player';
    for (let i = 0; i < 30; i++) {
      const name = i === 0 ? base : `${base}${crypto.randomInt(i < 10 ? 100 : 100_000)}`;
      if (!(await store.findUserByName(name))) return name;
    }
    return `player_${crypto.randomBytes(5).toString('hex')}`;
  }

  /**
   * Continue with Google or Apple: into the account that belongs to this person, or into a new one.
   * An account can have the same email without having proved it. Then it isn't simply handed over, because anybody
   * could have written that address there: its password is asked for once (`password`), or the person starts afresh (`fresh`).
   */
  async function withPerson(way, idToken, { password, fresh, fullName } = {}) {
    const { sub } = WAYS[way];
    const person = await whoIs(way, idToken);
    const known = await store.findUserBySub(way, person.sub);
    if (known) {
      person.done();
      return session(await store.updateUser(known.id, facts(way, person, known)));
    }
    // Apple tells the name only once, and only the phone. It proves nothing: a new account is called after it, that's all.
    if (way === 'apple') person.name = String(fullName ?? '').replace(/\s+/g, ' ').trim().slice(0, 80) || null;
    if (!person.email) throw new HttpError(400, 'Apple didn’t pass on an email address. Please create an account with your email instead.');
    const same = await store.findUsersByEmail(person.email);
    const owner = same.find((u) => u.email_verified);
    if (owner) {
      // The same person a moment ago (two taps at once) is no stranger.
      if (owner[sub] && owner[sub] !== person.sub) throw new HttpError(409, 'That email belongs to another account.');
      person.done();
      return session(await store.updateUser(owner.id, facts(way, person, owner)));
    }
    if (same.length && !fresh) {
      const mine = password === undefined ? null : (await Promise.all(same.map(async (u) => (u.password_hash && (await matches(String(password), u.password_hash)) ? u : null)))).find(Boolean);
      if (password !== undefined && !mine) throw new HttpError(400, 'Wrong password.');
      if (!mine) throw new HttpError(409, 'An account with this email exists already.', { connect: { username: same[0].username, email: person.email } });
      person.done();
      return session(await proved(mine, person.email, facts(way, person, mine)));
    }
    for (let i = 0; ; i++) {
      try {
        const user = await store.createUser(await freeName(person), null, { email: person.email, emailVerified: true, fullName: person.name, photo: person.photo, [`${way}Sub`]: person.sub });
        await store.dropEmailClaims(person.email, user.id);
        person.done();
        return session(user, { isNew: true });
      } catch (e) {
        if (!taken(e)) throw e;
        // Two taps at once: the other one has just made the account. Or somebody took the name.
        const there = await store.findUserBySub(way, person.sub);
        if (there) return session(there);
        if (i >= 3) throw new HttpError(409, 'That username is taken.');
      }
    }
  }

  async function connect(way, userId, idToken) {
    const person = await whoIs(way, idToken);
    const known = await store.findUserBySub(way, person.sub);
    if (known && known.id !== userId) throw new HttpError(409, WAYS[way].other);
    const user = await store.getUser(userId);
    person.done();
    const free = !!person.email && !(await store.findUsersByEmail(person.email)).some((u) => u.email_verified && u.id !== userId);
    // The address is verified, so an account without a proved one gets it as well. A hidden one from Apple only where there is none.
    if (free && !user.email_verified && !(person.hidden && user.email)) return { user: ownUser(await proved(user, person.email, facts(way, person, user))) };
    return { user: ownUser(await store.updateUser(userId, facts(way, person, user))) };
  }
  async function disconnect(way, userId) {
    const user = await store.getUser(userId);
    if (!user.password_hash && !user[WAYS[way === 'google' ? 'apple' : 'google'].sub]) throw new HttpError(400, 'Set a password first, or you couldn’t sign in any more.');
    return { user: ownUser(await store.updateUser(userId, { [WAYS[way].sub]: null, ...(way === 'google' && { photo: null }) })) };
  }

  /* ---------- settings */

  async function setPreferences(userId, given) {
    const good = Object.fromEntries(Object.entries(given ?? {}).filter(([key, v]) => Object.hasOwn(PREFERENCES, key) && PREFERENCES[key].includes(v)));
    return { preferences: (await store.savePreferences(userId, good))?.preferences ?? {} };
  }

  /** What somebody wants to be called, in any script, or nothing. The username stays: it is the one that is unique. */
  async function setDisplayName(userId, given) {
    const name = String(given ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();
    if (name && !DISPLAY.test(name)) throw new HttpError(400, 'A display name has up to 24 letters, numbers and spaces.');
    if (name && !/[\p{L}\p{N}]/u.test(name)) throw new HttpError(400, 'A display name has up to 24 letters, numbers and spaces.');
    if (rude(name)) throw new HttpError(400, 'Please choose another name. Children play here too.');
    return { user: ownUser(await store.updateUser(userId, { display_name: name || null })) };
  }

  /** Shuts an account out, or lets it in again. For the people in charge (social/index.js): every phone is signed out by it. */
  async function suspend(userId, on, why = '') {
    const user = await store.getUser(userId);
    if (!user) throw new HttpError(404, 'No such player.');
    await store.updateUser(userId, { suspended_at: on ? new Date() : null, suspended_why: on ? String(why).slice(0, 200) || null : null });
    if (on) await sessions.endAll(userId, 'suspended');
    return { id: userId, status: on ? 'suspended' : 'active' };
  }

  const middleware = async (req, res, next) => {
    let user;
    try {
      user = await authenticate((req.headers.authorization ?? '').replace(/^Bearer\s+/i, ''));
    } catch (e) {
      log.error('sign-in check failed', e);
      return res.status(503).json({ error: 'The game server is busy. Please try again.', code: 'unavailable', requestId: req.id });
    }
    if (!user) return res.status(401).json({ error: 'Please sign in again.', code: 'unauthenticated', requestId: req.id });
    req.user = user;
    next();
  };

  return {
    register, login, lookAfter, rename, authenticate, middleware, limited, forgot, link, useLink, changePassword, deleteAccount, setEmail, forgetEmail,
    sessions, openSession, signOut, refresh, again, voiceToken, forVoice,
    withPerson, connect, disconnect, setPreferences, setDisplayName, suspend,
    start: (way) => { switchedOn(way); return WAYS[way].at.start(); },
    /** A deleted account also leaves Apple's list. `code`: from Apple's window, a moment ago. */
    endApple: (code) => apple.end(code),
    /** Lets the next email to an address go out at once; for tests. */
    forgetPause: (address) => { for (const what of ['reset', 'confirm']) mailed.delete(`${what}:${address}`); attempts.delete(`mail:${address}`); },
    /** Which session a token belongs to; a new password starts the next one. */
    sessionOf: (token) => verify(token)?.session ?? -1,
    /** A mark that only a server with the same secret can make (platform/handover.js). */
    seal: (text) => crypto.createHmac('sha256', secret).update(text).digest('hex'),
    /** What this server can do, for the sign-in page. */
    can: { google: google.on, apple: apple.on, appleEnds: apple.canEnd, email: firebase.on },
  };
}

/** What other players may know about somebody. */
export const publicUser = (u) => ({ id: u.id, username: u.username, createdAt: u.created_at });

/** What somebody sees of their own account. */
export const ownUser = (u) => ({
  ...publicUser(u),
  displayName: u.display_name ?? null,
  status: u.suspended_at ? 'suspended' : 'active',
  email: u.email ?? null,
  emailVerified: !!u.email_verified,
  fullName: u.full_name ?? null,
  photo: u.photo ?? null,
  avatar: u.avatar ?? null, // the picture they have chosen (social/avatars.js)
  providers: [u.password_hash && 'password', u.google_sub && 'google', u.apple_sub && 'apple'].filter(Boolean),
  lastLogin: u.last_login ?? null,
});
