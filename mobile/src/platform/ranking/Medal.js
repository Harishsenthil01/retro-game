/** The achievements as medals: struck metal with a rim, a face and a sign on it. Whatever isn't there yet is a dark blank. */
import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, Ellipse, LinearGradient, Path, RadialGradient, Stop } from 'react-native-svg';
import { Crown, Dices, Flame, Gamepad2, Gem, Medal as Sign, Rocket, ShieldCheck, Swords, TrendingUp, Trophy, Users } from 'lucide-react-native';
import Text from '../../lib/Text';
import { T, useKit } from '../../kit';
import { tr } from '../language';

/** light, body, shade, ink */
const METAL = {
  bronze: ['#ffdcb8', '#d98b4a', '#7d3f16', '#4a1f05'],
  silver: ['#ffffff', '#b9c8d1', '#5c6f7b', '#22323c'],
  gold: ['#fff4c2', '#f5b733', '#9a5a07', '#4d2600'],
  ruby: ['#ffd3da', '#ee4a66', '#7d1029', '#ffffff'],
  blank: ['#2c545c', '#17393f', '#0b2227', '#5f8388'],
};
const LOOK = {
  first_match: ['bronze', Gamepad2], matches_25: ['silver', Swords], matches_100: ['gold', ShieldCheck],
  first_win: ['bronze', Trophy], wins_10: ['silver', Sign], wins_50: ['gold', Crown],
  all_games: ['silver', Dices], all_wins: ['ruby', Gem], streak_3: ['ruby', Flame],
  big_table: ['gold', Users], rating_1300: ['silver', TrendingUp], rating_1500: ['ruby', Rocket],
};

/** A round edge with sixteen soft teeth, like a seal. */
const EDGE = (() => {
  const n = 16, out = 49, inner = 45.2;
  const at = (r, a) => `${(50 + r * Math.sin(a)).toFixed(2)} ${(50 - r * Math.cos(a)).toFixed(2)}`;
  let d = `M${at(inner, 0)}`;
  for (let i = 0; i < n; i++) d += `Q${at(out + 2.4, ((i + 0.5) * 2 * Math.PI) / n)} ${at(inner, ((i + 1) * 2 * Math.PI) / n)}`;
  return `${d}Z`;
})();

export const Medal = memo(function Medal({ id, size = 60, got = true }) {
  const [metal, Icon] = LOOK[id] ?? ['silver', Trophy];
  const [light, body, shade, ink] = METAL[got ? metal : 'blank'];
  const key = got ? metal : 'blank';
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} viewBox="0 0 100 100" style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id={`rim-${key}`} x1="0.15" y1="0" x2="0.85" y2="1"><Stop offset="0" stopColor={light} /><Stop offset="0.45" stopColor={body} /><Stop offset="1" stopColor={shade} /></LinearGradient>
          <LinearGradient id={`cut-${key}`} x1="0.15" y1="0" x2="0.85" y2="1"><Stop offset="0" stopColor={shade} /><Stop offset="0.6" stopColor={body} /><Stop offset="1" stopColor={light} /></LinearGradient>
          <RadialGradient id={`face-${key}`} cx="0.36" cy="0.26" r="0.86"><Stop offset="0" stopColor={light} /><Stop offset="0.42" stopColor={body} /><Stop offset="1" stopColor={shade} /></RadialGradient>
        </Defs>
        {got && <Ellipse cx="50" cy="54" rx="45" ry="45" fill="#000" opacity="0.28" />}
        <Path d={EDGE} fill={`url(#rim-${key})`} />
        <Circle cx="50" cy="50" r="38.5" fill={`url(#cut-${key})`} />
        <Circle cx="50" cy="50" r="35.5" fill={`url(#face-${key})`} />
        {got && <Path d="M22 40C27 25 40 17 55 18C45 23 33 31 27 46C24 47 21 45 22 40Z" fill="#fff" opacity="0.42" />}
      </Svg>
      <View style={s.sign}><Icon size={size * 0.38} color={ink} strokeWidth={2.4} /></View>
    </View>
  );
});

/** All of them, in rows. `list`: [{ id, at, have, need }] as the server says it. */
export function Medals({ list, width }) {
  const k = useKit();
  const columns = width >= 430 ? 4 : 3;
  return (
    <View style={s.grid}>
      {list.map(({ id, at, have, need }) => {
        const name = tr(`rank.medal.${id}`);
        const n = have.toLocaleString('en-IN'), of = need.toLocaleString('en-IN');
        return (
          <View key={id} style={[s.cell, { width: `${100 / columns}%` }]} accessible accessibilityLabel={at ? tr('rank.medals.got', { name }) : tr('rank.medals.not', { name, n, of })}>
            <Medal id={id} size={62} got={!!at} />
            <T v="small" numberOfLines={2} style={[s.name, { color: at ? k.c.text : k.c.muted }]}>{name}</T>
            {!at && need > 1 && !id.startsWith('rating') && <Text style={{ fontFamily: k.f.numSemi, fontSize: 12.5, lineHeight: 16, color: k.c.faint }}>{`${n} / ${of}`}</Text>}
          </View>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  sign: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 16 },
  cell: { alignItems: 'center', gap: 5, paddingHorizontal: 3 },
  name: { textAlign: 'center' },
});
