/** The people at the desk: a name tag for everyone else, and the line with your name on your own sheet. */
import { memo, useEffect, useState } from 'react';
import { Animated, View } from 'react-native';
import Text from '../../lib/Text';
import { Avatar } from '../../kit';
import { MicButton, TalkBadge } from '../../kit/Voice';
import { useVoice } from '../../state/voice';
import { shortName } from '../../platform/computer/AIPlayerFactory';
import { tr } from '../../platform/language';
import { Cross } from './Paper';
import { fitLabel } from './fit';
import { INK, NOTE, PAPER, RED } from './theme';

const { f, c } = PAPER;
const paper = { borderWidth: 1.8, borderColor: INK, borderRadius: 11, borderTopRightRadius: 5, borderBottomLeftRadius: 6 };

/** Shows for a moment that this player's sheet was marked too. */
function Marked() {
  const [a] = useState(() => new Animated.Value(0));
  const [on, setOn] = useState(false);
  useEffect(() => {
    setOn(true);
    const run = Animated.sequence([Animated.spring(a, { toValue: 1, speed: 20, bounciness: 12, useNativeDriver: true }), Animated.delay(420), Animated.timing(a, { toValue: 0, duration: 220, useNativeDriver: true })]);
    run.start();
    return () => run.stop();
  }, [a]);
  return <Animated.View pointerEvents="none" style={{ position: 'absolute', right: -7, top: -11, width: 25, height: 25, borderRadius: 13, backgroundColor: '#fff', borderWidth: 1.5, borderColor: INK, opacity: a, transform: [{ scale: a }] }}><View style={{ position: 'absolute', left: 2, top: 2 }}><Cross size={18} color={RED} on={on} /></View></Animated.View>;
}

/**
 * Somebody else: a name tag with their picture on its upper edge (`seat`: see layout.js). How far they are is not on it,
 * and this phone doesn't know it either: that shows when the match is over.
 * short   computers go by their short name: the picture says that they are one
 * marked  the number that has just been crossed out on their sheet, for a moment
 */
/** How much room the name has on a tag. */
export const nameRoom = ({ w, bar }) => (bar ? w - 56 : w - 12);
export const Seat = memo(function Seat({ id, seat, name, short, online, missing, active, left, marked, index = 0 }) {
  const { x, y, w, h, bar } = seat;
  const face = bar ? 26 : seat.face;
  const gone = left && tr('bingo.seat.left');
  const shown = short ? shortName(name) : name;
  const font = fitLabel(shown, nameRoom(seat), bar || h > 38 ? 15 : 14, 8.6);
  const picture = !left && <Avatar name={name} size={face} ring={bar ? undefined : INK} online={online ? undefined : false} missing={missing} />;
  const title = <Text style={{ fontFamily: f.uiBold, fontSize: font, lineHeight: 19, color: INK, textAlign: 'center' }} numberOfLines={1}>{shown}</Text>;
  return (
    <View
      style={[paper, { position: 'absolute', left: x, top: y, width: w, height: h, backgroundColor: active ? NOTE : '#fffdf6', opacity: left ? 0.6 : 1, transform: [{ rotate: `${bar ? 0 : (index % 2 ? 1 : -1) * 0.9}deg` }], boxShadow: active ? '0px 0px 0px 4px rgba(255,224,102,0.55), 2px 5px 8px rgba(60,35,10,0.35)' : '2px 4px 7px rgba(60,35,10,0.35)' }, bar || left ? { flexDirection: bar ? 'row' : 'column', alignItems: 'center', justifyContent: 'center', gap: bar ? 7 : 0, paddingHorizontal: 5 } : { justifyContent: 'flex-end', paddingHorizontal: 4, paddingBottom: 1 }]}
      accessible
      accessibilityLabel={[name, left && tr('common.leftMatch'), active && tr('common.hasTurn'), !online && !left && tr('common.offline.tag')].filter(Boolean).join(', ')}
    >
      {bar ? picture : <View style={{ position: 'absolute', left: (w - face) / 2 - 2, top: -seat.over - 2 }}>{picture}</View>}
      {title}
      {gone && <Text style={{ fontFamily: f.uiBold, fontSize: 11, lineHeight: 14, color: c.faint }} numberOfLines={1}>{gone}</Text>}
      <TalkBadge userId={id} size={22} style={{ position: 'absolute', left: bar ? 22 : w / 2 + face / 2 - 9, top: bar ? -11 : -seat.over - 7 }} />
      {marked != null && !left && <Marked key={marked} />}
    </View>
  );
});

/** You, at the bottom of your sheet: picture, name, and your mic next to it. */
export function MyLine({ rect, table, name, active }) {
  const tight = rect.w < 300;
  const tiny = rect.w < 230; // the smallest phones: the name needs the room more than the picture
  const compact = tight || name.length > 11;
  const mic = useVoice()?.available ? 35 + (compact ? 50 : 104) : 0;
  const font = fitLabel(name, rect.w - (tiny ? 0 : 33) - mic - 34, 16, 8.6);
  return (
    <View style={{ position: 'absolute', left: rect.x, top: rect.y, width: rect.w, height: rect.h, flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 4 }}>
      {!tiny && <Avatar name={name} size={27} />}
      <View style={[{ flexShrink: 1, minWidth: 0, paddingHorizontal: 6, borderRadius: 6 }, active && { backgroundColor: NOTE }]}><Text style={{ fontFamily: f.uiBold, fontSize: font, lineHeight: 22, color: INK }} numberOfLines={1}>{name}</Text></View>
      <View style={{ flex: 1 }} />
      <MicButton room={table} size={35} compact={compact} />
    </View>
  );
}
