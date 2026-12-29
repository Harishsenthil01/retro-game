/**
 * What the server says about this app (server/src/platform/versions.js): too old to play online, closed for repairs, or only that
 * there is a newer one. Games on one phone and against the computer need no server, so the way to them always stays open.
 */
import { useEffect, useRef, useState } from 'react';
import { AppState, Linking, Platform, Pressable, StyleSheet, View } from 'react-native';
import Constants from 'expo-constants';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Download, Gamepad2, RefreshCw, Sparkles, X } from 'lucide-react-native';
import { secure } from '../lib/storage';
import { useAuth } from '../state/auth';
import { Btn, Notice, Page, Panel, T, useKit } from '../kit';
import { tr } from './language';
import { useLanguage } from './language/TranslationProvider';
import { Logo } from './Brand';
import { RetroScreen } from './Screen';
import { verdict } from './versions';

const MINE = Constants.expoConfig?.version;
const HIDDEN = 'retro.version.hidden';
const AGAIN = 15 * 60_000; // coming back to the app after so long, it asks the server again

const addressFor = (app) => app?.get?.[Platform.OS === 'ios' ? 'ios' : 'android'] ?? null;
const open = (address) => Linking.openURL(address).catch(() => {});

/** Lies over the whole app while it can't play online. It belongs at the very end of the app. */
export function VersionGate() {
  useLanguage();
  const { meta, loadMeta, reconnect } = useAuth();
  const [offline, setOffline] = useState(false); // "Play without internet"
  const [asking, setAsking] = useState(false);
  const asked = useRef(0);
  useEffect(() => {
    asked.current = Date.now();
    const here = AppState.addEventListener('change', (state) => {
      if (state !== 'active' || Date.now() - asked.current < AGAIN) return;
      asked.current = Date.now();
      loadMeta();
    });
    return () => here.remove();
  }, [loadMeta]);

  const what = verdict(meta?.app, MINE);
  if (offline || (what !== 'closed' && what !== 'must')) return null;
  const address = addressFor(meta.app);
  const again = async () => { setAsking(true); await loadMeta(); await reconnect().catch(() => {}); setAsking(false); };
  return (
    <View style={StyleSheet.absoluteFill} accessibilityViewIsModal>
      <RetroScreen><Gate what={what} address={address} asking={asking} onAgain={again} onPlay={() => setOffline(true)} /></RetroScreen>
    </View>
  );
}

function Gate({ what, address, asking, onAgain, onPlay }) {
  const insets = useSafeAreaInsets();
  const closed = what === 'closed';
  return (
    <Page maxWidth={460} contentStyle={{ flexGrow: 1, justifyContent: 'center', paddingTop: insets.top + 16, gap: 22 }}>
      <Logo height={190} style={{ alignSelf: 'center' }} />
      <Panel style={{ gap: 14 }}>
        <T v="h1" style={{ textAlign: 'center' }}>{tr(closed ? 'account.closed.title' : 'account.update.title')}</T>
        <T v="muted" style={{ textAlign: 'center' }}>{tr(closed ? 'account.closed.text' : address ? 'account.update.text' : 'account.update.ask')}</T>
        {closed
          ? <Btn title={tr('common.again')} icon={RefreshCw} size="lg" loading={asking} onPress={onAgain} />
          : address && <Btn title={tr('account.update.get')} icon={Download} size="lg" onPress={() => open(address)} />}
        <Btn title={tr('account.update.offline')} icon={Gamepad2} variant="second" onPress={onPlay} />
      </Panel>
    </Page>
  );
}

/** One line on the dashboard: there is a newer app. It can be put away until the next version. */
export function NewVersion() {
  const k = useKit();
  const { meta } = useAuth();
  const [hidden, setHidden] = useState(undefined);
  useEffect(() => { secure.get(HIDDEN).then((v) => setHidden(v ?? null)).catch(() => setHidden(null)); }, []);
  const address = addressFor(meta?.app);
  const newest = meta?.app?.newest;
  if (hidden === undefined || hidden === newest || !address || verdict(meta?.app, MINE) !== 'may') return null;
  const hide = () => { setHidden(newest); secure.set(HIDDEN, newest).catch(() => {}); };
  return (
    <Notice
      icon={Sparkles} title={tr('account.update.new')} text={tr('account.update.new.text', { version: newest })} onPress={() => open(address)}
      right={<Pressable onPress={hide} hitSlop={10} accessibilityRole="button" accessibilityLabel={tr('common.close')} style={{ padding: 6 }}><X size={20} color={k.c.muted} strokeWidth={2.4} /></Pressable>}
    />
  );
}
