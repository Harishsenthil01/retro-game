/** "Hari wants to play Ace in Cards": at the top of whatever is on the screen, in every game, until it is answered or a while has gone by. */
import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { usePathname } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Avatar, Btn, IconBtn, Kit, Row, Sheet, T } from '../../kit';
import { X } from 'lucide-react-native';
import Fit from '../../lib/Fit';
import { warn } from '../../lib/haptics';
import { gameById, nameOf } from '../../games/registry';
import { useSocial } from '../../state/social';
import { tr } from '../language';
import { placeOf } from '../missing/presence';
import { RETRO } from '../theme';

const SHOWN = 25_000; // then it is only on the friends page

export default function Ringing() {
  const { ringing, take, later, inMatch } = useSocial();
  const insets = useSafeAreaInsets();
  const path = usePathname();
  const [y] = useState(() => new Animated.Value(-220));
  const [leaving, setLeaving] = useState(null);
  const [busy, setBusy] = useState(false);
  const it = ringing.at(-1);

  useEffect(() => {
    if (!it) return undefined;
    warn();
    y.setValue(-220);
    Animated.timing(y, { toValue: 0, duration: 380, easing: Easing.out(Easing.back(1.2)), useNativeDriver: true }).start();
    const timer = setTimeout(() => later(it), SHOWN);
    return () => clearTimeout(timer);
  }, [it?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  /** At a table in the middle of a match: the others would wait. */
  const playing = inMatch && !!placeOf(path) && /\/room\//.test(path);
  const join = async (invite) => { setBusy(true); await take(invite, true); setBusy(false); };
  return (
    <Kit theme={RETRO}>
      {it && (
        <Animated.View style={[s.wrap, { top: insets.top + (playing ? 4 : 8), transform: [{ translateY: y }] }]} pointerEvents="box-none">
          {playing ? ( // small, so that the table can still be seen
            <View style={[s.box, s.small]} accessibilityLiveRegion="assertive">
              <Avatar name={it.who.username} size={34} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Fit style={{ fontFamily: RETRO.f.uiBold, fontSize: 14.5, lineHeight: 19, color: RETRO.c.text }} min={0.75}>{it.who.username}</Fit>
                <T v="small" fit>{nameOf(gameById(it.game))}</T>
              </View>
              <Btn title={tr('social.invite.join')} size="sm" loading={busy} onPress={() => setLeaving(it)} />
              <IconBtn icon={X} size={36} label={tr('social.invite.later')} onPress={() => take(it, false)} />
            </View>
          ) : (
            <View style={s.box} accessibilityLiveRegion="assertive">
              <Row gap={11}>
                <Avatar name={it.who.username} size={46} ring />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <T v="bold">{tr('social.invite.title', { name: it.who.username, game: nameOf(gameById(it.game)) })}</T>
                  <T v="small">{tr('social.invite.room', { n: it.room.players, max: it.room.max })}</T>
                </View>
                <IconBtn icon={X} size={36} label={tr('common.close')} onPress={() => later(it)} />
              </Row>
              <Row>
                <Btn title={tr('social.invite.later')} variant="second" size="sm" flex onPress={() => take(it, false)} />
                <Btn title={tr('social.invite.join')} size="sm" flex loading={busy} onPress={() => join(it)} />
              </Row>
            </View>
          )}
        </Animated.View>
      )}
      <Sheet open={!!leaving} onClose={() => setLeaving(null)} title={tr('social.invite.leave')}>
        <T v="muted">{tr('social.invite.leave.text')}</T>
        <Row>
          <Btn title={tr('social.invite.stay')} variant="second" flex onPress={() => setLeaving(null)} />
          <Btn title={tr('social.invite.join')} flex onPress={() => { const i = leaving; setLeaving(null); join(i); }} />
        </Row>
      </Sheet>
    </Kit>
  );
}

const s = StyleSheet.create({
  small: { flexDirection: 'row', alignItems: 'center', gap: 9, maxWidth: 400, paddingVertical: 6, paddingLeft: 9, paddingRight: 7, borderRadius: 26 },
  wrap: { position: 'absolute', left: 10, right: 10, alignItems: 'center', zIndex: 200 },
  box: { width: '100%', maxWidth: 460, gap: 11, padding: 13, borderRadius: 20, backgroundColor: '#12343b', borderWidth: 1.5, borderColor: RETRO.c.accent, boxShadow: '0px 10px 28px rgba(0,0,0,0.55)' },
});
