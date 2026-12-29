import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Laptop, LogOut, Smartphone, Tablet, WifiOff } from 'lucide-react-native';
import { Btn, Empty, Header, Page, Panel, Spinner, T, useKit } from '../../kit';
import { dateTime } from '../../lib/format';
import { useToast } from '../../state/toast';
import { RetroScreen } from '../../platform/Screen';
import { endOtherPhones, endPhone, phones } from '../../platform/auth/UserAuthService';
import { tr } from '../../platform/language';
import { useLanguage } from '../../platform/language/TranslationProvider';

/** The phones that are signed in to this account, and signing one of them out from here: for a phone that was sold or lost. */
export default function PhonesPage() {
  useLanguage();
  return <RetroScreen><Phones /></RetroScreen>;
}

const iconFor = (device) => (/ipad|tab/i.test(device) ? Tablet : /browser|mac|windows/i.test(device) ? Laptop : Smartphone);

function Phones() {
  const k = useKit();
  const toast = useToast();
  const [list, setList] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(null);
  const load = useCallback(() => { setError(''); phones().then(setList).catch((e) => setError(e.message)); }, []);
  useFocusEffect(load);
  const end = async (what, fn) => {
    setBusy(what);
    try { await fn(); toast(tr('account.phones.done'), 'success'); } catch (e) { toast(e.message, 'error'); }
    setBusy(null);
    load();
  };
  return (
    <Page header={<Header title={tr('account.phones')} />}>
      <T v="muted">{tr('account.phones.page')}</T>
      {!list && !error && <Spinner />}
      {!list && !!error && <Empty icon={WifiOff} title={error}><Btn title={tr('common.again')} variant="second" onPress={load} /></Empty>}
      {!!list && (
        <Panel style={{ paddingVertical: 4, gap: 0 }}>
          {[...list].sort((a, b) => b.here - a.here).map((p, i) => {
            const Icon = iconFor(p.device);
            return (
              <View key={p.id} style={[s.line, i > 0 && { borderTopWidth: 1, borderTopColor: k.c.line }]}>
                <View style={[s.icon, { backgroundColor: p.here ? k.c.accentSoft : k.c.well }]}><Icon size={21} color={p.here ? k.c.accent : k.c.muted} strokeWidth={2.2} /></View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <T v="bold" numberOfLines={1}>{p.device || tr('account.phones.some')}</T>
                  <T v="small" style={p.here && { color: k.c.good }}>{p.here ? tr('account.phones.here') : tr('account.phones.used', { when: dateTime(p.usedAt) })}</T>
                </View>
                {!p.here && <Btn title={tr('account.signOut')} size="sm" variant="second" loading={busy === p.id} onPress={() => end(p.id, () => endPhone(p.id))} />}
              </View>
            );
          })}
        </Panel>
      )}
      {list?.length > 1 && <Btn title={tr('account.phones.others')} icon={LogOut} variant="danger" loading={busy === 'all'} onPress={() => end('all', endOtherPhones)} />}
    </Page>
  );
}

const s = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 66, paddingVertical: 8 },
  icon: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
});
