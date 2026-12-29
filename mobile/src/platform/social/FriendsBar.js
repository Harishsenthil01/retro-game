/** On the dashboard, above the games: who of the friends is there, and what waits for an answer. */
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Bell, ChevronRight, UsersRound } from 'lucide-react-native';
import { Avatar, IconBtn, useKit } from '../../kit';
import Fit from '../../lib/Fit';
import Text from '../../lib/Text';
import { tap } from '../../lib/haptics';
import { useChat } from '../../state/chat';
import { useSocial, waitingFor } from '../../state/social';
import { tr } from '../language';

export function Badge({ n, style }) {
  const k = useKit();
  if (!n) return null;
  return <View pointerEvents="none" style={[s.badge, { backgroundColor: k.c.bad, borderColor: k.c.bg }, style]}><Text style={{ fontFamily: k.f.uiX, fontSize: 11.5, lineHeight: 15, color: '#2b0503' }}>{n > 9 ? '9+' : n}</Text></View>;
}

/** The bell: news that hasn't been read. */
export function NewsBtn({ size }) {
  const { state } = useSocial();
  const n = state?.notices.filter((x) => x.fresh).length ?? 0;
  return (
    <View>
      <IconBtn icon={Bell} size={size} label={n ? tr('social.news.n', { n }) : tr('social.news')} onPress={() => router.push('/notices')} />
      <Badge n={n} style={{ right: -4, top: -4 }} />
    </View>
  );
}

export default function FriendsBar() {
  const k = useKit();
  const { state } = useSocial();
  const letters = useChat()?.unread ?? 0;
  if (!state) return null;
  const there = state.friends.filter((f) => f.online);
  const waits = waitingFor(state) + letters;
  const line = there.length ? tr('social.online.n', { n: there.length }) : state.friends.length ? tr('social.online.none') : tr('social.first');
  return (
    <View style={s.line}>
      <Pressable onPress={() => { tap(); router.push('/people'); }} accessibilityRole="button" accessibilityLabel={`${tr('social.title')}. ${line}`} style={({ pressed }) => [s.bar, { backgroundColor: k.c.panel2, borderColor: k.c.line2 }, pressed && { opacity: 0.8 }]}>
        {there.length ? <View style={{ flexDirection: 'row' }}>{there.slice(0, 3).map((f, i) => <View key={f.id} style={i > 0 && { marginLeft: -12 }}><Avatar name={f.username} size={34} online={i === Math.min(2, there.length - 1) ? true : undefined} /></View>)}</View>
          : <View style={[s.icon, { backgroundColor: k.c.accentSoft }]}><UsersRound size={18} color={k.c.accent} strokeWidth={2.4} /></View>}
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ fontFamily: k.f.uiX, fontSize: 15.5, lineHeight: 20, color: k.c.text }}>{tr('social.title')}</Text>
          <Fit style={{ fontFamily: k.f.ui, fontSize: 12.5, lineHeight: 17, color: there.length ? k.c.good : k.c.muted }} min={0.75}>{line}</Fit>
        </View>
        {waits > 0 && <Badge n={waits} style={{ position: 'relative' }} />}
        <ChevronRight size={18} color={k.c.muted} />
      </Pressable>
      <NewsBtn size={50} />
    </View>
  );
}

const s = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  bar: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 11, minHeight: 56, paddingHorizontal: 12, borderRadius: 18, borderWidth: 1 },
  icon: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', minWidth: 21, height: 21, paddingHorizontal: 4, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
});
