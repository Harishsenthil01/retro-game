// What the server writes down. On a host one line of JSON for each event, so that its log can be searched; on a computer of our own
// plain words. Nothing secret gets in, even if somebody hands it over by mistake: fields with such names are left out, and whatever
// looks like a token or an address in a text is crossed out.
const SECRET = /pass|token|secret|authorization|cookie|api.?key|credential|email|private/i;
const HIDE = [[/\beyJ[\w-]{8,}\.[\w-]+\.[\w-]+/g, '[token]'], [/\bAIza[\w-]{20,}/g, '[key]'], [/[^\s@<>"']+@[^\s@<>"']+\.[a-z]{2,}/gi, '[address]'], [/(postgres(?:ql)?:\/\/)[^\s@]+@/gi, '$1[hidden]@']];
export const clean = (text) => HIDE.reduce((t, [what, instead]) => t.replace(what, instead), String(text));

function tidy(value, depth = 0) {
  if (value instanceof Error) return { message: clean(value.message), code: value.code, stack: clean(value.stack ?? '').split('\n').slice(1, 7).map((l) => l.trim()).join(' < ') };
  if (typeof value === 'string') return clean(value).slice(0, 2000);
  if (value === null || typeof value !== 'object') return value;
  if (depth > 3) return '…';
  if (Array.isArray(value)) return value.slice(0, 20).map((v) => tidy(v, depth + 1));
  return Object.fromEntries(Object.entries(value).filter(([k]) => !SECRET.test(k)).map(([k, v]) => [k, tidy(v, depth + 1)]));
}

const json = () => process.env.LOG_FORMAT === 'json' || (process.env.LOG_FORMAT !== 'text' && process.env.NODE_ENV === 'production');

/** `what` in a few words, then anything that belongs to it: an error, a text, or { fields }. */
function write(level, out, what, more) {
  if (!json()) return out(clean(what), ...more.map((m) => (m instanceof Error || typeof m === 'object' ? (m instanceof Error ? clean(m.stack ?? m.message) : tidy(m)) : clean(m))));
  const line = { at: new Date().toISOString(), level, event: clean(what).replace(/:$/, '') };
  for (const m of more) {
    if (m instanceof Error) line.error = tidy(m);
    else if (m && typeof m === 'object') Object.assign(line, tidy(m));
    else line.detail = line.detail ? `${line.detail} ${clean(m)}` : clean(m);
  }
  return out(JSON.stringify(line));
}
export const log = {
  info: (what, ...more) => write('info', (...x) => console.log(...x), what, more),
  warn: (what, ...more) => write('warn', (...x) => console.warn(...x), what, more),
  error: (what, ...more) => write('error', (...x) => console.error(...x), what, more),
};
