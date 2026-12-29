import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { DoorOpen, Gamepad2 } from 'lucide-react-native';
import { Avatar, Btn, Empty, Header, Page, Panel, Spinner, T } from '../../kit';
import { gameById, nameOf } from '../../games/registry';
import { useSocial } from '../../state/social';
import { useCurtain } from '../../platform/Curtain';
import { openGame } from '../../platform/open';
import { RetroScreen } from '../../platform/Screen';
import { tr } from '../../platform/language';
import { useLanguage } from '../../platform/language/TranslationProvider';

/** Behind an invitation link: who invites into which game, and one tap to be in the room. No code has to be typed. */
export default function JoinPage() {
  useLanguage();
  return <RetroScreen><Join /></RetroScreen>;
}

function Join() {
  const { token } = useLocalSearchParams();
  const { look, follow } = useSocial();
  const curtain = useCurtain();
  const [it, setIt] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const see = useCallback(() => { setError(''); look(token).then(setIt).catch((e) => setError(e.message)); }, [look, token]);
  useEffect(see, [see]);
  const enter = async () => { setBusy(true); const ok = await follow(token); setBusy(false); if (!ok) see(); };
  const game = it?.game && gameById(it.game);
  const header = <Header title={tr('social.title')} />;
  if (error) return <Page header={header}><Panel><Empty title={error} /><Btn title={tr('common.again')} onPress={see} /></Panel></Page>;
  if (!it) return <Page header={header}><Spinner label={tr('social.link.looking')} /></Page>;
  if (it.game && !game) return <Page header={header}><Panel><Empty icon={DoorOpen} title={tr('common.game.missing')} /><Btn title={tr('social.link.home')} variant="second" onPress={() => router.dismissTo('/hub')} /></Panel></Page>;
  if (it.state === 'open' || it.state === 'in') {
    return (
      <Page header={header}>
        <Panel tone="strong" style={{ alignItems: 'center', gap: 12, paddingVertical: 22 }}>
          <Avatar name={it.who?.username ?? '?'} size={92} ring />
          <T v="h1" style={{ textAlign: 'center' }}>{tr('social.invite.title', { name: it.who?.username ?? '', game: nameOf(game) })}</T>
          <T v="muted">{tr('social.invite.room', { n: it.room.players, max: it.room.max })}</T>
          <View style={{ alignSelf: 'stretch', gap: 10, marginTop: 4 }}>
            <Btn title={tr('social.invite.join')} icon={Gamepad2} size="lg" loading={busy} onPress={enter} />
            <Btn title={tr('social.invite.later')} variant="second" onPress={() => router.dismissTo('/hub')} />
          </View>
        </Panel>
      </Page>
    );
  }
  const later = ['full', 'playing'].includes(it.state);
  return (
    <Page header={header}>
      <Panel>
        <Empty icon={DoorOpen} title={tr(`social.link.${it.state}`)} text={tr(later ? 'social.link.wait' : 'social.link.ask')} />
        <View style={{ gap: 10 }}>
          {later && <Btn title={tr('common.again')} onPress={see} />}
          {game && <Btn title={tr('social.link.new', { game: nameOf(game) })} variant={later ? 'second' : 'primary'} onPress={() => { router.dismissTo('/hub'); openGame(curtain, game); }} />}
          <Btn title={tr('social.link.home')} variant="second" onPress={() => router.dismissTo('/hub')} />
        </View>
      </Panel>
    </Page>
  );
}
