/**
 * What is wrong with the connection, if anything. People have to know which it is: their phone has no internet, or the game
 * server is still waking up (a free one sleeps when nobody plays) and it only takes a minute, or it doesn't answer at all.
 */
import { useEffect, useState } from 'react';
import { ActivityIndicator } from 'react-native';
import { CloudCog, CloudOff, WifiOff } from 'lucide-react-native';
import { Empty, Notice, useKit } from '../kit';
import { hasNetwork } from '../lib/discover';
import { useAuth } from '../state/auth';
import { useRoom } from '../state/room';
import { tr } from './language';

const PATIENCE = 2500; // ms without a connection before anything is said: most of the time it is there by then

/** null: all is well. 'waking': the server is starting. 'offline': no internet. 'down': internet, but no answer. */
export function useConnection() {
  const { offline, reach, reconnect } = useAuth();
  const { connected } = useRoom();
  const [late, setLate] = useState(false);
  const [network, setNetwork] = useState(true);
  useEffect(() => { if (reach === 'down' && !connected) hasNetwork().then(setNetwork); }, [reach, connected]);
  useEffect(() => {
    setLate(false);
    if (connected) return undefined;
    // Lost in the middle: find out which of the two it is, and wait for the server if it's that one.
    const timer = setTimeout(() => { setLate(true); if (reach === 'ok') reconnect(); }, PATIENCE);
    return () => clearTimeout(timer);
  }, [connected]); // eslint-disable-line react-hooks/exhaustive-deps
  if (connected || (!late && !offline)) return null;
  return reach !== 'down' ? 'waking' : network ? 'down' : 'offline';
}

/** On top of a page that needs the server. */
export default function ConnectionNotice() {
  const k = useKit();
  const { reconnect } = useAuth();
  const state = useConnection();
  if (state === 'waking') return <Notice icon={CloudCog} title={tr('account.server.wake')} text={tr('account.server.wake.text')} right={<ActivityIndicator color={k.c.accent} />} />;
  if (state === 'offline') return <Notice icon={WifiOff} tone="bad" title={tr('common.offline')} text={tr('common.offline.rooms')} onPress={reconnect} />;
  if (state === 'down') return <Notice icon={CloudOff} tone="bad" title={tr('account.server.down')} text={tr('account.server.down.text')} onPress={reconnect} />;
  return null;
}

/** Instead of a page that can't be shown without the server. */
export function NoConnection() {
  const waking = useConnection() === 'waking';
  return <Empty icon={waking ? CloudCog : WifiOff} title={tr(waking ? 'account.server.wake' : 'common.offline')} text={tr(waking ? 'account.server.wake.text' : 'common.offline.create')} />;
}
