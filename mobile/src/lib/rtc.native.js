import { PermissionsAndroid, Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';
import { tr } from '../platform/language';

// Voice needs native code. In Expo Go (no native WebRTC) these stay empty and the mic button hides.
let W = {};
let InCallManager = null;
try {
  W = require('react-native-webrtc');
  InCallManager = require('react-native-incall-manager').default;
} catch {
  W = {};
}

export const { RTCIceCandidate, RTCPeerConnection, RTCSessionDescription, mediaDevices } = W;

/** A part of our own (modules/voice-relay): the way over the game server, and on Android the sound of voices. */
const Relay = requireOptionalNativeModule('VoiceRelay');

const LOUDER = 1.6; // on the loudspeaker: a phone on the table is further away than one at the ear
const voices = new Map();

/**
 * Voices come out of the loudspeaker (it's a table game), not the earpiece, and out of a headset, by cable or Bluetooth, if
 * there is one. An iPhone does that by itself: that is what 'video' stands for here. On Android the loudspeaker is only lent to
 * an app, so our own part (Sound.kt) looks after it: `keep` when somebody starts to talk, `rest` when it is quiet again.
 */
export const audioOut = {
  start() {
    try { InCallManager?.start({ media: 'video', auto: false }); } catch {}
    try { Relay?.sound?.('start'); } catch {}
  },
  stop() {
    try { Relay?.sound?.('stop'); } catch {}
    try { InCallManager?.stop(); } catch {}
  },
  keep() {
    try { Relay?.sound?.('keep'); } catch {}
    setTimeout(() => { for (const track of voices.values()) loud(track); }, 400); // by then it is known where the sound goes
  },
  rest() {
    try { Relay?.sound?.('rest'); } catch {}
  },
  attach(id, track) { // remote audio plays by itself on iOS and Android
    voices.set(id, track);
    loud(track);
  },
  detach(id) { voices.delete(id); },
  /** { volume: 0 to 1, out: 'speaker' | 'headset' | 'earpiece' }, or null where the phone doesn't tell. */
  loudness() {
    try { return Relay?.loudness?.() ?? null; } catch { return null; }
  },
  setLoudness(volume) {
    try { Relay?.setLoudness?.(volume); } catch {}
  },
};

function loud(track) {
  try { track._setVolume?.(audioOut.loudness()?.out === 'headset' ? 1 : LOUDER); } catch {}
}

/** The way over the game server for voices that can't go directly, on Android and iPhone. */
export const voiceRelay = Relay && {
  open: ({ server, token, peer, line }) => Relay.open(`${server.replace(/^http/, 'ws')}/voice`, token, peer, line),
  close: ({ peer, line }) => Relay.close(peer, line),
};

/** Ask for the microphone. iOS asks on first use by itself. */
export async function askMic() {
  if (Platform.OS !== 'android') return true;
  const res = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO, {
    title: tr('common.voice.ask'),
    message: tr('common.voice.ask.text'),
    buttonPositive: tr('common.voice.ask.yes'),
    buttonNegative: tr('common.voice.ask.no'),
  });
  return res === PermissionsAndroid.RESULTS.GRANTED;
}
