/** One message: mine at the right in the colour of the app, others at the left. The same for friends and at the table. */
import { Pressable, StyleSheet, View } from 'react-native';
import Text from '../../lib/Text';
import { useKit } from '../../kit';
import { tr } from '../language';

const clock = (at) => { const d = new Date(at); const h = d.getHours(); return `${((h + 11) % 12) + 1}:${String(d.getMinutes()).padStart(2, '0')}`; };

/** `state`: undefined, 'sending' or 'failed'. `first`: the first one of this person in a row. `name`: shown above, at the table. */
export default function Bubble({ mine, text, at, name, first = true, state, onPress, onLongPress }) {
  const k = useKit();
  const lone = /^(\p{Extended_Pictographic}|\u200d|\ufe0f|\s){1,8}$/u.test(text) && !/\d/.test(text); // only emoji: they may be large
  return (
    <Pressable
      onPress={state === 'failed' ? onPress : undefined} onLongPress={onLongPress} delayLongPress={350} disabled={!onLongPress && state !== 'failed'}
      accessibilityRole={state === 'failed' ? 'button' : 'text'} accessibilityLabel={`${name ? `${name}: ` : ''}${text}${state ? `. ${tr(`chat.${state}`)}` : ''}`}
      style={({ pressed }) => [s.line, { alignSelf: mine ? 'flex-end' : 'flex-start', marginTop: first ? 9 : 3 }, pressed && { opacity: 0.7 }]}
    >
      {!!name && first && !mine && <Text style={{ fontFamily: k.f.uiX, fontSize: 12.5, lineHeight: 17, color: k.c.link, marginLeft: 10, marginBottom: 2 }}>{name}</Text>}
      <View style={[s.bubble, mine
        ? { backgroundColor: k.btn.primary.colors[1], borderTopRightRadius: first ? 5 : 17 }
        : { backgroundColor: k.c.panel2, borderTopLeftRadius: first ? 5 : 17, borderWidth: 1, borderColor: k.c.line }, state === 'sending' && { opacity: 0.6 }]}
      >
        <Text style={{ fontFamily: k.f.uiSemi, fontSize: lone ? 32 : 15.5, lineHeight: lone ? 40 : 21.5, color: mine ? k.btn.primary.ink : k.c.text }}>{text}</Text>
        <Text style={{ fontFamily: k.f.ui, fontSize: 11, lineHeight: 14, alignSelf: 'flex-end', color: mine ? k.btn.primary.ink : k.c.muted, opacity: 0.75 }}>{clock(at)}</Text>
      </View>
      {state === 'failed' && <Text style={{ fontFamily: k.f.uiBold, fontSize: 12.5, lineHeight: 17, color: k.c.bad, alignSelf: 'flex-end', marginTop: 2 }}>{tr('chat.failed')}</Text>}
    </Pressable>
  );
}

const s = StyleSheet.create({
  line: { maxWidth: '82%' },
  bubble: { borderRadius: 17, paddingHorizontal: 13, paddingTop: 8, paddingBottom: 5, gap: 1 },
});
