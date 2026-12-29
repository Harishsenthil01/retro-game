import { log } from './platform/log.js';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';
import { stayAwake } from './platform/awake.js';
import { kind } from './platform/passwords.js';
import { watch } from './platform/watch.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT) || 4000;
const dataDir = process.env.DATA_DIR || path.resolve(here, '../data/pgdata');

const app = await createApp({ dataDir });
const { server, store, restored } = app;

server.listen(port, '0.0.0.0', () => {
  log.info(`Retro Game server on http://localhost:${port}  (db: ${store.kind}, restored rooms: ${restored}, password check: ${kind})`);
  if (process.env.NODE_ENV === 'production' && !process.env.JWT_SECRET) {
    log.warn('JWT_SECRET is not set; using a secret stored in the database.');
  }
  stayAwake();
  watch(app);
});

// The end: save every match first. The host gives 30 seconds for it.
let ending = false;
async function end(code) {
  if (ending) return;
  ending = true;
  setTimeout(() => process.exit(code), 20_000).unref();
  const saved = await app.stop().catch((e) => log.error('not everything was saved:', e.message));
  log.info(saved === null ? 'The end. A newer server has the rooms.' : `The end. Rooms saved: ${saved ?? '?'}`);
  process.exit(code);
}
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => end(0));
// A mistake nobody caught. One that only concerns a single answer is written down; after any other the server starts afresh.
process.on('unhandledRejection', (e) => log.error('nobody caught:', e));
process.on('uncaughtException', (e) => { log.error('the server has to start again:', e); end(1); });
