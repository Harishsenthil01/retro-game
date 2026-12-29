import { Platform } from 'react-native';

/**
 * Sign in with Apple, in Apple's own window. Apple wants it in every app that has Google's button (App Review Guidelines, 4.8),
 * so it is on iPhones and iPads only. As with Google, only the server decides whether the token is right (server/src/apple.js).
 */
const apple = () => require('expo-apple-authentication');
export const appleHere = Platform.OS === 'ios';

/**
 * Resolves to { idToken, code, fullName }, or to null if the person closed the window. Apple tells the name only the very
 * first time. `code` is for the server, when an account is deleted.
 */
export async function askApple({ nonce }) {
  try {
    const { signInAsync, AppleAuthenticationScope: S } = apple();
    const { identityToken, authorizationCode, fullName } = await signInAsync({ requestedScopes: [S.FULL_NAME, S.EMAIL], nonce });
    if (!identityToken) throw new Error('no token');
    return { idToken: identityToken, code: authorizationCode, fullName: [fullName?.givenName, fullName?.familyName].filter(Boolean).join(' ') || undefined };
  } catch (e) {
    if (e?.code === 'ERR_REQUEST_CANCELED') return null;
    console.warn('Apple sign-in:', e?.code ?? e?.message);
    throw Object.assign(new Error('apple'), { reason: 'failed' });
  }
}
