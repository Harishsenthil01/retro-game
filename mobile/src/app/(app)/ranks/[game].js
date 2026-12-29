import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { History, Trophy, UsersRound, WifiOff } from 'lucide-react-native';
import { Avatar, Btn, Chip, Empty, Header, Page, Panel, Row, Spinner, T, useKit } from '../../../kit';
import Fit from '../../../lib/Fit';
import Text from '../../../lib/Text';
import { cachedApi } from '../../../lib/cachedApi';
import { dateTime } from '../../../lib/format';
import { tap } from '../../../lib/haptics';
import { gameById, nameOf } from '../../../games/registry';
import { RetroScreen } from '../../../platform/Screen';
import { listNames, tr } from '../../../platform/language';
import { useLanguage } from '../../../platform/language/TranslationProvider';
import { count } from '../../../platform/ranking/Level';
import { noteFaces } from '../../../platform/social/faces';

const TABS = ['friends', 'all', 'results'];
const MEDAL = { 1: ['#fff0b8', '#d48f16'], 2: ['#f4f8fa', '#8fa2ae'], 3: ['#ffd9b5', '#b0662c'] };

/** Who is how good at one game: friends, everybody, and one's own last matches. Every game has this page, and a rating of its own. */
export default function Ranks() {
  useLanguage();
  return <RetroScreen><Ranking /></RetroScreen>;
}

function Ranking() {
  const { game: id } = useLocalSearchParams();
  const game = gameById(id);
  const [tab, setTab] = useState('friends');
  const [data, setData] = useState({});
  const [error, setError] = useState('');
  const load = useCallback((what) => {
    setError('');
    cachedApi(what === 'results' ? `/rank/${id}/results` : `/rank/${id}?of=${what}`).then((d) => {
      noteFaces(what === 'results' ? d.results.flatMap((r) => r.others) : d.list);
      setData((all) => ({ ...all, [what]: d }));
    }).catch((e) => setError(e.message));
  }, [id]);
  useFocusEffect(useCallback(() => load(tab), [load, tab]));
  if (!game) return <Page header={<Header title={tr('rank.title')} />}><Empty icon={Trophy} title={tr('rank.all.none')} /></Page>;
  const now = data[tab];
  const me = (data[tab === 'results' ? 'friends' : tab] ?? data.friends)?.me;
  return (
    <Page header={<Header title={nameOf(game)} sub={tr('rank.title')} />}>
      {!!data.friends && <Mine me={me} accent={game.accent} everybody={tab === 'all'} />}
      <Row gap={8}>
        {TABS.map((t) => <Chip key={t} even={t === 'results' ? 1.25 : 1} label={tr(`rank.tab.${t}`)} on={tab === t} onPress={() => setTab(t)} />)}
      </Row>
      {!now && !error && <Spinner />}
      {!now && !!error && <Empty icon={WifiOff} title={error}><Btn title={tr('common.again')} variant="second" onPress={() => load(tab)} /></Empty>}
      {!!now && (tab === 'results' ? <Results list={now.results} /> : <List list={now.list} tab={tab} />)}
      {!!now && <T v="small" style={{ textAlign: 'center', paddingHorizontal: 8 }}>{tr('rank.how')}</T>}
    </Page>
  );
}

/** My own number, on top. */
function Mine({ me, accent, everybody }) {
  const k = useKit();
  return (
    <LinearGradient colors={[k.c.panel2, k.c.panel]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[s.mine, { borderColor: k.c.line2 }]}>
      <View style={[s.stripe, { backgroundColor: accent }]} />
      <T v="muted">{tr('rank.rating.mine')}</T>
      {me ? (
        <>
          <Row gap={12} style={{ alignItems: 'flex-end' }}>
            <Text style={{ flex: 1, fontFamily: k.f.num, fontSize: 46, lineHeight: 52, color: k.c.text }}>{count(me.rating)}</Text>
            <View style={{ alignItems: 'flex-end', paddingBottom: 7 }}>
              {!!me.place && <T v="bold" style={{ color: k.c.link }}>{tr('rank.place', { n: me.place })}</T>}
              {me.peak > me.rating && <T v="small">{tr('rank.peak', { n: count(me.peak) })}</T>}
            </View>
          </Row>
          <Row gap={8}>
            {[['wins', me.wins, k.c.good], ['draws', me.draws, k.c.muted], ['losses', me.losses, k.c.bad]].map(([what, n, colour]) => (
              <View key={what} style={[s.box, { backgroundColor: k.c.well }]}>
                <Text style={{ fontFamily: k.f.num, fontSize: 19, lineHeight: 24, color: colour }}>{n}</Text>
                <T v="small">{tr(`rank.${what}`)}</T>
              </View>
            ))}
          </Row>
        </>
      ) : (
        <>
          <T v="h2">{tr('rank.rating.none')}</T>
          <T v="small">{tr('rank.rating.none.text')}</T>
        </>
      )}
      {!!me && everybody && me.place === null && <T v="small">{tr('rank.hidden')}</T>}
    </LinearGradient>
  );
}

