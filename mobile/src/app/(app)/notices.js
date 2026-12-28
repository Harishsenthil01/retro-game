import { useEffect } from 'react';
import { View } from 'react-native';
import { Bell } from 'lucide-react-native';
import { Empty, Header, Page, Panel, useKit } from '../../kit';
import { useSocial } from '../../state/social';
import { RetroScreen } from '../../platform/Screen';
import { tr } from '../../platform/language';
import { useLanguage } from '../../platform/language/TranslationProvider';
import { AddBtn, ago, Invitation, Person, Request } from '../../platform/social/People';

/** Everything that has happened between friends, in one place: requests and invitations first, then the news. */
export default function NoticesPage() {
  useLanguage();
  return <RetroScreen><Notices /></RetroScreen>;
}

function Notices() {
  const k = useKit();
  const { state, read } = useSocial();
  const fresh = state?.notices.some((n) => n.fresh);
  useEffect(() => {
    if (!fresh) return undefined;
    const t = setTimeout(read, 1500); // they stay marked for as long as it takes to see them
    return () => clearTimeout(t);
  }, [fresh, read]);
  const { asks = [], invites = [], notices = [] } = state ?? {};
  return (
    <Page header={<Header title={tr('social.news')} />}>
      {!asks.length && !invites.length && !notices.length && <Panel><Empty icon={Bell} title={tr('social.news.none')} text={tr('social.news.none.text')} /></Panel>}
      {asks.length + invites.length > 0 && (
        <Panel tone="strong">
          <View>
            {invites.map((i, n) => <Invitation key={`i${i.id}`} invite={i} first={n === 0} />)}
            {asks.map((p, n) => <Request key={p.id} who={p} first={n === 0 && !invites.length} />)}
          </View>
        </Panel>
      )}
      {notices.length > 0 && (
        <Panel>
          <View>
            {notices.filter((n) => n.who).map((n, i) => (
              <Person
                key={n.id} who={n.who} first={i === 0} title={tr(`social.news.${n.kind}`, { name: n.who.username })} line={ago(n.at)} tone={n.fresh ? k.c.accent : undefined}
                right={['joined', 'invitedBy'].includes(n.kind) ? <AddBtn who={n.who} /> : null}
              />
            ))}
          </View>
        </Panel>
      )}
    </Page>
  );
}
