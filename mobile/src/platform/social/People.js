/** The parts friends are shown with, on every page and in every game. */
import { useState } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { Ban, Check, Ellipsis, Flag, Gamepad2, HeartOff, MessageCircle, Star, StarOff, UserMinus, UserPlus, UserRound, X } from 'lucide-react-native';
import { Avatar, Btn, IconBtn, Row, Sheet, T, useKit } from '../../kit';
import Fit from '../../lib/Fit';
import { GAMES, gameById, nameOf, playersOf } from '../../games/registry';
import { useChat } from '../../state/chat';
import { Badge } from './FriendsBar';
import { useSocial } from '../../state/social';
import { tr } from '../language';

/** "5 min ago" */
export function ago(at, now = Date.now()) {
  const min = Math.max(0, Math.floor((now - new Date(at).getTime()) / 60_000));
  if (min < 2) return tr('social.ago.now');
  if (min < 60) return tr('social.ago.min', { n: min });
  if (min < 24 * 60) return tr('social.ago.hour', { n: Math.floor(min / 60) });
  return tr('social.ago.day', { n: Math.floor(min / 1440) });
}
/** Online, in which game, or when they were last here. */
export const presenceOf = (p) => (p.online ? (p.playing ? tr('social.playing', { game: nameOf(gameById(p.playing)) }) : tr('social.online')) : p.seen ? tr('social.seen', { when: ago(p.seen) }) : tr('social.offline'));
/** RG 482 0913 */
export const showNumber = (n) => `RG ${n.slice(0, 3)} ${n.slice(3)}`;

/** One person in a list. `title`: instead of the name; `line`: what stands under it; `right`: what one can do, on a line of its own where both don't fit. */
export function Person({ who, title, line, tone, online, right, first, onPress }) {
  const k = useKit();
  return (
    <View style={[s.person, !first && { borderTopWidth: 1, borderTopColor: k.c.line }]}>
     <Pressable onPress={onPress} disabled={!onPress} accessibilityRole={onPress ? 'button' : undefined} style={({ pressed }) => [s.whom, pressed && { opacity: 0.7 }]}>
      <Avatar name={who.username} size={44} online={online} />
      <View style={s.words}>
        {title ? <T v="bold">{title}</T> : <Fit style={{ fontFamily: k.f.uiBold, fontSize: 16, lineHeight: 21, color: k.c.text }} min={0.7}>{who.username}</Fit>}
        {!!line && <T v="small" numberOfLines={2} style={tone && { color: tone }}>{line}</T>}
      </View>
     </Pressable>
      {!!right && <View style={{ marginLeft: 'auto' }}>{right}</View>}
    </View>
  );
}

/** Writing to a friend, and how many of their messages I haven't read. */
export function WriteBtn({ who, size = 40 }) {
  const chat = useChat();
  if (!chat?.able) return null;
  const n = chat.talks[who.id]?.unread ?? 0;
  return (
    <View>
      <IconBtn icon={MessageCircle} size={size} label={n ? `${tr('chat.write', { name: who.username })}. ${tr('chat.unread', { n })}` : tr('chat.write', { name: who.username })} onPress={() => router.push(`/chat/${who.id}`)} />
      <Badge n={n} style={{ right: -5, top: -5 }} />
    </View>
  );
}

/** A friend: playing with them is one tap away, everything else is behind the dots. */
export function Friend({ who, first }) {
  const k = useKit();
  const [playing, setPlaying] = useState(false);
  const [more, setMore] = useState(false);
  const { width } = useWindowDimensions();
  const chat = useChat();
  const tight = width < 380 && !!chat?.able; // then the dots are only on their page, one tap on the name away
  return (
    <>
      <Person
        onPress={() => router.push(`/player/${who.id}`)} who={who} first={first} online={who.online} line={presenceOf(who)} tone={who.online ? k.c.good : undefined}
        right={(
          <Row gap={8}>
            <WriteBtn who={who} />
            <Btn title={tr('social.play')} size="sm" variant={who.online ? 'primary' : 'second'} label={tr('social.play.with', { name: who.username })} onPress={() => setPlaying(true)} />
            {!tight && <IconBtn icon={Ellipsis} size={40} label={tr('social.more', { name: who.username })} onPress={() => setMore(true)} />}
          </Row>
        )}
      />
      <PlaySheet who={who} open={playing} onClose={() => setPlaying(false)} />
      <MoreSheet who={who} open={more} onClose={() => setMore(false)} />
    </>
  );
}

