/** The first question of every game: with friends, or with the computer? In the look of the game around it. */
import { Image, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { Panel, T, useKit } from '../../kit';
import { tap } from '../../lib/haptics';
import { language, tr } from '../language';
import { useLanguage } from '../language/TranslationProvider';
import { seatsFor } from './AIPlayerConfiguration';

// Two groups in 3D, cut out so that they stand in the button: art/avatars/make.mjs --set groups.
const FRIENDS = require('../../../assets/play/friends.webp');
const COMPUTERS = require('../../../assets/play/computers.webp');
/** How wide the picture is: words in Tamil and Hindi are longer, so there it leaves them more room. */
const pictureWidth = (screen) => Math.round(Math.min(132, screen * ({ ta: 0.245, hi: 0.285 }[language()] ?? 0.31)));

function Mode({ title, text, to, picture, tone, Deco }) {
  const k = useKit();
  const w = pictureWidth(useWindowDimensions().width);
  return (
    <Pressable onPress={() => { tap(); router.push(to); }} accessibilityRole="button" accessibilityLabel={`${title}. ${text}`} style={({ pressed }) => pressed && { opacity: 0.8, transform: [{ scale: 0.985 }] }}>
      <Panel tone={tone} style={[s.mode, { paddingLeft: w + 18 }]}>
        {Deco && <Deco tone={tone} />}
        <Image source={picture} style={[s.picture, { width: w, height: w * 0.7 }]} resizeMode="contain" fadeDuration={0} accessible={false} />
        <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
          <T v="h2" fit={language() === 'en'}>{title}</T>
          <T v="small">{text}</T>
        </View>
        <ChevronRight size={22} color={k.c.muted} />
      </Panel>
    </Pressable>
  );
}

/**
 * game     { minPlayers, maxPlayers }
 * friends  the page with rooms and Pass & Play;  computer  the page of this folder's ComputerSetup
 * waiting  true if a match against the computer was left open
 * Deco     decoration a game puts on its panels
 */
export default function Modes({ game, friends, computer, waiting, Deco }) {
  useLanguage();
  return (
    <View style={{ gap: 13 }}>
      <Mode tone="strong" Deco={Deco} to={friends} title={tr('computer.mode.friends')} text={tr('computer.mode.friends.text')} picture={FRIENDS} />
      <Mode tone="strong" Deco={Deco} to={computer} title={tr('computer.mode.solo')} text={waiting ? tr('computer.mode.solo.waiting') : tr('computer.mode.solo.text', seatsFor(game))} picture={COMPUTERS} />
    </View>
  );
}

const s = StyleSheet.create({
  mode: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 13, paddingRight: 12, minHeight: 92 },
  picture: { position: 'absolute', left: 10, bottom: 0 },
});
