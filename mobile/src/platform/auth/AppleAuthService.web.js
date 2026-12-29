/** Only iPhones and iPads have it. In a browser the tests can answer for Apple (globalThis.retroApple), to look at the pages. */
export const appleHere = typeof globalThis.retroApple === 'function';
export const askApple = (start) => globalThis.retroApple(start);
