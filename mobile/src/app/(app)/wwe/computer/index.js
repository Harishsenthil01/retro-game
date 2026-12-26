import { useCallback, useEffect, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { useLanguage } from '../../../../platform/language/TranslationProvider';
import { CardSets, DeckSize, MoreRules, Pace, chosenSet } from '../../../../games/wwe/Rules';
import Resume from '../../../../games/wwe/Resume';
import { HowSheet } from '../../../../games/wwe/Sheets';
import { Panel, T } from '../../../../kit';
import ComputerSetup from '../../../../platform/computer/ComputerSetup';
import { useSkin } from '../../../../games/wwe/skin';

/** The card sets there are; without internet only those this phone has. */
function useSets(phone) {
  const [sets, setSets] = useState(phone.firstSets);
  const [asked, setAsked] = useState(false);
  useFocusEffect(useCallback(() => { phone.allSets().then((all) => { setSets(all); setAsked(true); }).catch(() => {}); }, [phone])); // one may have been made meanwhile
  return [sets, asked];
}

/** IPL or ODI, where the cards come in formats. */
function Format({ value, set }) {
  const { parts, phone } = useSkin();
  const [sets, asked] = useSets(phone);
  const gone = asked && Boolean(value.setId) && !sets.some((s) => s.id === value.setId);
  useEffect(() => { if (gone) set({ setId: sets[0].id, cardLimit: 0 }); }, [gone]); // eslint-disable-line react-hooks/exhaustive-deps -- a set that was deleted since
  return <Panel><parts.Formats value={chosenSet(sets, value.setId)?.id} sets={sets} onChange={(setId) => set({ setId, cardLimit: 0 })} /></Panel>;
}

function Rules({ value, set, players }) {
  const { tr, parts, phone } = useSkin();
  const { limits, rules } = phone.localGame;
  const [sets] = useSets(phone);
  const chosen = chosenSet(sets, value.setId);
  return (
    <>
      <Panel>
        <T v="h2">{tr('computer.setup.rules')}</T>
        <DeckSize value={value} set={set} cards={chosen?.enabled ?? 0} limits={limits} players={players} />
        <Pace value={value} set={set} local />
      </Panel>
      {!parts.Formats && sets.length > 1 && <Panel><CardSets value={value} set={set} sets={sets} /></Panel>}
      <MoreRules value={value} set={set} rules={rules} />
    </>
  );
}

export default function WweComputer() {
  useLanguage();
  const { base, parts, phone, solo } = useSkin();
  // Until somebody has every card can take an hour, so a match against the computer has an end in sight.
  const [standard] = useState(() => ({ ...phone.localGame.defaultConfig, maxRounds: 40 }));
  return <ComputerSetup solo={solo.host} base={`${base}/computer`} standard={standard} First={parts.Formats && Format} Rules={Rules} HowSheet={HowSheet} Resume={Resume} prepare={async ({ setId }) => ({ deck: await phone.deckOf(setId) })} />;
}
