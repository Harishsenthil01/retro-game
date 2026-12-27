import { WebSocketServer } from 'ws';

/**
 * The way of a voice when two phones can't reach each other directly, as on many mobile networks: over this server.
 * The phone passes WebRTC's own packets on, so they stay encrypted from phone to phone, and nothing is stored or
 * even readable here. It uses the same address and port as the game, so it works wherever the game does.
 *
 * GET /voice (WebSocket, `Authorization: Bearer <token>`), then binary messages in both directions:
 *   4 bytes  the other player's id: whom it is for, or on arrival whom it is from
 *   1 byte   the line (the game they are talking in), which only the phones look at
 *   the rest the packet, at most 1500 bytes
 */
export const RELAY_PATH = '/voice';
const HEAD = 5;
const PER_SECOND = 1200; // one voice is 50 packets a second to each listener
const FULL = 48_000; // bytes still waiting for a phone: old sound is worth less than new, so it is left out
const AROUND = 70; // what the network adds to every packet, in bytes
const MOST = 4; // connections of one player: a second phone, and an old one that hasn't been noticed as gone yet

/**
 * mates (a, b) → are they in a room together?   allowance: how much internet voices may use (platform/allowance.js)
 */
export function voiceRelay({ server, authenticate, mates, allowance = { spend: () => true } }) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 1500 + HEAD, perMessageDeflate: false });
  const phones = new Map(); // userId → its open connections

  server.on('upgrade', async (req, socket, head) => {
    const path = req.url?.split('?')[0] ?? '';
    if (path.startsWith('/socket.io')) return; // the game's own connection is Socket.IO's business
    socket.on('error', () => {});
    if (path !== RELAY_PATH) {
      socket.end('HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n');
      return;
    }
    const user = await authenticate((req.headers.authorization ?? '').replace(/^Bearer\s+/i, '')).catch(() => null);
    if (socket.destroyed) return;
    if (!user) {
      socket.end('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n');
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => join(user.id, ws));
  });

  function join(id, ws) {
    if (!phones.has(id)) phones.set(id, new Set());
    const mine = phones.get(id);
    mine.add(ws);
    if (mine.size > MOST) [...mine][0].terminate(); // the oldest one
    let second = 0;
    let count = 0;
    ws.isAlive = true;
    ws.on('pong', () => { ws.isAlive = true; });
    ws.on('error', () => {});
    ws.on('close', () => {
      const mine = phones.get(id);
      mine?.delete(ws);
      if (!mine?.size) phones.delete(id);
    });
    ws.on('message', (data, binary) => {
      if (!binary || data.length <= HEAD) return;
      const now = Math.floor(Date.now() / 1000);
      if (now !== second) [second, count] = [now, 0];
      if (++count > PER_SECOND) return;
      const to = data.readUInt32BE(0);
      const theirs = phones.get(to);
      if (!theirs || !mates(id, to)) return;
      data.writeUInt32BE(id, 0);
      for (const phone of theirs) {
        if (phone.readyState !== phone.OPEN || phone.bufferedAmount >= FULL || !allowance.spend(data.length + AROUND)) continue;
        together(phone);
        phone.send(data);
      }
    });
  }

  /** Packets for the same phone that arrive at the same moment leave together. That is most of the server's work with voices. */
  function together(phone) {
    const line = phone._socket;
    if (!line?.cork || line.writableCorked) return;
    line.cork();
    setImmediate(() => line.uncork());
  }

  // Hosts and mobile networks drop connections that are quiet for long, and a phone can vanish without a word.
  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (!ws.isAlive) {
        ws.terminate();
        continue;
      }
      ws.isAlive = false;
      ws.ping();
    }
  }, 25_000);
  heartbeat.unref();

  return {
    phones,
    /** Their account is gone, or they have to sign in again. */
    drop(id) {
      for (const phone of phones.get(id) ?? []) phone.terminate();
    },
    close() {
      clearInterval(heartbeat);
      for (const ws of wss.clients) ws.terminate();
      wss.close();
    },
  };
}
