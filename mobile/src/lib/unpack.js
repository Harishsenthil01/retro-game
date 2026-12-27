import { inflateSync, strFromU8 } from 'fflate';

/** What the socket says to the server at the start: this app can unpack. */
export const PACKS = { pack: 1 };

/** Large messages come packed, as one event `z` with [event, payload] in it (server/src/platform/packed.js). Everybody who listens for that event gets it as usual. */
export function unpack(socket) {
  socket.on('z', (data) => {
    let event, payload;
    try {
      [event, payload] = JSON.parse(strFromU8(inflateSync(new Uint8Array(data))));
    } catch (e) {
      console.log('[unpack]', e?.message ?? e);
      return;
    }
    for (const hear of socket.listenersAny()) hear(event, payload);
    for (const hear of [...socket.listeners(event)]) hear(payload);
  });
}
