import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Ellipsis, Gamepad2 } from 'lucide-react-native';
import { Avatar, Btn, Empty, Header, IconBtn, Page, Panel, Row, Spinner, T, useKit } from '../../../kit';
import Fit from '../../../lib/Fit';
import Text from '../../../lib/Text';
import { shortDate } from '../../../lib/format';
import { GAMES, nameOf } from '../../../games/registry';
import { useSocial } from '../../../state/social';
import { RetroScreen } from '../../../platform/Screen';
import { tr } from '../../../platform/language';
import { useLanguage } from '../../../platform/language/TranslationProvider';
import { count } from '../../../platform/ranking/Level';
import { AddBtn, MoreSheet, PlaySheet, WriteBtn, presenceOf, showNumber } from '../../../platform/social/People';

/** Another player's page: who they are, how they do in every game, and what one can do with them. */
export default function PlayerPage() {
  useLanguage();
  return <RetroScreen><Player /></RetroScreen>;
}

function Player() {
  const k = useKit();
  const { id } = useLocalSearchParams();
  const { player, state } = useSocial();
  const [who, setWho] = useState(null);
  const [error, setError] = useState('');
  const [playing, setPlaying] = useState(false);
  const [more, setMore] = useState(false);
  const friend = state?.friends.find((f) => f.id === Number(id)); // this knows at once when something changes
  useEffect(() => { player(id).then(setWho).catch((e) => setError(e.message)); }, [id, player, !!friend]); // eslint-disable-line react-hooks/exhaustive-deps
  if (error) return <Page header={<Header title={tr('account.profile.title')} />}><Empty title={error} /></Page>;
  if (!who) return <Page header={<Header title={tr('account.profile.title')} />}><Spinner /></Page>;
  const now = friend ?? who;
  return (
    <Page header={<Header title={who.username} right={who.is !== 'me' && <IconBtn icon={Ellipsis} label={tr('social.more', { name: who.username })} onPress={() => setMore(true)} />} />}>
      <View style={{ alignItems: 'center', gap: 7, paddingVertical: 8 }}>
        <Avatar name={who.username} size={104} ring online={friend ? now.online : undefined} />
        <Fit style={{ fontFamily: k.f.uiX, fontSize: 25, lineHeight: 32, color: k.c.text }} min={0.5}>{who.displayName ?? who.username}</Fit>
        {!!who.displayName && <T v="small">{`@${who.username}`}</T>}
        {friend && <T v="small" style={now.online && { color: k.c.good }}>{presenceOf(now)}</T>}
        <T v="small">{`${showNumber(who.number)} · ${tr('account.since', { date: shortDate(who.createdAt) })}`}</T>
      </View>
      {friend ? <Row gap={10}><Btn title={tr('social.play.with', { name: who.username })} icon={Gamepad2} flex onPress={() => setPlaying(true)} /><WriteBtn who={who} size={50} /></Row> : who.is !== 'me' && <View style={{ alignItems: 'center' }}><AddBtn who={who} is={who.is} /></View>}
      <Panel>
        {GAMES.filter((g) => who.games[g.id]).map((g, i) => {
          const r = who.games[g.id];
          return (
            <View key={g.id} style={[s.line, i > 0 && { borderTopWidth: 1, borderTopColor: k.c.line }]}>
              <View style={{ width: 5, height: 26, borderRadius: 3, backgroundColor: g.accent }} />
              <T v="bold" fit style={{ flex: 1 }}>{nameOf(g)}</T>
              {[...(r.losses === undefined ? [] : [[r.rating ? count(r.rating) : '–', 'rating']]), [r.played, 'played'], [r.wins, 'won'], ...(r.losses === undefined ? [[`${r.winRate}%`, 'rate']] : [])].map(([v, what]) => (
                <View key={what} style={s.stat}>
                  <Text style={{ fontFamily: k.f.num, fontSize: 18, lineHeight: 22, color: what === 'rating' ? k.c.link : k.c.text }}>{v}</Text>
                  <Fit style={{ fontFamily: k.f.ui, fontSize: 11, lineHeight: 15, color: k.c.muted }} min={0.7}>{tr(what === 'rating' ? 'rank.rating' : `common.stat.${what}`)}</Fit>
                </View>
              ))}
            </View>
          );
        })}
      </Panel>
      <PlaySheet who={now} open={playing} onClose={() => setPlaying(false)} />
      <MoreSheet who={who} viewed open={more} onClose={() => setMore(false)} />
    </Page>
  );
}

const s = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 56 },
  stat: { width: 52, alignItems: 'center' },
});
