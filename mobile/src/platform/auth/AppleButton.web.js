import { Pressable, Text } from 'react-native';

/** Takes the place of Apple's own button where the tests look at the page in a browser. Nobody else sees it (AppleAuthService.web.js). */
export default function AppleButton({ onPress, loading, disabled }) {
  return (
    <Pressable onPress={onPress} disabled={loading || disabled} accessibilityRole="button" style={{ height: 52, borderRadius: 26, backgroundColor: '#ffffff', alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontSize: 19, fontWeight: '600', color: '#000000' }}>Continue with Apple</Text>
    </Pressable>
  );
}
