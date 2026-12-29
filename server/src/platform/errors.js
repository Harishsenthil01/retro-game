// Everything the server says no with. The message is a sentence for the player; `code` is for the app, which can act on it without
// reading sentences. Whatever isn't one of these is a mistake of ours: it is written to the log, and the player hears no details.

/** A rule of a game says no. The app shows the message. */
export class PlayError extends Error {
  constructor(message, status = 400, code) {
    super(message);
    this.expose = true;
    this.status = status;
    if (code) this.code = code;
  }
}

/** A request can't be done. `more` goes to the phone next to the message. */
export class HttpError extends Error {
  constructor(status, message, more = {}) {
    super(message);
    this.expose = true;
    this.status = status;
    const { code, ...rest } = more;
    if (code) this.code = code;
    this.more = rest;
  }
}

const BY_STATUS = { 400: 'invalid', 401: 'unauthenticated', 403: 'forbidden', 404: 'not_found', 409: 'conflict', 410: 'gone', 413: 'too_large', 429: 'too_many_requests', 503: 'unavailable' };

/** What the phone is told: { status, error, code, … }. The same for the web and for live messages. */
export function answerTo(e) {
  if (!e?.expose) return { status: 500, error: 'Something went wrong. Please try again.', code: 'server_error' };
  const status = e.status ?? 400;
  return { ...e.more, status, error: e.message, code: /^[a-z][a-z_]+$/.test(e.code ?? '') ? e.code : e.more || status !== 400 ? BY_STATUS[status] ?? 'invalid' : 'not_allowed' };
}
