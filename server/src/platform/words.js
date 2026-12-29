// What may be written. Children play here too, so the plain insults are covered with dots, in letters as well as in the usual disguises
// ("sh1t"). It is no judge: for everything else there is blocking and reporting. BLOCKED_WORDS adds words of your own, with commas.
const LIST = `fuck fucker fucking motherfucker shit bullshit bitch bastard asshole dick pussy cunt whore slut
chutiya madarchod behenchod bhenchod bhosdike gaandu randi harami
otha punda thevidiya koothi baadu sunni mayiru`.split(/\s+/);

const DISGUISE = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', '@': 'a', $: 's', '!': 'i' };
const plain = (word) => word.toLowerCase().replace(/[01345 7@$!]/g, (c) => DISGUISE[c] ?? c).replace(/(.)\1{2,}/g, '$1');
const bad = new Set([...LIST, ...(process.env.BLOCKED_WORDS ?? '').toLowerCase().split(',').map((w) => w.trim()).filter(Boolean)]);
const isBad = (word) => { const p = plain(word); return bad.has(p) || bad.has(p.replace(/(.)\1+/g, '$1')) || (p.endsWith('s') && bad.has(p.slice(0, -1))); };

/** Covers bad words, one by one; the rest of the text stays as it is. */
export const mild = (text) => text.replace(/[\p{L}\p{M}\p{N}@$!]+/gu, (word) => { const core = word.replace(/!+$/, ''); return isBad(core) ? '•'.repeat(Math.min(core.length, 6)) + word.slice(core.length) : word; });

/** Whether there is one in a name. A name is one word, so it is also taken apart where a new word begins: Big_Shit, BigShit7. */
export const rude = (name) => {
  const text = String(name ?? '');
  return mild(text) !== text || text.split(/[_\s.'’-]+|(?<=\p{Ll})(?=\p{Lu})|(?<=\p{L})(?=\d+$)/u).some((part) => part && isBad(part));
};

/** A text as it is kept: no signs that hide something or turn other text round, no walls of empty lines, not too long. Empty: nothing is left. */
export function tidy(text, most) {
  return mild(String(typeof text === 'string' ? text : '').normalize('NFC')
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u200b\u200e\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, ' ')
    .replace(/(\p{M}{4})\p{M}+/gu, '$1').replace(/\n{3,}/g, '\n\n').trim().slice(0, most).trim());
}

/** Said with one tap, and read by everybody in their own language (mobile/src/platform/language/dictionary/chat.js). */
export const QUICK = ['hello', 'luck', 'well', 'hurry', 'wow', 'oops', 'again', 'bye'];
