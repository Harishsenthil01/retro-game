// Keeps the server from falling asleep while people may want to play.
//
// Render puts a free server to sleep after 15 minutes without a visitor, and then the first player waits up to a minute. So the
// server visits itself every 10 minutes, at its own public address (RENDER_EXTERNAL_URL, which Render sets; anywhere else
// nothing happens here). At night it is left to sleep, for two reasons: hardly anybody plays then, and all free services of a
// Render account share 750 hours a month. Day and night would be up to 744, and beyond 750 Render stops every one of them
// until the next month.
//
//   REST_HOURS   when it may sleep, by the clock in India: "3-6" is the default, "" is never (for a paid server)

const EVERY = 10 * 60_000;
const INDIA = 5.5 * 3600_000;

/** Is it one of the hours to rest? `hours`: "3-6", or "23-5" across midnight. Anything that isn't two hours means never. */
export function resting(hours, now = Date.now()) {
  const [, from, to] = String(hours ?? '').match(/^\s*(\d{1,2})\s*-\s*(\d{1,2})\s*$/) ?? [];
  if (from === undefined) return false;
  const hour = new Date(now + INDIA).getUTCHours();
  return Number(from) <= Number(to) ? hour >= Number(from) && hour < Number(to) : hour >= Number(from) || hour < Number(to);
}

/** Starts it, and gives back how to stop it. Without a public address there is nothing to do. */
export function stayAwake({ url = process.env.RENDER_EXTERNAL_URL, hours = process.env.REST_HOURS ?? '3-6', every = EVERY, visit = fetch, now = Date.now } = {}) {
  if (!url) return () => {};
  const timer = setInterval(() => {
    if (!resting(hours, now())) visit(`${url}/api/health`, { signal: AbortSignal.timeout(30_000) }).catch(() => {}); // the next one will do
  }, every);
  timer.unref();
  return () => clearInterval(timer);
}
