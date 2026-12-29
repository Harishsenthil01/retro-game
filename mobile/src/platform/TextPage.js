import { View } from 'react-native';
import { tr } from './language';
import { useLanguage } from './language/TranslationProvider';
import { RetroScreen } from './Screen';
import { Header, Page, Panel, T } from '../kit';

/** A page with headings and texts from the dictionary: `area`.title, `area`.sub, and .title and .text of every part. Also open to somebody who hasn't signed in yet. */
export default function TextPage({ area, parts }) {
  useLanguage();
  return (
    <RetroScreen>
      <Page header={<Header title={tr(`${area}.title`)} sub={tr(`${area}.sub`)} />}>
        <Panel>
          {parts.map((part) => (
            <View key={part} style={{ gap: 4, paddingBottom: 8 }}>
              <T v="h2">{tr(`${area}.${part}.title`)}</T>
              <T v="muted">{tr(`${area}.${part}.text`)}</T>
            </View>
          ))}
        </Panel>
      </Page>
    </RetroScreen>
  );
}
