import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Check, ChevronLeft, ListOrdered, X } from 'lucide-react-native';
import Text from '../../lib/Text';
import { shortName } from '../../platform/computer/AIPlayerFactory';
import { roomHelpers, useRoom, whereOf } from '../../state/room';
import { useToast } from '../../state/toast';
import Board, { MOVE_KINDS, keyOf } from './Board';
import LeaveButton, { useGoBack } from './LeaveButton';
import { HowButton } from '../../games/raja-rani/HowTo';
import { SoundButton } from '../Voice';
import RoleIcon from '../RoleIcon';
import { Header, IconBtn, Row, T } from '../ui';
import { describeEvent } from '../../lib/events';
import { paletteOf, roleName } from '../../lib/roles';
import { tr } from '../../platform/language';
import { C, F } from '../../lib/theme';
import { Kit } from '../../kit';
import { PALACE } from '../../games/raja-rani/theme';
import { TalkButton } from '../../platform/chat/TableTalk';
import { tap } from '../../lib/haptics';

export default function Game({ room }) {
  const goBack = useGoBack(room);
  const { emit, serverNow, connected } = useRoom();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const { width: winW, height: winH } = useWindowDimensions();
  const land = winW > winH * 1.3 && winH < 600;
  const low = land && winH < 380; // the smallest phones, where the message box would reach a seat
  const r = room.round;
  const { name } = roomHelpers(room);
  const deck = r.deck;
  const done = r.phase === 'done';
  const amSeeker = !done && r.seekerId === room.me && r.phase === 'seeking';
  const target = r.targetRole !== null ? deck[r.targetRole] : null;
  const [accuse, setAccuse] = useState(null); // the player just tapped, while the guess is on its way
  const [hideCard, setHideCard] = useState(false);

  // Tell the player when their own card changes (swap / reshuffle), after the cards land.
  const prevRole = useRef({ round: r.number, role: r.myRole });
  useEffect(() => {
    const prev = prevRole.current;
    prevRole.current = { round: r.number, role: r.myRole };
    if (prev.round === r.number && prev.role !== null && r.myRole !== null && prev.role !== r.myRole && !done) {
      const t = setTimeout(() => toast(tr('raja.game.changed', { role: roleName(deck[r.myRole]) })), 1600);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [r.myRole, r.number]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!amSeeker) setAccuse(null); }, [amSeeker]);

  // The message strip only tells a move once its arrow has landed on the table (no spoilers).
  const [played, setPlayed] = useState(() => new Set());
  const onPlayed = useCallback((keys) => {
    setPlayed((cur) => {
      if (keys.every((k) => cur.has(k))) return cur;
      const next = new Set(cur);
      keys.forEach((k) => next.add(k));
      return next;
    });
  }, []);
  const crowd = land && r.seats.length > 7; // little room for the message
  const latest = useMemo(() => {
    for (let i = r.log.length - 1; i >= 0; i--) {
      const e = r.log[i];
      if ((MOVE_KINDS.has(e.kind) || e.kind === 'late') && !played.has(keyOf(e))) continue;
      const d = describeEvent(e, { deck, name: crowd ? (id) => shortName(name(id)) : name, me: room.me, gone: r.gone });
      if (d) return d;
    }
    return null;
  }, [r.log, deck, room.players, room.me, played, crowd]); // eslint-disable-line react-hooks/exhaustive-deps

  // One tap accuses: no confirm step. Two fingers, or two quick taps, still make one guess.
  const sent = useRef(null);
  const pick = async (p) => {
    const turn = `${r.number}.${r.turn}`;
    if (accuse || sent.current === turn) return;
    sent.current = turn;
    tap();
    setAccuse(p);
    try {
      await emit('game:guess', { accusedId: p.userId, turn: r.turn });
    } catch (e) {
      sent.current = null;
      toast(e.message, 'error');
    } finally {
      setAccuse(null);
    }
  };

  const feed = (
    <Pressable onPress={() => router.push('/scores')} style={[s.feed, land && s.feedLand, latest && s[`feed_${latest.tone}`]]}>
      {r.myRole === null ? (
        <T v="small" style={{ textAlign: 'center' }}>{tr('raja.game.watching')}</T>
      ) : latest ? (
        <>
          <Text style={[s.feedTitle, (crowd || latest.title.length > 34) && s.feedLong]} numberOfLines={crowd ? 2 : land ? 3 : 1}>{latest.title}</Text>
          <T v="small" style={(low || crowd) && { fontSize: 11.5, lineHeight: 14.5 }} numberOfLines={land ? 3 : 2}>{latest.text}</T>
        </>
      ) : (
        <T v="small" style={{ textAlign: 'center' }}>{amSeeker ? tr('raja.game.tap', { role: roleName(target) }) : tr('raja.game.watch')}</T>
      )}
    </Pressable>
  );
  const chain = <Chain round={r} named={land && r.deck.length <= 5 && winW >= 720} />;
  const board = (
    <Board room={room} onPick={pick} aimId={accuse?.userId} serverNow={serverNow} hideMine={hideCard} onToggleHide={() => setHideCard((h) => !h)} onPlayed={onPlayed} corner={land ? feed : null} />
  );

  if (land) {
    return (
      <View style={{ flex: 1, paddingHorizontal: 8 }}>
        <View style={[s.bar, { paddingTop: insets.top + 4 }]}>
          <Row gap={6} style={{ flex: 1 }}>
            <IconBtn icon={ChevronLeft} size={36} label={tr('common.back')} onPress={goBack} />
            <SoundButton />
            <View style={{ marginLeft: 4 }}>
              <Text style={s.barTitle}>{tr('common.roundOf', { n: r.number, all: room.game.totalRounds })}</Text>
              <Text style={[s.barSub, !connected && { color: C.bad }]} numberOfLines={1}>{whereOf(room, connected)}</Text>
            </View>
          </Row>
          {chain}
          <Row gap={6} style={{ flex: 1, justifyContent: 'flex-end' }}>
            <Kit theme={PALACE}><TalkButton game="raja-rani" code={room.code} me={room.me} size={36} solo={room.solo} local={room.local} /></Kit>
            <HowButton size={36} solo={room.solo} />
            <IconBtn icon={ListOrdered} size={36} label={tr('raja.scoreboard')} onPress={() => router.push('/scores')} />
            <LeaveButton room={room} />
          </Row>
        </View>
        <View style={{ flex: 1, paddingBottom: Math.max(insets.bottom, 4) }}>{board}</View>
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <Header
        title={tr('common.roundOf', { n: r.number, all: room.game.totalRounds })}
        sub={whereOf(room, connected)}
        warn={!connected}
        onBack={goBack}
        left={<SoundButton />}
        right={(
          <Row gap={6}>
            <Kit theme={PALACE}><TalkButton game="raja-rani" code={room.code} me={room.me} solo={room.solo} local={room.local} /></Kit>
            <HowButton solo={room.solo} />
            <IconBtn icon={ListOrdered} label={tr('raja.scoreboard')} onPress={() => router.push('/scores')} />
            <LeaveButton room={room} />
          </Row>
        )}
      />
      <View style={{ alignItems: 'center', paddingBottom: 6 }}>{chain}</View>
      <View style={{ flex: 1, marginHorizontal: 6 }}>{board}</View>
      <View style={{ paddingHorizontal: 14, paddingBottom: insets.bottom + 10, paddingTop: 6 }}>{feed}</View>
    </View>
  );
}

/** The way through the round: every role in its colour, found ones ticked, the one being hunted lit. `named`: with every name. */
export function Chain({ round: { deck, step, phase, targetRole, revealed, gone = [] }, named = false }) {
  const done = phase === 'done';
  const known = new Set(Object.values(revealed));
  const tight = deck.length > 6;
  return (
    <View style={s.chain} accessible accessibilityLabel={done || targetRole === null ? tr('raja.game.found') : tr('raja.game.hunting', { role: roleName(deck[targetRole]) })}>
      {deck.map((role, i) => {
        // Passed over (nobody was picked in time): whoever holds it is still a secret.
        const state = gone.includes(i) ? 'gone' : done ? 'done' : i === targetRole ? 'hunt' : i > step ? 'todo' : known.has(i) ? 'done' : 'secret';
        const p = paletteOf(role);
        const full = state === 'done' || state === 'hunt';
        const ink = full ? '#fff' : state === 'secret' ? p.main : C.muted;
        const words = named || state === 'hunt';
        return (
          <View key={role.id} style={s.link}>
            {i > 0 && <View style={[s.line, tight && { width: 5 }, state !== 'todo' && state !== 'gone' && { backgroundColor: p.main }]} />}
            <View style={[s.step, words ? s.stepNamed : { width: 26 }, { borderColor: state === 'hunt' ? '#fff6d8' : state === 'todo' || state === 'gone' ? 'rgba(206,178,255,0.3)' : p.main }, full && { backgroundColor: p.main }, state === 'gone' && { opacity: 0.45 }]}>
              {state === 'gone' ? <X size={12} color={ink} strokeWidth={3} /> : state === 'done' ? <Check size={12} color={ink} strokeWidth={3.4} /> : <RoleIcon icon={role.icon} size={13} color={ink} strokeWidth={2.4} />}
              {words && <Text style={[s.stepText, { color: ink }]} numberOfLines={1}>{roleName(role)}{state === 'hunt' || state === 'secret' ? '?' : ''}</Text>}
            </View>
          </View>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  chain: { flexDirection: 'row', alignItems: 'center', padding: 3, borderRadius: 17, backgroundColor: 'rgba(14,5,32,0.6)' },
  link: { flexDirection: 'row', alignItems: 'center' },
  line: { width: 9, height: 2.5, backgroundColor: 'rgba(255,255,255,0.16)' },
  step: { height: 26, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, borderRadius: 13, borderWidth: 1.5, backgroundColor: 'rgba(20,8,44,0.8)' },
  stepNamed: { paddingHorizontal: 9 },
  stepText: { fontFamily: F.uiX, fontSize: 12.5, lineHeight: 17, maxWidth: 92 },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingBottom: 2, zIndex: 5 }, // what somebody says hangs down from it, over the table
  barTitle: { fontFamily: F.display, fontSize: 15, color: C.gold2 },
  barSub: { fontFamily: F.ui, fontSize: 11, color: C.muted },
  feedLand: { height: 'auto', minHeight: 58, paddingVertical: 8, paddingHorizontal: 12, backgroundColor: 'rgba(20,8,44,0.88)' },
  feed: { height: 58, justifyContent: 'center', borderRadius: 16, paddingVertical: 10, paddingHorizontal: 14, backgroundColor: 'rgba(20,8,44,0.8)', borderWidth: 1, borderColor: C.line },
  feed_good: { borderColor: 'rgba(70,211,154,0.5)' },
  feed_bad: { borderColor: 'rgba(255,122,122,0.5)' },
  feedTitle: { fontFamily: F.uiX, fontSize: 14, color: C.text },
  feedLong: { fontSize: 11.5, lineHeight: 14 }, // two long names
});
