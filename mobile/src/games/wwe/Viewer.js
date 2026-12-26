import { useState } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { X } from 'lucide-react-native';
import Text from '../../lib/Text';
import { IconBtn, T } from '../../kit';
import { RATIO, SplitCard, TrumpCard } from './Card';
import { Legend } from './Mark';
import { themed } from './skin';

const TOP = 58; // sideways: the line above the card, with its number, what the marks mean, and the ✕
const FOOT = 48; // and the room under the card

/** Leaf through cards at full size. `start` is the card to open at; null keeps it closed. */
export default function Viewer({ cards, attributes, start, onClose }) {
  const { credit, c, s, tr, parts } = useLook();
  const { width: W, height: H } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [at, setAt] = useState(null);
  const open = start !== null && start !== undefined;
  const wide = W > H * 1.15;
  const room = H - insets.top - insets.bottom;
  // With a lot of figures a card may be higher here than at the table, if the screen has the room.
  const broad = W * (parts.tall ? 0.9 : 0.86);
  const shape = Math.max(RATIO, Math.min(parts.tall ?? RATIO, (room - 170) / broad));
  const flat = parts.broad ?? 2.35;
  const w = wide ? Math.min(W - insets.left - insets.right - 36, 860, (room - TOP - FOOT) * flat) : Math.min(broad, 440, (room - 170) / shape);
  const now = Math.min(at ?? start ?? 0, cards.length - 1);
  const by = open ? credit(cards[now]) : null;
  const legend = Boolean(cards[now]?.marks);
  const close = () => { setAt(null); onClose(); };
  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={close} statusBarTranslucent supportedOrientations={['portrait', 'landscape']}>
      <View style={[s.wrap, wide && { paddingTop: insets.top + TOP, paddingBottom: insets.bottom }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityLabel={tr('common.close')} />
        <View style={[s.top, { paddingTop: insets.top + 10, paddingLeft: insets.left + 16, paddingRight: insets.right + 16 }]} pointerEvents="box-none">
          <View style={wide && s.side} pointerEvents="none">{cards.length > 1 && <Text style={s.count}>{tr('common.of', { n: now + 1, max: cards.length })}</Text>}</View>
          {wide && legend && <Legend />}
          <View style={[wide && s.side, { alignItems: 'flex-end' }]} pointerEvents="box-none"><IconBtn icon={X} label={tr('wwe.card.close')} onPress={close} /></View>
        </View>
        {open && (
          <FlatList
            data={cards}
            keyExtractor={(card) => String(card.id)}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            initialScrollIndex={start}
            getItemLayout={(_, i) => ({ length: W, offset: W * i, index: i })}
            initialNumToRender={1}
            maxToRenderPerBatch={2}
            windowSize={3}
            onScroll={(e) => setAt(Math.max(0, Math.round(e.nativeEvent.contentOffset.x / W)))}
            scrollEventThrottle={64}
            style={{ flexGrow: 0 }}
            renderItem={({ item }) => (
              <Pressable onPress={close} accessible={false} style={{ width: W, alignItems: 'center', justifyContent: 'center' }}>
                {wide ? <SplitCard card={item} attributes={attributes} width={w} height={w / flat} /> : <TrumpCard card={item} attributes={attributes} width={w} height={w * shape} />}
              </Pressable>
            )}
          />
        )}
        <View style={[s.foot, wide && s.footWide]} pointerEvents="none">
          {!wide && legend && <Legend style={{ marginBottom: 3 }} />}
          {cards.length > 1 && <T v="small">{tr('wwe.card.swipe')}</T>}
          {by && <T v="small" style={{ color: c.faint, textAlign: 'center' }} numberOfLines={2}>{tr('wwe.card.photo', { by: by.artist, licence: by.licence })}</T>}
        </View>
      </View>
    </Modal>
  );
}

const useLook = themed((c, f) => ({
  wrap: { flex: 1, backgroundColor: 'rgba(5,5,8,0.93)', justifyContent: 'center' },
  top: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 2, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  side: { width: 130 },
  foot: { minHeight: 54, paddingTop: 14, paddingHorizontal: 24, alignItems: 'center' },
  footWide: { minHeight: 0, paddingTop: 8, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 16 },
  count: { fontFamily: f.num, fontSize: 21, color: c.text },
}));
