/**
 * Somebody's session on this phone: its tokens (lib/api.js; the lasting one in the phone's secure keystore), the saved copy
 * of their account that opens the app without internet, and their settings.
 */
import { endSession, setSession } from '../../lib/api';
import * as repo from '../../db/repo';
import { forgetLanguage } from '../language/LanguagePreferenceService';
import { dropSettings } from '../settings/AccountSettings';
import { forgetGoogle } from './GoogleAuthService';

export async function openSession(result) {
  await repo.cacheClear().catch(() => {}); // never show one account's saved data to another
  await setSession(result);
}

/** A new token for the same person, after a new name or password. */
export const renewSession = (result) => setSession(result);

export async function closeSession() {
  endSession();
  await setSession(null); // out of the keystore
  await repo.cacheClear().catch(() => {});
  await dropSettings();
  await forgetLanguage();
  await forgetGoogle();
}
