import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Camera, ChevronRight, LogOut, Pencil, Settings, UsersRound } from 'lucide-react-native';
import { said, tr, word } from '../../platform/language';
import { useLanguage } from '../../platform/language/TranslationProvider';
import { useAuth } from '../../state/auth';
import Fit from '../../lib/Fit';
import { cachedApi } from '../../lib/cachedApi';
import { shortDate } from '../../lib/format';
import { Avatar, Btn, Header, IconBtn, Page, Panel, Row, T, useKit } from '../../kit';
import { RetroScreen } from '../../platform/Screen';
import RenameSheet from '../../platform/RenameSheet';
import SignOutSheet from '../../platform/SignOutSheet';
import { useCurtain } from '../../platform/Curtain';
import { showNumber } from '../../platform/social/People';
import { useSocial } from '../../state/social';
import { openGame } from '../../platform/open';
import { GAMES, isOn, nameOf } from '../../games/registry';
import RankLine from '../../platform/ranking/RankLine';
import { LevelBar, count } from '../../platform/ranking/Level';
import { Medals } from '../../platform/ranking/Medal';

/** One profile for every game: the player, and how they're doing in each. */
export default function Account() {
  useLanguage();
  return <RetroScreen><Profile /></RetroScreen>;
}

function Profile() {
  const k = useKit();
  const { user, meta, offline } = useAuth();
  const curtain = useCurtain();
  const social = useSocial().state;
  const { width } = useWindowDimensions();
  const [stats, setStats] = useState(null);
  const [rank, setRank] = useState(null); // XP, level, achievements; none from an older server
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(false);
  const [leaving, setLeaving] = useState(false);
  useFocusEffect(useCallback(() => {
    cachedApi('/stats').then((d) => { setStats(d.games); setError(''); })
      // A server from before Retro Game only knows Raja Rani's own profile.
      .catch(() => cachedApi('/profile').then(({ stats: r }) => setStats({ 'raja-rani': { played: r.games, wins: r.wins, winRate: r.win_rate, details: [] } })))
      .catch((e) => setError(e.message));
    cachedApi('/rank/').then(setRank).catch(() => {});
  }, []));

  return (
    <Page header={<Header title={tr('account.profile.title')} right={<IconBtn icon={Settings} label={tr('account.settings')} onPress={() => router.push('/settings')} />} />}>
      <View style={{ alignItems: 'center', gap: 8, paddingVertical: 8 }}>
        <Pressable onPress={() => router.push('/picture')} disabled={!social} accessibilityRole="button" accessibilityLabel={tr('social.picture.change')} hitSlop={6}>
          <Avatar name={user.username} photo={user.photo} size={104} ring />
          {!!social && <View style={[s.change, { backgroundColor: k.c.accent, borderColor: k.c.bg }]}><Camera size={16} color={k.c.accentInk} strokeWidth={2.4} /></View>}
        </Pressable>
        <Pressable onPress={() => setEditing(true)} style={s.name} accessibilityRole="button" accessibilityLabel={tr('account.rename.title')} hitSlop={8}>
          <Fit style={{ fontFamily: k.f.uiX, fontSize: 25, color: k.c.text, flexShrink: 1 }} min={0.5}>{user.displayName ?? user.username}</Fit>
          <Pencil size={17} color={k.c.accent} />
        </Pressable>
        <T v="small">{[user.displayName && `@${user.username}`, user.createdAt && tr('account.since', { date: shortDate(user.createdAt) })].filter(Boolean).join(' · ')}</T>
      </View>
      {!!rank && <Panel><LevelBar level={rank.level} xp={rank.xp} from={rank.from} next={rank.next} /><T v="small" style={{ color: k.c.faint }}>{tr('rank.xp.how')}</T></Panel>}
      {!!social && (
        <Pressable onPress={() => router.push('/people')} accessibilityRole="button" style={({ pressed }) => pressed && { opacity: 0.8 }}>
          <Panel>
            <Row gap={12}>
              <UsersRound size={22} color={k.c.accent} strokeWidth={2.3} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <T v="h2">{`${tr('social.title')} · ${social.friends.length}`}</T>
                <T v="small">{tr('social.number', { n: showNumber(social.me.number) })}</T>
              </View>
              <ChevronRight size={20} color={k.c.muted} />
            </Row>
          </Panel>
        </Pressable>
      )}
      {!!rank && (
        <Panel style={{ gap: 16 }}>
          <Row><T v="h2" style={{ flex: 1 }}>{tr('rank.medals')}</T><T v="muted">{tr('common.of', { n: rank.achievements.filter((a) => a.at).length, max: rank.achievements.length })}</T></Row>
          <Medals list={rank.achievements} width={Math.min(width, 640) - 32} />
        </Panel>
      )}
      {!!error && !stats && <T v="muted" style={{ textAlign: 'center' }}>{error}</T>}

      {GAMES.filter((g) => stats?.[g.id]).map((g) => {
        const r = stats[g.id];
        return (
          <Panel key={g.id} style={{ gap: 14 }}>
            <Row>
              <View style={{ width: 5, height: 24, borderRadius: 3, backgroundColor: g.accent }} />
              <T v="h2" style={{ flex: 1 }}>{nameOf(g)}</T>
              {!offline && isOn(g, meta) && <Btn title={tr('raja.tab.play')} size="sm" variant="second" label={tr('account.game.play', { game: nameOf(g) })} onPress={() => openGame(curtain, g)} />}
            </Row>
            <View style={[s.big, { backgroundColor: k.c.well }]}>
              {[...(r.losses === undefined ? [] : [[tr('rank.rating'), r.rating ? count(r.rating) : '–']]), [tr('common.stat.played'), r.played], [tr('common.stat.won'), r.wins], [tr('common.stat.rate'), `${r.winRate}%`]].map(([label, v], i) => (
                <View key={label} style={[s.stat, i > 0 && { borderLeftWidth: 1, borderLeftColor: k.c.line }]}>
                  <Fit style={{ fontFamily: k.f.display, fontSize: r.losses === undefined ? 30 : 25, lineHeight: 33, color: i === 0 && r.losses !== undefined ? k.c.link : k.c.text }} min={0.6}>{String(v)}</Fit>
                  <Fit style={{ fontFamily: k.f.ui, fontSize: 12.5, lineHeight: 18, color: k.c.muted }} min={0.65}>{label}</Fit>
                </View>
              ))}
            </View>
            {r.played > 0 && r.details.length > 0 && (
              <View>
                {r.details.map((d, i) => (
                  <View key={d.label} style={[s.line, i > 0 && { borderTopWidth: 1, borderTopColor: k.c.line }]}>
                    <T v="muted" style={{ flex: 1 }}>{said(d.label)}</T>
                    <T v="bold">{said(word(String(d.value)))}</T>
                  </View>
                ))}
              </View>
            )}
            {r.played === 0 && <T v="small">{tr('account.none')}</T>}
            {r.losses !== undefined && <RankLine game={g.id} numbers={r} />}
          </Panel>
        );
      })}

      <Btn title={tr('account.signOut')} icon={LogOut} variant="danger" onPress={() => setLeaving(true)} />
      <SignOutSheet open={leaving} onClose={() => setLeaving(false)} />
      <RenameSheet open={editing} onClose={() => setEditing(false)} />
    </Page>
  );
}

const s = StyleSheet.create({
  change: { position: 'absolute', right: -2, bottom: 2, width: 34, height: 34, borderRadius: 17, borderWidth: 3, alignItems: 'center', justifyContent: 'center' },
  name: { flexDirection: 'row', alignItems: 'center', gap: 8, maxWidth: '90%' },
  big: { flexDirection: 'row', borderRadius: 14, paddingVertical: 12 },
  stat: { flex: 1, alignItems: 'center', paddingHorizontal: 4 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 40 },
});
