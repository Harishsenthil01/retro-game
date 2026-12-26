/**
 * What a card is good at has a star next to it, what it is weak at a dot, compared with all the cards of its set (marksOf
 * in the rules, local/engine.js). So the best call can be seen at a glance.
 */
import { View } from 'react-native';
import { Star } from 'lucide-react-native';
import { T } from '../../kit';
import { marksOf } from './local/engine';
import { useSkin } from './skin';

/** How much room a mark takes next to a name, in the size of the name's letters. */
export const MARK = 1.15;

/** `mark`: 1, -1 or nothing. `size`: that of the letters beside it. `star`, `dot`: the colours. `flush`: no space before it. */
export default function Mark({ mark, size, star, dot, flush = false }) {
  if (!mark) return null;
  const s = mark > 0 ? size * 0.98 : size * 0.5;
  return (
    <View style={{ width: s, marginLeft: flush ? 0 : size * 0.2, alignItems: 'center', justifyContent: 'center' }}>
      {mark > 0 ? <Star size={s} color={star} fill={star} strokeWidth={1.5} /> : <View style={{ width: s, height: s, borderRadius: s, backgroundColor: dot }} />}
    </View>
  );
}

/** The cards of a set with their marks, to look at outside a match. (In a match the rules have put them there.) */
export function marked(cards, attributes) {
  const marks = marksOf(cards, attributes);
  return cards.map((card) => ({ ...card, marks: marks[card.id] }));
}

/** What the star and the dot mean, in one line. */
export function Legend({ style }) {
  const { c, tr } = useSkin();
  return (
    <View style={[{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 14, rowGap: 2 }, style]}>
      {[[1, 'star'], [-1, 'dot']].map(([mark, key]) => (
        <View key={key} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
          <Mark mark={mark} size={14} star={c.gold} dot={c.bad} />
          <T v="small">{tr(`wwe.mark.${key}`)}</T>
        </View>
      ))}
    </View>
  );
}
