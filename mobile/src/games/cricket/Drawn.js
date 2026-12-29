/**
 * The drawn players: invented people, inked by hand, cut out of their paper (docs/cricket-players-art.md). They stand in
 * front of the colours of the side and a layer of pen doodles, so one drawing fits the cards of both formats.
 *
 * `w`, `h`: the size of the picture. `look`: [x, y, w, h], the part that has to be seen at any shape of card, which is the
 * face and what the hands do. `whole`: the figure ends inside the picture (a dive); without it the body runs on below.
 */
import { memo, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

const DOODLES = require('../../../assets/cricketers/drawn/doodles.webp');

export const DRAWN = {
  'rudran-velar': { source: require('../../../assets/cricketers/drawn/rudran-velar.webp'), w: 440, h: 760, look: [0, 0, 440, 222] },
  'tavion-bexley': { source: require('../../../assets/cricketers/drawn/tavion-bexley.webp'), w: 760, h: 541, look: [90, 0, 600, 300] },
  'ewan-marrick': { source: require('../../../assets/cricketers/drawn/ewan-marrick.webp'), w: 760, h: 579, look: [250, 0, 510, 400], whole: true },
};

/** Where a drawing goes in a room of this shape: as large as it can be with everything in `look` in view. */
export function placed({ w, h, look: [x, y, lw, lh], whole }, room) {
  const air = 0.04 * Math.min(room.w, room.h);
  const scale = Math.min((room.w - air) / lw, (room.h - air) / lh);
  const width = w * scale;
  const height = h * scale;
  const free = room.h - lh * scale;
  let top = Math.min(free / 2, room.h * 0.08) - y * scale;
  if (whole) top = height <= room.h ? (room.h - height) / 2 : Math.max(top, room.h - height);
  else if (top + height < room.h) top = room.h - height; // the cut edge of the body never shows
  let left = room.w / 2 - (x + lw / 2) * scale;
  if (width <= room.w) left = (room.w - width) / 2;
  return { position: 'absolute', left, top, width, height };
}

/** `side`: { main, deep } the colours behind it. `room`: { w, h }; it is measured where nobody says it. */
export default memo(function Drawn({ of, side, room }) {
  const [seen, setSeen] = useState(null);
  const space = room ?? seen;
  const at = space && placed(of, space);
  const drop = space && Math.max(1.5, space.w * 0.016);
  return (
    <View style={StyleSheet.absoluteFill} onLayout={room ? undefined : (e) => setSeen({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      <LinearGradient colors={[side.trim, side.main, side.deep]} locations={[0, 0.42, 1]} start={{ x: 0.9, y: 0 }} end={{ x: 0.2, y: 1 }} style={StyleSheet.absoluteFill} />
      <Image source={DOODLES} style={[StyleSheet.absoluteFill, { width: '100%', height: '100%', opacity: 0.6 }]} tintColor="#fff8e8" resizeMode="cover" fadeDuration={0} />
      {at && <Image source={of.source} style={[at, { left: at.left + drop, top: at.top + drop, opacity: 0.5 }]} tintColor={side.deep} fadeDuration={0} />}
      {at && <Image source={of.source} style={at} fadeDuration={0} />}
    </View>
  );
});