function List({ list, tab }) {
  const k = useKit();
  if (!list.length) return <Empty icon={tab === 'friends' ? UsersRound : Trophy} title={tr(`rank.${tab}.none`)} text={tr(`rank.${tab}.none.text`)} />;
  return (
    <>
      <Panel style={{ paddingVertical: 4, paddingHorizontal: 0, gap: 0 }}>
        {list.map((p, i) => (
          <Pressable
            key={p.id} disabled={p.me} onPress={() => { tap(); router.push(`/player/${p.id}`); }} accessibilityRole={p.me ? 'text' : 'button'}
            accessibilityLabel={`${tr('rank.place', { n: p.place })}: ${p.username}, ${tr('rank.rating')} ${count(p.rating)}`}
            style={({ pressed }) => [s.row, i > 0 && { borderTopWidth: 1, borderTopColor: k.c.line }, p.me && { backgroundColor: k.c.accentSoft }, pressed && { opacity: 0.7 }]}
          >
            <Place n={p.place} />
            <Avatar name={p.username} size={42} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Fit style={{ fontFamily: k.f.uiX, fontSize: 16, lineHeight: 21, color: p.me ? k.c.link : k.c.text }} min={0.7}>{p.displayName ?? p.username}</Fit>
              {!!p.displayName && <Fit style={{ fontFamily: k.f.ui, fontSize: 13, lineHeight: 18, color: k.c.muted }} min={0.75}>{`@${p.username}`}</Fit>}
              <Fit style={{ fontFamily: k.f.ui, fontSize: 13, lineHeight: 18, color: k.c.muted }} min={0.7}>{tr('rank.row.text', { n: p.played, rate: p.winRate })}</Fit>
            </View>
            <Text style={{ fontFamily: k.f.num, fontSize: 21, lineHeight: 26, color: k.c.text }}>{count(p.rating)}</Text>
          </Pressable>
        ))}
      </Panel>
      {tab === 'friends' && list.length === 1 && list[0].me && <Empty icon={UsersRound} title={tr('rank.friends.none')} text={tr('rank.friends.none.text')} />}
    </>
  );
}

function Place({ n }) {
  const k = useKit();
  const metal = MEDAL[n];
  if (!metal) return <Text style={[s.no, { fontFamily: k.f.numSemi, color: k.c.muted }]}>{n}</Text>;
  return (
    <LinearGradient colors={metal} start={{ x: 0.1, y: 0 }} end={{ x: 0.9, y: 1 }} style={s.medal}>
      <Text style={{ fontFamily: k.f.num, fontSize: 16, lineHeight: 20, color: '#2f1900' }}>{n}</Text>
    </LinearGradient>
  );
}

function Results({ list }) {
  const k = useKit();
  if (!list.length) return <Empty icon={History} title={tr('rank.results.none')} text={tr('rank.results.none.text')} />;
  const tone = { win: k.c.good, draw: k.c.muted, loss: k.c.bad };
  return (
    <Panel style={{ paddingVertical: 4, gap: 0 }}>
      {list.map((r, i) => {
        const change = r.after - r.before;
        return (
          <View key={r.id} style={[s.result, i > 0 && { borderTopWidth: 1, borderTopColor: k.c.line }]}>
            <View style={{ width: 4, alignSelf: 'stretch', borderRadius: 2, backgroundColor: tone[r.outcome] }} />
            <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
              <T v="bold">{[tr(`rank.${r.outcome}`), r.place && tr('rank.place.of', { n: r.place, of: r.of }), r.gone && tr('rank.gone')].filter(Boolean).join(' · ')}</T>
              {r.others.length > 0 && <T v="small" numberOfLines={2}>{tr('rank.with', { names: listNames(r.others.map((o) => o.username)) })}</T>}
              <T v="small" style={{ color: k.c.faint }}>{dateTime(r.endedAt)}</T>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={{ fontFamily: k.f.num, fontSize: 18, lineHeight: 23, color: !r.rated || !change ? k.c.muted : change > 0 ? k.c.good : k.c.bad }}>{!r.rated ? '–' : `${change > 0 ? '+' : ''}${change}`}</Text>
              {r.rated && <T v="small">{count(r.after)}</T>}
            </View>
          </View>
        );
      })}
    </Panel>
  );
}

const s = StyleSheet.create({
  mine: { borderWidth: 1, borderRadius: 20, padding: 16, paddingLeft: 20, gap: 8, overflow: 'hidden' },
  stripe: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 6 },
  box: { flex: 1, borderRadius: 12, paddingVertical: 7, flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center', gap: 7 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 11, minHeight: 64, paddingHorizontal: 14, paddingVertical: 8 },
  no: { width: 30, textAlign: 'center', fontSize: 16, lineHeight: 21 },
  medal: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  result: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11 },
});
