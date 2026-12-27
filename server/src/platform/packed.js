// What the tables send is text with the same words again and again: packed it is a fifth of the size. The usual way
// (permessage-deflate) is taken out again by the network in front of the server, as on Render, so it is done here: the app says
// at the beginning that it can unpack (`pack`), and then gets one event, `z`, with [event, payload] in it.
// The other half is in mobile/src/lib/unpack.js.
import { deflateRawSync } from 'node:zlib';

const WORTH = 700; // characters; a smaller message would hardly get smaller

/** Sends to every phone of a player: packed to those that can take it, as it is to the others. */
export const sendTo = (io) => (userId, event, payload) => {
  const phones = [...(io.sockets.adapter.rooms.get(`user:${userId}`) ?? [])].map((id) => io.sockets.sockets.get(id)).filter(Boolean);
  if (!phones.length) return;
  const able = phones.filter((s) => s.data.packs);
  const text = able.length ? JSON.stringify([event, payload]) : '';
  const packed = text.length > WORTH ? deflateRawSync(text, { level: 4 }) : null;
  for (const s of phones) {
    if (packed && s.data.packs) s.emit('z', packed);
    else s.emit(event, payload);
  }
};
