import { useEffect, useState } from 'react';
import { Animated, Image, StyleSheet, View } from 'react-native';
import Text from '../lib/Text';
import Fit from '../lib/Fit';
import RoleIcon from './RoleIcon';
import { paletteOf, roleName } from '../lib/roles';
import { money } from '../lib/format';
import { F } from '../lib/theme';

// Card sizes, as "em" units like a real deck: 6.4 × 9.
export const CARD_EM = { xxs: 6.2, xs: 7.5, sm: 10, tile: 12, md: 15, lg: 21, xl: 30 };
/** `size`: one of these names, or the size of an em. */
const emOf = (size) => (typeof size === 'number' ? size : CARD_EM[size]);
export const cardSize = (size) => ({ w: 6.4 * emOf(size), h: 9 * emOf(size) });

// Drawn by art/raja/cards.mjs: a front for every colour and a jewel for every icon a role can have.
const FRONT = {
  gold: require('../../assets/raja/front-gold.jpg'), rose: require('../../assets/raja/front-rose.jpg'), teal: require('../../assets/raja/front-teal.jpg'), blue: require('../../assets/raja/front-blue.jpg'), slate: require('../../assets/raja/front-slate.jpg'),
  violet: require('../../assets/raja/front-violet.jpg'), orange: require('../../assets/raja/front-orange.jpg'), green: require('../../assets/raja/front-green.jpg'), red: require('../../assets/raja/front-red.jpg'), cyan: require('../../assets/raja/front-cyan.jpg'),
};
const JEWEL = {
  crown: require('../../assets/raja/crown.png'), tiara: require('../../assets/raja/tiara.png'), scroll: require('../../assets/raja/scroll.png'), shield: require('../../assets/raja/shield.png'), mask: require('../../assets/raja/mask.png'), gem: require('../../assets/raja/gem.png'),
  sword: require('../../assets/raja/sword.png'), lotus: require('../../assets/raja/lotus.png'), star: require('../../assets/raja/star.png'), coin: require('../../assets/raja/coin.png'), key: require('../../assets/raja/key.png'), castle: require('../../assets/raja/castle.png'),
};
const BACK = require('../../assets/raja/back.jpg');
const LIGHT = require('../../assets/raja/light.png');

/** Soft golden light behind a card `h` high. */
export const CardLight = ({ h }) => <Image source={LIGHT} fadeDuration={0} style={{ position: 'absolute', width: h * 1.75, height: h * 1.75, left: h * (0.3556 - 0.875), top: h * (0.5 - 0.875) }} />;

/** A playing card that flips (3D) between its face and the royal back. On the small plate: the amount, or else the rank. */
export default function RoleCard({ role, rank, size = 'sm', faceDown = false, showAmount = true }) {
  const em = emOf(size);
  const { w, h } = cardSize(size);
  const down = faceDown || !role;
  const [flip] = useState(() => new Animated.Value(down ? 1 : 0));
  useEffect(() => {
    Animated.spring(flip, { toValue: down ? 1 : 0, useNativeDriver: true, friction: 7, tension: 60 }).start();
  }, [down, flip]);
  const front = flip.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '180deg'] });
  const back = flip.interpolate({ inputRange: [0, 1], outputRange: ['-180deg', '0deg'] });
  const face = [st.face, { width: w, height: h, borderRadius: 0.57 * em }];
  const picture = { width: w, height: h, borderRadius: 0.57 * em };
  const foot = showAmount && role ? money(role.amount) : rank;

  return (
    <View style={{ width: w, height: h }}>
      {role && (
        <Animated.View style={[face, { transform: [{ perspective: 900 }, { rotateY: front }] }]}>
          <Image source={FRONT[role.color] ?? FRONT.slate} fadeDuration={0} style={picture} />
          <Image source={JEWEL[role.icon] ?? JEWEL.star} fadeDuration={0} style={{ position: 'absolute', left: 1.1 * em, top: 1.42 * em, width: 4.2 * em, height: 4.2 * em }} />
          <View style={[st.plate, { left: 0.62 * em, right: 0.62 * em, top: 5.72 * em, height: 1.76 * em }]}>
            <Fit style={[st.name, { fontSize: 1.18 * em, lineHeight: 1.6 * em }]} min={0.5}>{roleName(role).toUpperCase()}</Fit>
          </View>
          {foot != null && (
            <View style={[st.plate, { left: 1.55 * em, right: 1.55 * em, top: 7.5 * em, height: 1.15 * em }]}>
              <Fit style={[st.amount, { fontSize: 0.92 * em, lineHeight: 1.15 * em }]} min={0.6}>{foot}</Fit>
            </View>
          )}
        </Animated.View>
      )}
      <Animated.View style={[face, { transform: [{ perspective: 900 }, { rotateY: back }] }]}>
        <Image source={BACK} fadeDuration={0} style={picture} />
      </Animated.View>
    </View>
  );
}

/** Small pill with a role's icon and name. `mark`: a sign after it. */
export function RoleChip({ role, small, mark }) {
  const p = paletteOf(role);
  return (
    <View style={[st.chip, { backgroundColor: p.soft, borderColor: p.main }, small && { paddingVertical: 3, paddingHorizontal: 9 }]}>
      <RoleIcon icon={role.icon} size={small ? 13 : 15} color={p.main} strokeWidth={2.6} />
      <Text style={{ fontFamily: F.uiX, fontSize: small ? 12.5 : 14, color: p.ink }}>{roleName(role)}{mark}</Text>
    </View>
  );
}

const st = StyleSheet.create({
  face: { position: 'absolute', top: 0, left: 0, backfaceVisibility: 'hidden', backgroundColor: '#2a1206', shadowColor: '#000', shadowOpacity: 0.55, shadowRadius: 9, shadowOffset: { width: 0, height: 6 }, elevation: 8 },
  plate: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  name: { fontFamily: F.display, color: '#fff1c9', textAlign: 'center', letterSpacing: 0.4, textShadowColor: 'rgba(0,0,0,0.7)', textShadowRadius: 2, textShadowOffset: { width: 0, height: 1 } },
  amount: { fontFamily: F.num, color: '#ffdf8a', textAlign: 'center' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 4, paddingHorizontal: 11, borderRadius: 99, borderWidth: 1.5 },
});
