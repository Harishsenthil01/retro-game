// Checking a password takes a lot of work on purpose. Written in JavaScript it holds up everybody's match meanwhile, on a small
// server for seconds. The same sum in C takes less than half the time and is done beside the game. If that package can't be
// installed somewhere, the slower one does the same; both read each other's passwords.
const native = await import('bcrypt').catch(() => null);
const { default: bcrypt } = native ?? await import('bcryptjs');

const COST = 10;
export const kind = native ? 'native' : 'javascript';
export const hash = (word) => bcrypt.hash(word, COST);
export const matches = (word, hashed) => bcrypt.compare(word, hashed);