/** Which game? One tap makes the room and invites. */
export function PlaySheet({ who, also = [], open, onClose }) {
  const k = useKit();
  const { play } = useSocial();
  const [busy, setBusy] = useState(null);
  const start = async (game) => {
    setBusy(game.id);
    const ok = await play([who, ...also], game.id);
    setBusy(null);
    if (ok) onClose();
  };
  const people = also.length + 2;
  return (
    <Sheet open={open} onClose={onClose} title={tr('social.play.with', { name: who.username })}>
      <T v="muted">{tr('social.play.text', { name: who.username })}</T>
      {!who.online && <T v="small" style={{ color: k.c.accent }}>{tr('social.play.away', { name: who.username })}</T>}
      {GAMES.map((g) => (
        <View key={g.id} style={[s.game, { borderColor: k.c.line, backgroundColor: k.c.well }]}>
          <View style={[s.bar, { backgroundColor: g.accent }]} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <T v="bold" fit>{nameOf(g)}</T>
            <T v="small">{g.players[0] > people ? tr('social.play.more', { n: g.players[0] }) : playersOf(g)}</T>
          </View>
          <Btn title={tr('social.play')} size="sm" label={tr('account.game.play', { game: nameOf(g) })} loading={busy === g.id} disabled={!!busy && busy !== g.id} onPress={() => start(g)} />
        </View>
      ))}
    </Sheet>
  );
}

/** Everything else one can do with somebody. Removing and blocking ask once more. */
export function MoreSheet({ who, open, onClose, viewed }) {
  const { favourite, remove, block, report, state } = useSocial();
  const [step, setStep] = useState(null); // 'remove' | 'block' | 'report'
  const close = () => { onClose(); setTimeout(() => setStep(null), 250); };
  const run = (fn) => async () => { close(); await fn(); };
  const friend = state?.friends.find((f) => f.id === who.id);
  const name = who.username;
  if (step === 'report') {
    return (
      <Sheet open={open} onClose={close} title={tr('social.report.title', { name })}>
        {['name', 'talk', 'cheat', 'other'].map((reason) => <Btn key={reason} title={tr(`social.report.${reason}`)} variant="second" onPress={run(() => report(who, reason))} />)}
      </Sheet>
    );
  }
  if (step) {
    return (
      <Sheet open={open} onClose={close} title={tr(`social.${step}.ask`, { name })}>
        <T v="muted">{tr(`social.${step}.text`)}</T>
        <Row>
          <Btn title={tr('common.cancel')} variant="second" flex onPress={close} />
          <Btn title={tr(step === 'block' ? 'social.block' : 'social.remove')} variant="danger" flex onPress={run(() => (step === 'block' ? block(who, true) : remove(who)))} />
        </Row>
      </Sheet>
    );
  }
  return (
    <Sheet open={open} onClose={close} title={name}>
      {!viewed && <Btn title={tr('social.view')} icon={UserRound} variant="second" onPress={() => { close(); router.push(`/player/${who.id}`); }} />}
      {friend && <Btn title={tr(friend.favourite ? 'social.favourite.not' : 'social.favourite')} icon={friend.favourite ? StarOff : Star} variant="second" onPress={run(() => favourite(who, !friend.favourite))} />}
      {friend && <Btn title={tr('social.remove')} icon={UserMinus} variant="second" onPress={() => setStep('remove')} />}
      <Btn title={tr('social.block')} icon={Ban} variant="second" onPress={() => setStep('block')} />
      <Btn title={tr('social.report')} icon={Flag} variant="second" onPress={() => setStep('report')} />
    </Sheet>
  );
}

