import { Pressable, StyleSheet } from 'react-native';
import { router } from 'expo-router';
import { ChevronRight, Trophy } from 'lucide-react-native';
import { T, useKit } from '../../kit';
import { tap } from '../../lib/haptics';
import { tr } from '../language';

/** Under the numbers of a game on one's own profile: what was lost and drawn, and the way to its ranking. */
export default function RankLine({ game, numbers }) {
  const k = useKit();
  return (
    <Pressable onPress={() => { tap(); router.push(`/ranks/${game}`); }} accessibilityRole="button" style={({ pressed }) => [s.line, { borderTopColor: k.c.line }, pressed && { opacity: 0.7 }]}>
      <Trophy size={17} color={k.c.link} strokeWidth={2.3} />
      <T v="muted" style={{ flex: 1 }}>{`${tr('rank.losses')} ${numbers.losses} · ${tr('rank.draws')} ${numbers.draws}`}</T>
      <T v="bold" style={{ color: k.c.link }}>{tr('rank.title')}</T>
      <ChevronRight size={18} color={k.c.link} />
    </Pressable>
  );
}

const s = StyleSheet.create({ line: { flexDirection: 'row', alignItems: 'center', gap: 9, minHeight: 46, borderTopWidth: 1, marginBottom: -8 } });
