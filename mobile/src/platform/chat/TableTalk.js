/**
 * Talking at the table without a microphone, in every game: the button with the bubble, what was said last as a small bubble under
 * it, and the pop-up with everything and the ready sentences, which everybody reads in their own language.
 */
import { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { MessageCircle } from 'lucide-react-native';
import { Btn, IconBtn, Row, Sheet, T, useKit } from '../../kit';
import Text from '../../lib/Text';
import { useChat } from '../../state/chat';
import { useToast } from '../../state/toast';
import { tr } from '../language';
import { Badge } from '../social/FriendsBar';
import Bubble from './Bubble';
import Composer from './Composer';

const QUICK = ['hello', 'luck', 'well', 'hurry', 'wow', 'oops', 'again', 'bye'];
const SHOWN = 4200; // ms, as long as the last message is on the screen
const textOf = (m) => m.text ?? tr(`chat.quick.${m.quick}`);

/** game, code: the room;  me: my id;  link: as a line with words instead of a round button. Nothing is shown on one phone, against computers, or with an older server. */
export function TalkButton({ game, code, me, size = 40, local, solo, link }) {
  const k = useKit();
  const chat = useChat();
  const on = !!chat?.able && !local && !solo && !!code;
  const key = `${game}:${code}`;
  const table = chat?.tables[key];
  const [open, setOpen] = useState(false);
  const known = useRef(null);
  const [last, setLast] = useState(null);
  useEffect(() => { if (on) chat.open(game, code); }, [on, key]); // eslint-disable-line react-hooks/exhaustive-deps
  const newest = table?.messages.at(-1);
  useEffect(() => {
    if (!newest) return undefined;
    const first = known.current === null;
    if (known.current === newest.no) return undefined;
    known.current = newest.no;
    if (first && Date.now() - newest.at > 5000) return undefined; // it was said before I came
    if (newest.from === me || open) return undefined;
    setLast(newest);
    const timer = setTimeout(() => setLast(null), SHOWN);
    return () => clearTimeout(timer);
  }, [newest, me, open]);
  if (!on) return null;
  const label = table?.unread ? `${tr('chat.table')}. ${tr('chat.unread', { n: table.unread })}` : tr('chat.table');
  const show = (yes) => { setOpen(yes); setLast(null); chat.look(key, yes); };
  return (
    <View>
      {link ? (
        <Pressable onPress={() => show(true)} accessibilityRole="button" accessibilityLabel={label} hitSlop={4} style={({ pressed }) => [s.link, pressed && { opacity: 0.7 }]}>
          <MessageCircle size={17} color={k.c.link} strokeWidth={2.4} />
          <Text style={{ fontFamily: k.f.uiBold, fontSize: 14.5, color: k.c.link }}>{tr('chat.table')}</Text>
          <Badge n={table?.unread ?? 0} style={{ position: 'relative' }} />
        </Pressable>
      ) : (
        <>
          <IconBtn icon={MessageCircle} size={size} label={label} onPress={() => show(true)} />
          <Badge n={table?.unread ?? 0} style={{ right: -5, top: -5 }} />
        </>
      )}
      {last && <Said key={last.no} message={last} top={link ? 44 : size + 6} onPress={() => show(true)} />}
      <Talk game={game} code={code} me={me} messages={table?.messages ?? []} open={open} onClose={() => show(false)} />
    </View>
  );
}

/** The last message, for a moment. */
function Said({ message, top, onPress }) {
  const k = useKit();
  const [a] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.sequence([Animated.spring(a, { toValue: 1, friction: 7, useNativeDriver: true }), Animated.delay(SHOWN - 900), Animated.timing(a, { toValue: 0, duration: 250, useNativeDriver: true })]).start();
  }, [a]);
  return (
    <Animated.View style={[s.said, { top, opacity: a, transform: [{ scale: a.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1] }) }] }]}>
      <Pressable onPress={onPress} accessibilityRole="button" style={[s.saidBox, { backgroundColor: k.c.sheet, borderColor: k.c.accent }]}>
        <Text numberOfLines={1} style={{ fontFamily: k.f.uiX, fontSize: 12, lineHeight: 16, color: k.c.link }}>{message.name}</Text>
        <Text numberOfLines={2} style={{ fontFamily: k.f.uiSemi, fontSize: 14, lineHeight: 19, color: k.c.text }}>{textOf(message)}</Text>
      </Pressable>
    </Animated.View>
  );
}

function Talk({ game, code, me, messages, open, onClose }) {
  const k = useKit();
  const chat = useChat();
  const toast = useToast();
  const list = useRef(null);
  const say = (what) => chat.say(game, code, what).catch((e) => toast(e.message, 'error'));
  const [bad, setBad] = useState(null); // the message somebody wants to report: it is asked about first
  const report = () => { const m = bad; setBad(null); chat.report({ game, code, no: m.no }).then(() => { onClose(); toast(tr('social.report.done'), 'success'); }).catch((e) => { onClose(); toast(e.message, 'error'); }); };
  return (
    <Sheet open={open} onClose={onClose} title={tr('chat.table')}>
      <ScrollView
        ref={list} style={[s.list, { backgroundColor: k.c.well }]} contentContainerStyle={{ padding: 10, paddingTop: 2 }} nestedScrollEnabled keyboardShouldPersistTaps="handled"
        onContentSizeChange={() => list.current?.scrollToEnd({ animated: false })}
      >
        {!messages.length && <T v="muted" style={{ textAlign: 'center', paddingVertical: 22 }}>{tr('chat.table.none')}</T>}
        {messages.map((m, i) => (
          <Bubble key={m.no} mine={m.from === me} name={m.name} text={textOf(m)} at={m.at} first={messages[i - 1]?.from !== m.from} onLongPress={m.from === me || !m.text ? undefined : () => setBad(m)} />
        ))}
      </ScrollView>
      {bad ? (
        <View style={{ gap: 10 }}>
          <T v="bold">{tr('chat.report')}</T>
          <T v="muted">{tr('chat.report.text', { text: bad.text.slice(0, 120), name: bad.name })}</T>
          <Row>
            <Btn title={tr('common.cancel')} variant="second" flex onPress={() => setBad(null)} />
            <Btn title={tr('chat.report.go')} variant="danger" flex onPress={report} />
          </Row>
        </View>
      ) : (
      <>
      <View style={s.quick}>
        {QUICK.map((id) => (
          <Pressable key={id} onPress={() => say({ quick: id })} accessibilityRole="button" style={({ pressed }) => [s.word, { borderColor: k.c.line2, backgroundColor: k.c.panel }, pressed && { backgroundColor: k.c.accentSoft }]}>
            <Text style={{ fontFamily: k.f.uiBold, fontSize: 13.5, lineHeight: 18, color: k.c.text }}>{tr(`chat.quick.${id}`)}</Text>
          </Pressable>
        ))}
      </View>
      <Composer most={200} onSend={(text) => say({ text })} />
      </>
      )}
    </Sheet>
  );
}

const s = StyleSheet.create({
  link: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 46 },
  said: { position: 'absolute', right: 0, width: 210, alignItems: 'flex-end', zIndex: 50 },
  saidBox: { maxWidth: 210, borderWidth: 1.5, borderRadius: 14, borderTopRightRadius: 4, paddingHorizontal: 11, paddingVertical: 6 },
  list: { height: 210, borderRadius: 14 },
  quick: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  word: { borderWidth: 1, borderRadius: 16, paddingHorizontal: 11, paddingVertical: 7 },
});
