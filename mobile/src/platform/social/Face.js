import { Image } from 'react-native';
import { AVATARS } from './avatars';
import { useFace } from './faces';

/** The picture somebody has chosen, over the letter of their name. Nothing if they haven't. */
export default function Face({ name, size, style }) {
  const face = AVATARS[useFace(name)];
  return face ? <Image source={face} style={[{ position: 'absolute', left: 0, top: 0, width: size, height: size, borderRadius: size / 2 }, style]} fadeDuration={0} accessible={false} /> : null;
}
