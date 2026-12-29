/** What every game's waiting room and result page have from the friends system: the same in all of them, in each one's colours. */
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { UserPlus, X } from 'lucide-react-native';
import { Avatar, Btn, Empty, IconBtn, Panel, Row, Sheet, T, useKit } from '../../kit';
import Text from '../../lib/Text';
import Fit from '../../lib/Fit';
import { tap } from '../../lib/haptics';
import { useSocial } from '../../state/social';
import { TalkButton } from '../chat/TableTalk';
import { listNames, tr } from '../language';
import { AddBtn, Person, presenceOf } from './People';

const NOBODY = [];
/** Who has been invited into this room and isn't there yet. */
export function useExpected(game, code) {
  return useSocial()?.expected[`${game}:${code}`] ?? NOBODY;
}

/**
 * Under the players of a waiting room: whoever is invited, a way to invite more friends, and what is said at the table.
 * game, code   the room;  players  who is in it;  free  how many seats are left
 */
export function Expected({ game, code, players, me, free }) {
  const k = useKit();
  const social = useSocial();
  const invited = useExpected(game, code);
  const [open, setOpen] = useState(false);
  if (!social?.state) return null;
  const inside = new Set(players.filter((p) => !p.left).map((p) => p.userId));
  const waits = invited.filter((i) => !inside.has(i.userId));
  return (
    <>
      {waits.map((i) => (
        <View key={i.userId} style={[s.expected, { borderColor: k.c.line }]}>
          <View style={{ opacity: 0.65 }}><Avatar name={i.username} size={36} online={i.online} /></View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Fit style={{ fontFamily: k.f.uiBold, fontSize: 15, lineHeight: 20, color: k.c.muted }} min={0.7}>{i.username}</Fit>
            <T v="small" style={i.status === 'declined' && { color: k.c.bad }}>{tr(i.status === 'declined' ? 'social.expected.no' : 'social.expected.open')}</T>
          </View>
          {i.from === me && i.status === 'open' && <IconBtn icon={X} size={34} label={tr('social.expected.cancel', { name: i.username })} onPress={() => social.takeBack(i.id)} />}
        </View>
      ))}
      <View style={s.links}>
      {free > 0 && (
        <Pressable onPress={() => { tap(); setOpen(true); }} style={({ pressed }) => [s.link, pressed && { opacity: 0.7 }]} accessibilityRole="button" hitSlop={4}>
          <UserPlus size={17} color={k.c.link} strokeWidth={2.4} />
          <Text style={{ fontFamily: k.f.uiBold, fontSize: 14.5, color: k.c.link }}>{tr('social.lobby.friends')}</Text>
        </Pressable>
      )}
      <TalkButton link game={game} code={code} me={me} />
      </View>
      <FriendsSheet game={game} inside={inside} waits={new Set(waits.filter((i) => i.status === 'open').map((i) => i.userId))} open={open} onClose={() => setOpen(false)} />
    </>
  );
}

function FriendsSheet({ game, inside, waits, open, onClose }) {
  const k = useKit();
  const { state, invite } = useSocial();
  const [busy, setBusy] = useState(null);
  const friends = [...state.friends].sort((a, b) => b.online - a.online || b.favourite - a.favourite);
  const send = async (f) => { setBusy(f.id); await invite(f, game); setBusy(null); };
  return (
    <Sheet open={open} onClose={onClose} title={tr('social.lobby.friends')}>
      {!friends.length && <Empty title={tr('social.none.title')} text={tr('social.none.text')} />}
      <View>
        {friends.map((f, i) => (
          <Person
            key={f.id} who={f} first={i === 0} online={f.online} line={presenceOf(f)} tone={f.online ? k.c.good : undefined}
            right={inside.has(f.id) ? <T v="small">{tr('social.lobby.inside')}</T> : waits.has(f.id) ? <T v="small">{tr('social.lobby.invited')}</T>
              : <Btn title={tr('social.lobby.invite')} size="sm" variant={f.online ? 'primary' : 'second'} loading={busy === f.id} onPress={() => send(f)} />}
          />
        ))}
      </View>
      {!friends.length && <Btn title={tr('social.title')} variant="second" onPress={() => { onClose(); router.push('/people'); }} />}
    </Sheet>
  );
}

/**
 * Before a match starts: is somebody who was invited still missing? `check(start)` asks, or starts at once. The host decides;
 * nobody else is asked.
 */
export function useStart(game, code, players) {
  const invited = useExpected(game, code);
  const [go, setGo] = useState(null);
  const inside = new Set(players.filter((p) => !p.left).map((p) => p.userId));
  const missing = invited.filter((i) => i.status === 'open' && !inside.has(i.userId));
  const check = (start) => () => (missing.length ? setGo(() => start) : start());
  const ask = (
    <Sheet open={!!go} onClose={() => setGo(null)} title={tr('social.start.ask', { names: listNames(missing.map((m) => m.username)) })}>
      <T v="muted">{tr('social.start.text')}</T>
      <Row>
        <Btn title={tr('social.start.wait')} variant="second" flex onPress={() => setGo(null)} />
        <Btn title={tr('social.start.go')} flex onPress={() => { const start = go; setGo(null); start(); }} />
      </Row>
    </Sheet>
  );
  return { check, ask };
}

/** On the result page: whoever isn't a friend yet can become one. Nothing here when everybody is, and none against computers. */
export function PlayedWith({ players, me, solo, local }) {
  const social = useSocial();
  if (solo || local || !social?.state) return null;
  const known = new Set(social.state.friends.map((f) => f.id));
  const others = players.filter((p) => p.userId !== me && p.userId > 0 && !p.computer && !known.has(p.userId));
  if (!others.length) return null;
  return (
    <Panel>
      <T v="h2">{tr('social.add.friend')}</T>
      <View>{others.map((p, i) => <Person key={p.userId} who={{ id: p.userId, username: p.username }} first={i === 0} right={<AddBtn who={{ id: p.userId, username: p.username }} />} />)}</View>
    </Panel>
  );
}

const s = StyleSheet.create({
  expected: { flexDirection: 'row', alignItems: 'center', gap: 11, paddingVertical: 8, paddingHorizontal: 10, marginTop: 6, borderWidth: 1, borderStyle: 'dashed', borderRadius: 12 },
  links: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-evenly', columnGap: 18, zIndex: 5 },
  link: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 46 },
});
