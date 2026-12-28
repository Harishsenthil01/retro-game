import { useState } from 'react';
import { Image, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Check } from 'lucide-react-native';
import { Avatar, Btn, Header, Page, Panel, T, useKit } from '../../kit';
import { tap } from '../../lib/haptics';
import { useAuth } from '../../state/auth';
import { useSocial } from '../../state/social';
import { RetroScreen } from '../../platform/Screen';
import { tr } from '../../platform/language';
import { useLanguage } from '../../platform/language/TranslationProvider';
import { AVATARS, GROUPS, inGroup } from '../../platform/social/avatars';
import { useFace } from '../../platform/social/faces';

/** Choose the picture friends and everybody at the table see. One tap, and it is the new one. */
export default function PicturePage() {
  useLanguage();
  return <RetroScreen><Picture /></RetroScreen>;
}

function Picture() {
  const k = useKit();
  const { user, refresh } = useAuth();
  const { picture } = useSocial();
  const face = useFace(user.username);
  const [busy, setBusy] = useState(null);
  const { width } = useWindowDimensions();
  const size = Math.min(84, Math.floor((Math.min(width, 640) - 32 - 34 - 4 * 8) / 5));
  const choose = async (id) => {
    if (busy) return;
    tap();
    setBusy(id ?? 'none');
    if (await picture(id)) refresh?.();
    setBusy(null);
  };
  return (
    <Page header={<Header title={tr('social.picture.title')} />}>
      <View style={{ alignItems: 'center', gap: 10, paddingVertical: 6 }}>
        <Avatar name={user.username} photo={user.photo} size={116} ring />
        <T v="muted" style={{ textAlign: 'center' }}>{tr('social.picture.text')}</T>
      </View>
      {GROUPS.map((group) => (
        <Panel key={group}>
          <T v="h2">{tr(`social.picture.${group}`)}</T>
          <View style={s.grid}>
            {inGroup(group).map((id, i) => (
              <Pressable
                key={id} onPress={() => choose(id)} accessibilityRole="radio" accessibilityState={{ selected: face === id }} accessibilityLabel={tr('social.picture.pick', { n: i + 1, group: tr(`social.picture.${group}`) })}
                style={({ pressed }) => [{ width: size, height: size, borderRadius: size / 2, borderWidth: 3, borderColor: face === id ? k.c.accent : 'transparent', opacity: busy === id ? 0.5 : 1, transform: [{ scale: pressed ? 0.93 : 1 }] }]}
              >
                <Image source={AVATARS[id]} style={{ width: '100%', height: '100%', borderRadius: size / 2 }} fadeDuration={0} />
                {face === id && <View style={[s.on, { backgroundColor: k.c.accent }]}><Check size={13} color={k.c.accentInk} strokeWidth={3.6} /></View>}
              </Pressable>
            ))}
          </View>
        </Panel>
      ))}
      {!!face && <Btn title={tr('social.picture.none')} variant="second" onPress={() => choose(null)} />}
    </Page>
  );
}

const s = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' },
  on: { position: 'absolute', right: -2, bottom: -2, width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
});
