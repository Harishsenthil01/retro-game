// Passwords are kept as Argon2id, with the strength OWASP asks for (19 MB of memory, two passes): whoever steals the database needs
// that much for every single guess. It is done beside the game, so nobody's match waits for it.
//
// Until 29 December 2026 they were kept with bcrypt. Those still open their accounts, and become Argon2id at the next sign-in
// (`old`). If the Argon2 package can't be loaded somewhere, bcrypt does the work as before.
const argon = await import('@node-rs/argon2').then((m) => m.default ?? m).catch(() => null);
const native = await import('bcrypt').catch(() => null);
const { default: bcrypt } = native ?? await import('bcryptjs');

const STRENGTH = { algorithm: 2, memoryCost: 19_456, timeCost: 2, parallelism: 1 }; // 2: Argon2id
const COST = 10; // bcrypt
export const kind = argon ? 'argon2id' : native ? 'bcrypt' : 'bcrypt, slow';
export const hash = (word) => (argon ? argon.hash(word, STRENGTH) : bcrypt.hash(word, COST));
export const matches = async (word, hashed) => {
  if (String(hashed).startsWith('$argon2')) return argon ? argon.verify(hashed, word) : false;
  return bcrypt.compare(word, hashed);
};
/** Should this one be made anew, now that its word is known? */
export const old = (hashed) => Boolean(argon) && !String(hashed).startsWith(`$argon2id$v=19$m=${STRENGTH.memoryCost},t=${STRENGTH.timeCost},p=${STRENGTH.parallelism}$`);

/** Words that are tried first by whoever wants to get in. */
const COMMON = new Set(['password', 'password1', 'password123', '12345678', '123456789', '1234567890', '11111111', '00000000', 'qwerty123', 'qwertyuiop', 'iloveyou', 'abcd1234', 'abc12345', 'admin123', 'welcome1', 'india123', 'cricket1', 'retrogame']);
export const LEAST = 8;
/** Why this can't be a new password, or null. */
export function weak(word, username = '') {
  if (word.length < LEAST || word.length > 100) return 'Password must be at least 8 characters.';
  const low = word.toLowerCase();
  if (COMMON.has(low) || /^(.)\1+$/.test(low) || (username && low === username.toLowerCase())) return 'That password is too easy to guess. Please choose another one.';
  return null;
}
