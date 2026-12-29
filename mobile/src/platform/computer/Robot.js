/** The faces of the computers, and how a screen knows who is one. */
import { createContext, useContext, useEffect, useState } from 'react';
import { Animated, Easing, Image, View } from 'react-native';
import { hueFor } from '../../lib/format';
import { reducedMotion } from '../../lib/motion';

const CompanyCtx = createContext(null);
/** Who is a computer in the match on screen: { faces: a Map from its name to its colour, thinking: the id of the one whose turn it is }. */
export const Company = CompanyCtx.Provider;
export const facesOf = (players) => new Map(players.filter((p) => p.computer).map((p) => [p.username ?? p.name, p.hue ?? hueFor(p.username ?? p.name)]));
/** Every face in the app asks this, so a computer looks like one wherever its name appears: its colour, or undefined for a person. */
export const useRobot = (name) => useContext(CompanyCtx)?.faces.get(name);
export const useThinking = (id) => {
  const company = useContext(CompanyCtx);
  return id != null && company?.thinking === id;
};

/** The nine computers in 3D, by the hue AIPlayerFactory.js gives them. Modelled and rendered by art/avatars/make.mjs --set robots. */
const PICTURES = {
  12: require('../../../assets/play/robot-12.webp'),
  35: require('../../../assets/play/robot-35.webp'),
  95: require('../../../assets/play/robot-95.webp'),
  165: require('../../../assets/play/robot-165.webp'),
  185: require('../../../assets/play/robot-185.webp'),
  205: require('../../../assets/play/robot-205.webp'),
  265: require('../../../assets/play/robot-265.webp'),
  295: require('../../../assets/play/robot-295.webp'),
  330: require('../../../assets/play/robot-330.webp'),
};
const round = (a, b) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b));
/** A match saved by an older version may know other hues: then it is the one whose colour comes closest. */
const pictureFor = (hue) => PICTURES[hue] ?? PICTURES[Object.keys(PICTURES).map(Number).reduce((best, h) => (round(h, hue) < round(best, hue) ? h : best))];

/** The face of a computer. */
export function Robot({ hue, size = 40, ring }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden' }}>
      <Image source={pictureFor(hue)} style={{ width: size, height: size }} resizeMode="cover" fadeDuration={0} accessible={false} />
      {ring && <View style={{ position: 'absolute', left: 0, top: 0, width: size, height: size, borderRadius: size / 2, borderWidth: Math.max(2, size * 0.055), borderColor: ring }} />}
    </View>
  );
}

/** Three dots that come and go: this computer is thinking. */
export function ThinkingDots({ size = 20, color = '#1b1a22', back = '#ffd75e', style }) {
  const [go] = useState(() => new Animated.Value(reducedMotion() ? 0.5 : 0));
  useEffect(() => {
    if (reducedMotion()) return undefined;
    const loop = Animated.loop(Animated.timing(go, { toValue: 1, duration: 1050, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [go]);
  const dot = size * 0.2;
  return (
    <View pointerEvents="none" style={[{ height: size, width: size * 1.55, borderRadius: size / 2, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: size * 0.12, backgroundColor: back }, style]}>
      {[0, 1, 2].map((i) => {
        const at = 0.08 + i * 0.2;
        return <Animated.View key={i} style={{ width: dot, height: dot, borderRadius: dot, backgroundColor: color, opacity: go.interpolate({ inputRange: [0, at, at + 0.14, at + 0.34, 1], outputRange: [0.25, 0.25, 1, 0.25, 0.25] }) }} />;
      })}
    </View>
  );
}
