/**
 * On the page after a match, in every game: what it did to your rating in this game, your XP, and new achievements. The server has
 * worked it out; matches on one phone and against the computer don't count, so nothing is shown there.
 */
import { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { ArrowDown, ArrowUp, Trophy } from 'lucide-react-native';
import { Link, Panel, Row, T, useKit } from '../../kit';
import Text from '../../lib/Text';
import { success } from '../../lib/haptics';
import { tr } from '../language';
import { useMatchResult } from './latest';
import { LevelBar, count } from './Level';
import { Medal } from './Medal';

export function RankResult({ game, code, startedAt, solo, local }) {
  const online = !solo && !local && !!startedAt;
  const result = useMatchResult(game, `${code}-${startedAt}`, online);
  return result ? <Shown r={result} /> : null;
}

function Shown({ r }) {
  const k = useKit();
  const change = r.after - r.before;
  const shown = useCounting(r.before, r.after);
  const [arrive] = useState(() => new Animated.Value(0));
  useEffect(() => { Animated.spring(arrive, { toValue: 1, friction: 7, tension: 60, useNativeDriver: true }).start(); if (r.achievements.length || r.xp.up) success(); }, [arrive, r]);
  const Arrow = change < 0 ? ArrowDown : ArrowUp;
  const tone = change < 0 ? k.c.bad : k.c.good;
  return (
    <Animated.View style={{ opacity: arrive, transform: [{ scale: arrive.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1] }) }] }}>
      <Panel style={{ gap: 14 }}>
        <Row gap={12}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <T v="muted">{tr('rank.rating.mine')}</T>
            <Row gap={10} style={{ alignItems: 'center' }}>
              <Text style={{ fontFamily: k.f.num, fontSize: 38, lineHeight: 44, color: k.c.text }}>{count(shown)}</Text>
              {r.rated && change !== 0 && (
                <View style={[s.change, { borderColor: tone }]} accessible accessibilityLabel={tr(change < 0 ? 'rank.down' : 'rank.up', { n: Math.abs(change) })}>
                  <Arrow size={15} color={tone} strokeWidth={3} />
                  <Text style={{ fontFamily: k.f.num, fontSize: 17, lineHeight: 21, color: tone }}>{Math.abs(change)}</Text>
                </View>
              )}
            </Row>
            {!r.rated && <T v="small">{tr('rank.unrated')}</T>}
          </View>
          <Link title={tr('rank.title')} icon={Trophy} onPress={() => router.push(`/ranks/${r.game}`)} />
        </Row>
        {r.xp.up && <T v="bold" style={{ color: k.c.link }}>{tr('rank.level.up', { n: r.xp.level })}</T>}
        <LevelBar level={r.xp.level} xp={r.xp.total} from={r.xp.from} next={r.xp.next} gained={r.xp.gained} />
        {r.achievements.length > 0 && (
          <View style={{ gap: 10 }}>
            <T v="h2">{tr('rank.medals.new', { n: r.achievements.length })}</T>
            <View style={s.medals}>
              {r.achievements.map((id) => <View key={id} style={s.medal}><Medal id={id} size={54} /><T v="bold" style={{ flex: 1 }}>{tr(`rank.medal.${id}`)}</T></View>)}
            </View>
          </View>
        )}
      </Panel>
    </Animated.View>
  );
}

/** Runs from one number to the other in about a second. */
function useCounting(from, to) {
  const [n, setN] = useState(from);
  const frame = useRef(null);
  useEffect(() => {
    if (from === to) return undefined;
    const start = Date.now() + 350;
    const run = () => {
      const t = Math.max(0, Math.min(1, (Date.now() - start) / 900));
      setN(from + (to - from) * (1 - (1 - t) ** 3));
      if (t < 1) frame.current = requestAnimationFrame(run);
    };
    frame.current = requestAnimationFrame(run);
    return () => cancelAnimationFrame(frame.current);
  }, [from, to]);
  return n;
}

const s = StyleSheet.create({
  change: { flexDirection: 'row', alignItems: 'center', gap: 3, borderWidth: 1.5, borderRadius: 14, paddingHorizontal: 9, paddingVertical: 3 },
  medals: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  medal: { flexDirection: 'row', alignItems: 'center', gap: 10, minWidth: 150, flex: 1 },
});
