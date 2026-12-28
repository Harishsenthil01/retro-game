/**
 * Who has chosen which picture. Every list of players that comes from the server says it, for rooms as well as for friends;
 * it is kept here by name, so that a name shows its picture wherever it stands (kit, Avatar), in every game.
 */
import { useSyncExternalStore } from 'react';

const faces = new Map(); // name -> id of the picture
const listeners = new Set();
const listen = (tell) => { listeners.add(tell); return () => listeners.delete(tell); };

/** [{ username, avatar }] as the server sends them; without a picture means that there is none (any more). */
export function noteFaces(people) {
  let news = false;
  for (const p of people ?? []) {
    if (!p?.username) continue;
    const face = p.avatar ?? null;
    if ((faces.get(p.username) ?? null) === face) continue;
    if (face) faces.set(p.username, face);
    else faces.delete(p.username);
    news = true;
  }
  if (news) listeners.forEach((tell) => tell());
}
export const useFace = (name) => useSyncExternalStore(listen, () => faces.get(name) ?? null, () => null);
