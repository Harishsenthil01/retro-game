/** How far somebody has come: the level, and the way to the next one. `level`: { level, xp or total, from, next } */
import { useEffect, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Text from '../../lib/Text';
import { Row, T, useKit } from '../../kit';
import { tr } from '../language';

export const count = (n) => Math.round(n).toLocaleString('en-IN');

export function LevelBar({ level, xp, from, next, gained = 0, quiet }) {
  const k = useKit();
  const part = (v) => Math.max(0, Math.min(1, (v - from) / (next - from)));
  const [grow] = useState(() => new Animated.Value(part(xp - gained)));
  useEffect(() => { Animated.timing(grow, { toValue: part(xp), duration: 900, delay: 250, useNativeDriver: false }).start(); }, [xp, from, next]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <View style={{ gap: 6, alignSelf: 'stretch' }} accessible accessibilityLabel={`${tr('rank.level', { n: level })}. ${tr('rank.xp.more', { n: count(next - xp), level: level + 1 })}`}>
      <Row style={{ alignItems: 'baseline' }}>
        <Text style={{ flex: 1, fontFamily: k.f.uiX, fontSize: 16, lineHeight: 22, color: k.c.text }}>{tr('rank.level', { n: level })}</Text>
        <Text style={{ fontFamily: k.f.numSemi, fontSize: 14, lineHeight: 19, color: k.c.link }}>{gained ? `+${count(gained)} XP` : tr('rank.xp', { n: count(xp) })}</Text>
      </Row>
      <View style={[s.track, { backgroundColor: k.c.well, borderColor: k.c.line }]}>
        <Animated.View style={[s.fill, { width: grow.interpolate({ inputRange: [0, 1], outputRange: ['3%', '100%'] }) }]}>
          <LinearGradient colors={k.btn.primary.colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
          <View style={s.shine} />
        </Animated.View>
      </View>
      {!quiet && <T v="small">{tr('rank.xp.more', { n: count(next - xp), level: level + 1 })}</T>}
    </View>
  );
}

const s = StyleSheet.create({
  track: { height: 14, borderRadius: 7, borderWidth: 1, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 7, overflow: 'hidden' },
  shine: { position: 'absolute', left: 4, right: 4, top: 1.5, height: 3, borderRadius: 2, backgroundColor: '#fff', opacity: 0.38 },
});