/** What stands beside somebody who isn't a friend (yet): add, asked, or answer. `is`: how the two stand. */
export function AddBtn({ who, is }) {
  const k = useKit();
  const { ask, answer, state } = useSocial();
  const [busy, setBusy] = useState(false);
  const [asked, setAsked] = useState(null);
  const now = state?.friends.some((f) => f.id === who.id) ? 'friend' : state?.asked.some((f) => f.id === who.id) ? 'asked' : state?.asks.some((f) => f.id === who.id) ? 'asks' : asked ?? is;
  const run = async (fn) => { setBusy(true); const r = await fn(); setBusy(false); return r; };
  if (now === 'friend') return <Row gap={5}><Check size={15} color={k.c.good} strokeWidth={3} /><T v="small" style={{ color: k.c.good }}>{tr('social.friend')}</T></Row>;
  if (now === 'asked') return <T v="small">{tr('social.asked')}</T>;
  if (now === 'asks') return <Btn title={tr('social.accept')} size="sm" loading={busy} label={tr('social.accept.name', { name: who.username })} onPress={() => run(() => answer(who, true))} />;
  return <Btn title={tr('social.add')} icon={UserPlus} size="sm" variant="second" loading={busy} label={tr('social.add.name', { name: who.username })} onPress={async () => setAsked(await run(() => ask(who)))} />;
}

/** A request that wants an answer. */
export function Request({ who, first }) {
  const { answer } = useSocial();
  const [busy, setBusy] = useState(false);
  const say = async (yes) => { setBusy(true); await answer(who, yes); setBusy(false); };
  return (
    <Person
      who={who} first={first} line={who.together ? tr('social.together', { n: who.together.times }) : tr('social.asks')}
      right={(
        <Row gap={8}>
          <Btn title={tr('social.accept')} size="sm" loading={busy} label={tr('social.accept.name', { name: who.username })} onPress={() => say(true)} />
          <IconBtn icon={X} size={40} disabled={busy} label={tr('social.decline.name', { name: who.username })} onPress={() => say(false)} />
        </Row>
      )}
    />
  );
}

/** An invitation into a room, in a list. */
export function Invitation({ invite, first }) {
  const { take } = useSocial();
  const [busy, setBusy] = useState(false);
  const say = async (yes) => { setBusy(true); await take(invite, yes); setBusy(false); };
  const open = invite.room.state === 'open' || invite.room.state === undefined;
  return (
    <Person
      who={invite.who} first={first}
      line={`${nameOf(gameById(invite.game))} · ${open ? tr('social.invite.room', { n: invite.room.players, max: invite.room.max }) : tr(`social.link.${invite.room.state}`)}`}
      right={(
        <Row gap={8}>
          <Btn title={tr('social.invite.join')} icon={Gamepad2} size="sm" loading={busy} disabled={!open} onPress={() => say(true)} />
          <IconBtn icon={X} size={40} disabled={busy} label={tr('social.invite.later')} onPress={() => say(false)} />
        </Row>
      )}
    />
  );
}

/** Players who are blocked, in the settings. */
export function Blocked({ who, first }) {
  const { block } = useSocial();
  return <Person who={who} first={first} right={<Btn title={tr('social.unblock')} icon={HeartOff} size="sm" variant="second" onPress={() => block(who, false)} />} />;
}


const s = StyleSheet.create({
  person: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 12, rowGap: 8, paddingVertical: 10, minHeight: 64 },
  whom: { flexDirection: 'row', alignItems: 'center', gap: 11, flex: 1, minWidth: 0 },
  words: { flexGrow: 1, flexShrink: 1, flexBasis: 96, minWidth: 0 },
  game: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderRadius: 14, padding: 10 },
  bar: { width: 5, height: 34, borderRadius: 3 },
});
