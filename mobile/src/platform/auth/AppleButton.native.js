import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { AppleAuthenticationButton, AppleAuthenticationButtonStyle, AppleAuthenticationButtonType } from 'expo-apple-authentication';
import { tap } from '../../lib/haptics';

/** Apple draws this button itself, in the language of the phone. Only its size and its corners are ours, the same as those of Google's. */
export default function AppleButton({ onPress, loading, disabled }) {
  return (
    <View style={(loading || disabled) && { opacity: 0.8 }} pointerEvents={loading || disabled ? 'none' : 'auto'}>
      <AppleAuthenticationButton buttonType={AppleAuthenticationButtonType.CONTINUE} buttonStyle={AppleAuthenticationButtonStyle.WHITE} cornerRadius={26} style={{ height: 52 }} onPress={() => { tap(); onPress(); }} />
      {loading && <View style={[StyleSheet.absoluteFill, { borderRadius: 26, backgroundColor: '#ffffff', justifyContent: 'center' }]}><ActivityIndicator color="#1f1f1f" /></View>}
    </View>
  );
}
