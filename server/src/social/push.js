// Notifications for phones whose app is closed, through Firebase Cloud Messaging: it reaches Android, and iPhones too once
// Apple's key is stored in the Firebase project. It costs nothing.
//
//   FCM_SERVICE_ACCOUNT   the key file of a service account (Firebase → Project settings → Service accounts), as one line of
//                         JSON. Without it nothing is sent, and people find their invitations when they open the app.
import { log } from '../platform/log.js';
import jwt from 'jsonwebtoken';

const SCOPE = 'https://www.googleapis.com/auth/firebase.messaging';

/** What the notification says, in the language of whoever gets it. */
const WORDS = {
  invite: {
    en: ['{name} wants to play {game}', 'Tap to join the room.'],
    ta: ['{name} உங்களை {game} ஆட அழைக்கிறார்', 'அறையில் சேரத் தட்டவும்.'],
    hi: ['{name} आपके साथ {game} खेलना चाहते हैं', 'कमरे में आने के लिए टैप करें।'],
  },
  message: {
    en: ['{name} wrote to you', 'Tap to read it.'],
    ta: ['{name} உங்களுக்கு எழுதியுள்ளார்', 'படிக்கத் தட்டவும்.'],
    hi: ['{name} ने आपको लिखा है', 'पढ़ने के लिए टैप करें।'],
  },
  ask: {
    en: ['{name} wants to be your friend', 'Tap to answer.'],
    ta: ['{name} உங்கள் நண்பராக விரும்புகிறார்', 'பதிலளிக்கத் தட்டவும்.'],
    hi: ['{name} आपसे दोस्ती करना चाहते हैं', 'जवाब देने के लिए टैप करें।'],
  },
  accepted: {
    en: ['{name} is your friend now', 'Tap to play together.'],
    ta: ['{name} இப்போது உங்கள் நண்பர்', 'சேர்ந்து ஆடத் தட்டவும்.'],
    hi: ['{name} अब आपके दोस्त हैं', 'साथ खेलने के लिए टैप करें।'],
  },
};
const GAMES = {
  'raja-rani': ['Raja Rani', 'ராஜா ராணி', 'राजा रानी'], wwe: ['WWE Cards', 'WWE கார்ட்ஸ்', 'WWE कार्ड्स'], bingo: ['Paper Bingo', 'பேப்பர் பிங்கோ', 'पेपर बिंगो'],
  ace: ['Ace in Cards', 'ஏஸ் இன் கார்ட்ஸ்', 'ऐस इन कार्ड्स'], cricket: ['Cricket Cards', 'கிரிக்கெட் கார்ட்ஸ்', 'क्रिकेट कार्ड्स'],
};
export const gameName = (id, language) => (GAMES[id] ?? [id])[Math.max(0, ['en', 'ta', 'hi'].indexOf(language))] ?? id;
export function wordsFor(kind, language, { name = '', game = '' }) {
  const [title, body] = WORDS[kind][language] ?? WORDS[kind].en;
  const fill = (text) => text.replace('{name}', name).replace('{game}', gameName(game, language));
  return { title: fill(title), body: fill(body) };
}

export function createPush({ store, account = process.env.FCM_SERVICE_ACCOUNT, fetch: ask = fetch, now = Date.now } = {}) {
  let who = null;
  try {
    who = account ? JSON.parse(account) : null;
  } catch {
    log.error('FCM_SERVICE_ACCOUNT is not the JSON of a key file, so no notifications are sent.');
  }
  const on = Boolean(who?.client_email && who.private_key && who.project_id);
  let pass = null; // { token, until }

  async function permit() {
    if (pass && now() < pass.until) return pass.token;
    const assertion = jwt.sign({ scope: SCOPE }, who.private_key, { algorithm: 'RS256', issuer: who.client_email, audience: 'https://oauth2.googleapis.com/token', expiresIn: 3600 });
    const res = await ask('https://oauth2.googleapis.com/token', {
      method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, signal: AbortSignal.timeout(8000),
      body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }).toString(),
    });
    if (!res.ok) throw new Error(`Google answered ${res.status} to the service account`);
    const { access_token: token, expires_in: lasts } = await res.json();
    pass = { token, until: now() + (lasts - 120) * 1000 };
    return token;
  }

  /** An iPhone only knows its address at Apple. Firebase gives one of its own for it. */
  const known = new Map();
  async function addressOf(d, token) {
    if (d.platform !== 'ios' || !/^[0-9a-f]{64,200}$/i.test(d.token)) return d.token;
    if (known.has(d.token)) return known.get(d.token);
    const res = await ask('https://iid.googleapis.com/iid/v1:batchImport', {
      method: 'POST', headers: { authorization: `Bearer ${token}`, access_token_auth: 'true', 'content-type': 'application/json' }, signal: AbortSignal.timeout(8000),
      body: JSON.stringify({ application: 'com.rajarani.game', sandbox: false, apns_tokens: [d.token] }),
    });
    const address = res.ok ? (await res.json()).results?.[0]?.registration_token : null;
    if (!address) throw new Error(`no address for an iPhone (${res.status})`);
    if (known.size > 5000) known.clear();
    known.set(d.token, address);
    return address;
  }

  return {
    on,
    /** To every phone of a person. `link`: what opens when they tap it. Gives back how many were reached. */
    async send(userId, kind, words, link) {
      if (!on) return 0;
      const devices = await store.devices(userId);
      if (!devices.length) return 0;
      const person = await store.person(userId);
      const { title, body } = wordsFor(kind, person?.preferences?.language ?? 'en', words);
      const token = await permit();
      let reached = 0;
      await Promise.all(devices.map(async (d) => {
        const address = await addressOf(d, token).catch((e) => { log.error(e.message); return null; });
        if (!address) return;
        const res = await ask(`https://fcm.googleapis.com/v1/projects/${who.project_id}/messages:send`, {
          method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, signal: AbortSignal.timeout(8000),
          body: JSON.stringify({ message: {
            token: address, notification: { title, body }, data: { kind, link },
            android: { priority: 'HIGH', ttl: '3600s', notification: { channel_id: 'friends', tag: `${kind}-${link}` } },
            apns: { payload: { aps: { sound: 'default' } } },
          } }),
        });
        if (res.ok) reached++;
        else if (res.status === 404 || res.status === 403) await store.dropDevice(d.token); // the app is gone from that phone
        else log.error(`a notification was refused: ${res.status}`);
      }));
      return reached;
    },
  };
}
