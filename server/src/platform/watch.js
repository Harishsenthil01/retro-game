// Once an hour one line about how the server is doing, for the log of the host. It names nobody.
import { monitorEventLoopDelay } from 'node:perf_hooks';

const MB = 1e6;

/** How it is right now. `delay`: how long somebody's message had to wait at worst, because the server was busy. */
export function state({ io, relay, allowance, rooms, games }, delay) {
  const all = [rooms, ...Object.values(games).map((g) => g.rooms)];
  const { rss, heapUsed } = process.memoryUsage();
  return {
    phones: io.sockets.sockets.size,
    rooms: all.reduce((n, r) => n + r.rooms.size, 0),
    playing: all.reduce((n, r) => n + [...r.rooms.values()].filter((room) => r.inPlay(room)).length, 0),
    voices: relay.phones.size,
    voiceMB: Math.round(allowance.used / MB),
    memoryMB: Math.round(rss / MB),
    heapMB: Math.round(heapUsed / MB),
    ...(delay ? { waitMs: Math.round(delay.percentile(99) / MB), worstMs: Math.round(delay.max / MB) } : {}),
  };
}

export function watch(app, { every = 3600_000, say = console.log } = {}) {
  const delay = monitorEventLoopDelay({ resolution: 20 });
  delay.enable();
  const timer = setInterval(() => {
    say(`status ${Object.entries(state(app, delay)).map(([k, v]) => `${k}=${v}`).join(' ')}`);
    delay.reset();
  }, every);
  timer.unref();
  return () => { clearInterval(timer); delay.disable(); };
}
