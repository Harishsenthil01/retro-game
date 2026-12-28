/**
 * An invitation that somebody has tapped: https://<server>/i/… into a room, /get/… to the app itself. It is kept on the phone
 * until it can be used, so it survives signing in, making an account and closing the app.
 */
import { Platform } from 'react-native';
import { secure } from '../../lib/storage';

const KEY = 'retro.invitation';
const LOOKED = 'retro.referrer';
const DAY = 86_400_000;
const listeners = new Set();
const TOKEN = /^[\w-]{20,300}$/;

export async function keepLink(kind, token) {
  if (!['i', 'get'].includes(kind) || !TOKEN.test(String(token))) return false;
  await secure.set(KEY, JSON.stringify({ kind, token, at: Date.now() }));
  listeners.forEach((tell) => tell());
  return true;
}
export const onLink = (tell) => { listeners.add(tell); return () => listeners.delete(tell); };

/** The invitation that waits, once: { kind, token }, or null. */
export async function takeLink() {
  const text = await secure.get(KEY).catch(() => null);
  if (!text) return null;
  await secure.del(KEY);
  try {
    const { kind, token, at } = JSON.parse(text);
    return Date.now() - at < 2 * DAY && TOKEN.test(token) ? { kind, token } : null;
  } catch {
    return null;
  }
}

/** Installed from Google Play through an invitation: Google passes on where the tap came from. It is asked once in the life of the app. */
export async function lookAtReferrer() {
  if (Platform.OS !== 'android' || (await secure.get(LOOKED).catch(() => 'x'))) return;
  await secure.set(LOOKED, '1');
  try {
    const { getInstallReferrerAsync } = require('expo-application');
    const [, kind, token] = decodeURIComponent(await getInstallReferrerAsync()).match(/invite=\/(i|get)\/([\w-]+)/) ?? [];
    if (kind) await keepLink(kind, token);
  } catch { /* not from the Play Store */ }
}
