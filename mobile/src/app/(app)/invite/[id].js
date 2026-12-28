import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { DoorOpen } from 'lucide-react-native';
import { Btn, Empty, Header, Page, Panel, Spinner } from '../../../kit';
import { useRoom } from '../../../state/room';
import { useSocial } from '../../../state/social';
import { RetroScreen } from '../../../platform/Screen';
import { tr } from '../../../platform/language';
import { useLanguage } from '../../../platform/language/TranslationProvider';
import { Invitation } from '../../../platform/social/People';

/** Where a notification leads: the invitation, or why there is none any more. */
export default function InvitePage() {
  useLanguage();
  const { id } = useLocalSearchParams();
  const { state } = useSocial();
  const { connected } = useRoom();
  const [late, setLate] = useState(false);
  useEffect(() => { const t = setTimeout(() => setLate(true), 9000); return () => clearTimeout(t); }, []);
  const invite = state?.invites.find((i) => i.id === Number(id));
  return (
    <RetroScreen>
      <Page header={<Header title={tr('social.title')} />}>
        {invite ? <Panel tone="strong"><Invitation invite={invite} first /></Panel>
          : state || (late && !connected) ? (
            <Panel>
              <Empty icon={DoorOpen} title={tr('social.link.over')} text={tr('social.link.ask')} />
              <View style={{ gap: 10 }}>
                <Btn title={tr('social.title')} onPress={() => router.replace('/people')} />
                <Btn title={tr('social.link.home')} variant="second" onPress={() => router.dismissTo('/hub')} />
              </View>
            </Panel>
          ) : <Spinner label={tr('social.link.looking')} />}
      </Page>
    </RetroScreen>
  );
}
