/** Where a message is written, with its button. `onSend` (text): gets it as soon as something is in it. */
import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { SendHorizontal } from 'lucide-react-native';
import { IconBtn, useKit } from '../../kit';
import { tr } from '../language';

export default function Composer({ onSend, most = 500, disabled }) {
  const k = useKit();
  const [text, setText] = useState('');
  const send = () => { const t = text.trim(); if (!t || disabled) return; setText(''); onSend(t); };
  return (
    <View style={[s.box, { backgroundColor: k.c.well, borderColor: k.c.line2 }]}>
      <TextInput
        value={text} onChangeText={setText} placeholder={tr('chat.enter')} placeholderTextColor={k.c.faint} accessibilityLabel={tr('chat.enter')} maxLength={most} multiline rows={1} editable={!disabled}
        submitBehavior="submit" onSubmitEditing={send} returnKeyType="send" style={[s.input, { color: k.c.text, fontFamily: k.f.uiSemi }]}
      />
      <IconBtn icon={SendHorizontal} size={42} label={tr('chat.send')} color={text.trim() ? k.c.accent : k.c.faint} disabled={disabled || !text.trim()} onPress={send} />
    </View>
  );
}

const s = StyleSheet.create({
  box: { flexDirection: 'row', alignItems: 'flex-end', gap: 6, borderWidth: 1, borderRadius: 24, paddingLeft: 16, paddingRight: 4, paddingVertical: 4, minHeight: 50 },
  input: { flex: 1, fontSize: 16, lineHeight: 21, maxHeight: 110, paddingVertical: 10, outlineStyle: 'none' },
});
