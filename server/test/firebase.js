// Firebase Authentication for the tests: a stand-in that answers like the real one, as far as server/src/firebase.js
// uses it. With FIREBASE_AUTH_EMULATOR_HOST set, the tests talk to Firebase's own test tool instead.
import crypto from 'node:crypto';

const HOME = 'https://retro.example';
const MODES = { PASSWORD_RESET: 'resetPassword', VERIFY_EMAIL: 'verifyEmail' };

export function firebaseStandIn() {
  const read = new Set(); // codes a test has seen already
  const heard = []; // everything that was sent to Firebase
  const real = process.env.FIREBASE_AUTH_EMULATOR_HOST;
  if (real) {
    const project = process.env.FIREBASE_PROJECT ?? 'demo-retro';
    const mails = async () => (await (await fetch(`http://${real}/emulator/v1/projects/${project}/oobCodes`)).json()).oobCodes.map((c) => ({ email: c.email, mode: MODES[c.requestType], code: c.oobCode }));
    const knows = async (email) => {
      const res = await fetch(`http://${real}/identitytoolkit.googleapis.com/v1/projects/${project}/accounts:lookup`, { method: 'POST', headers: { authorization: 'Bearer owner', 'content-type': 'application/json' }, body: JSON.stringify({ email: [email] }) });
      return !!(await res.json()).users?.length;
    };
    /** Forgets everybody from the last run. Their emails stay in the tool's list, so those count as read. */
    const clear = async () => {
      await fetch(`http://${real}/emulator/v1/projects/${project}/accounts`, { method: 'DELETE', headers: { authorization: 'Bearer owner' } });
      for (const m of await mails()) read.add(m.code);
    };
    const ask = async (what, body) => (await fetch(`http://${real}/identitytoolkit.googleapis.com/v1/accounts:${what}?key=emulator`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ returnSecureToken: true, ...body }) })).json();
    return { read, heard, ask, mails, knows, clear, options: { key: 'emulator', fetch: (url, init) => { heard.push(init.body); return fetch(url, init); } } };
  }

  const people = new Map(); // email -> { password, idToken, verified, at }
  const codes = []; // { email, mode, code, type, language, used }
  let broken = false;
  let authorized = HOME; // the addresses that a link may lead to afterwards
  const no = (message, code = 400) => ({ code, error: { code, message } });
  const does = {
    signUp({ email, password }) {
      if (people.has(email)) return no('EMAIL_EXISTS');
      people.set(email, { password, idToken: crypto.randomUUID(), verified: false, at: Date.now() });
      return { email, idToken: people.get(email).idToken };
    },
    signInWithPassword({ email, password }) {
      const p = people.get(email);
      return p && p.password === password ? { email, idToken: p.idToken } : no('INVALID_LOGIN_CREDENTIALS');
    },
    sendOobCode({ requestType: type, email, idToken, continueUrl }, language) {
      if (continueUrl && !continueUrl.startsWith(authorized)) return no('UNAUTHORIZED_DOMAIN : Domain not allowlisted by project');
      const to = email ?? [...people].find(([, p]) => p.idToken === idToken)?.[0];
      if (!people.has(to)) return no('EMAIL_NOT_FOUND');
      codes.push({ email: to, type, mode: MODES[type], code: crypto.randomBytes(40).toString('base64url'), language, after: continueUrl, used: false });
      return { email: to };
    },
    resetPassword({ oobCode, newPassword }) {
      const c = codes.find((x) => x.code === oobCode && !x.used);
      if (!c || (newPassword && c.type !== 'PASSWORD_RESET')) return no('INVALID_OOB_CODE');
      if (newPassword) { c.used = true; Object.assign(people.get(c.email), { password: newPassword, verified: true, at: Date.now(), idToken: crypto.randomUUID() }); }
      return { email: c.email, requestType: c.type };
    },
    update({ oobCode, idToken, password }) {
      if (idToken) {
        const p = [...people.values()].find((x) => x.idToken === idToken);
        return p ? (Object.assign(p, { password, at: Date.now() }), {}) : no('INVALID_ID_TOKEN');
      }
      const c = codes.find((x) => x.code === oobCode && !x.used && x.type === 'VERIFY_EMAIL');
      if (!c) return no('INVALID_OOB_CODE');
      c.used = true;
      people.get(c.email).verified = true;
      return { email: c.email, emailVerified: true };
    },
    lookup({ idToken }) {
      const found = [...people].find(([, p]) => p.idToken === idToken);
      return found ? { users: [{ email: found[0], emailVerified: found[1].verified, passwordUpdatedAt: found[1].at }] } : no('INVALID_ID_TOKEN');
    },
    delete({ idToken }) {
      const who = [...people].find(([, p]) => p.idToken === idToken)?.[0];
      if (who) for (const c of codes) if (c.email === who) c.used = true; // links to an entry that is gone don't work
      return who ? (people.delete(who), {}) : no('INVALID_ID_TOKEN');
    },
  };
  return {
    read, heard,
    /** Asks this Firebase something directly, as its own pages do, or a stranger with the public key. */
    ask: async (what, body) => does[what](body),
    mails: async () => codes,
    knows: async (email) => people.has(email),
    break: (yes) => { broken = yes; },
    authorize: (address) => { authorized = address; },
    options: {
      key: 'stand-in', home: HOME,
      async fetch(url, { headers, body }) {
        heard.push(body);
        if (broken) throw new TypeError('fetch failed');
        const answer = does[String(url).match(/accounts:(\w+)\?key=stand-in$/)[1]](JSON.parse(body), headers['X-Firebase-Locale']);
        return new Response(JSON.stringify(answer), { status: answer.code ?? 200 });
      },
    },
  };
}
