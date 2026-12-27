/**
 * How voices are sent, written into the description of a connection (SDP) before the other phone gets it. The
 * phone that receives a description sends the way it asks for.
 *
 *   fec   every packet carries a rough copy of the one before, so a lost one is hardly heard
 *   red   every packet carries a full copy of the one before: for few listeners, as it doubles the data
 *   dtx   while nobody says anything, hardly anything is sent. Most microphones are on without a word most of the time.
 *   ptime 40 ms of sound in every packet instead of 20: half as many packets, and each of them costs as much on the way as
 *         what is in it. For a voice that goes over the game server that decides how many can talk at once.
 *
 * And no reports about every single packet (transport-cc): they are made for video, and were nearly as many as the packets.
 */
const PACKET_MS = 40;
export function tune(sdp, { listeners = 1 } = {}) {
  const opus = sdp.match(/a=rtpmap:(\d+) opus\/48000\/2/i)?.[1];
  if (!opus) return sdp;
  const wish = { minptime: 10, useinbandfec: 1, usedtx: 1, stereo: 0, maxaveragebitrate: listeners > 4 ? 20000 : 24000 };
  const line = new RegExp(`a=fmtp:${opus} ([^\\r\\n]*)`);
  const now = Object.fromEntries((sdp.match(line)?.[1] ?? '').split(';').map((x) => x.trim().split('=')).filter(([k, v]) => k && v !== undefined));
  const fmtp = `a=fmtp:${opus} ${Object.entries({ ...now, ...wish }).map(([k, v]) => `${k}=${v}`).join(';')}`;
  let out = line.test(sdp) ? sdp.replace(line, fmtp) : sdp.replace(new RegExp(`(a=rtpmap:${opus} [^\\r\\n]*\\r?\\n)`), `$1${fmtp}\r\n`);
  out = out.replace(/a=(max)?ptime:\d+\r?\n/g, '').replace(new RegExp(`(a=fmtp:${opus} [^\\r\\n]*(\\r?\\n))`), `$1a=ptime:${PACKET_MS}$2`);
  out = out.replace(/a=rtcp-fb:\S+ transport-cc\r?\n/g, '').replace(/a=extmap:\S+ \S*transport-wide-cc\S*\r?\n/g, '');
  const red = out.match(/a=rtpmap:(\d+) red\/48000\/2/i)?.[1];
  if (red) {
    // The first one in the list is used.
    const first = listeners > 4 ? opus : red;
    out = out.replace(/(m=audio \d+ \S+)((?: \d+)+)/, (_, head, list) => `${head} ${[first, ...list.trim().split(' ').filter((x) => x !== first)].join(' ')}`);
  }
  return out;
}
