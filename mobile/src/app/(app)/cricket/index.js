import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { MiniCard } from '../../../games/cricket/Card';
import { Tiles } from '../../../games/cricket/Deco';
import { formatOfSet } from '../../../games/cricket/figures';
import { FORMATS } from '../../../games/cricket/local/formats';
import { phone, startWith } from '../../../games/cricket/phone';
import { fanOf } from '../../../games/cricket/samples';
import Resume from '../../../games/wwe/Resume';
import { HowSheet } from '../../../games/wwe/Sheets';
import { useWwe } from '../../../games/wwe/state';
import GameHome from '../../../platform/GameHome';
import { CardHero } from '../../../platform/GameLogo';
import { tr } from '../../../platform/language';
import { useLanguage } from '../../../platform/language/TranslationProvider';

/** First the format, then with whom. The format is remembered for a room, for one phone and against the computer. */
export default function CricketHome() {
  useLanguage();
  const { table, rules, saveRules } = useWwe();
  const [sets, setSets] = useState(phone.firstSets);
  useFocusEffect(useCallback(() => { phone.allSets().then(setSets).catch(() => {}); }, []));
  const chosen = sets.find((s) => s.id === rules.setId) ?? sets[0]; // a format, or a set of your own that was played with last
  const format = formatOfSet(chosen);
  const choose = (id) => {
    saveRules({ ...rules, setId: id, cardLimit: 0 });
    startWith(id).catch(() => {});
  };
  return (
    <GameHome
      id="cricket" game={phone.localGame} base="/cricket" hero={<Hero format={format} />} table={table} Resume={Resume} HowSheet={HowSheet}
      choice={<Tiles value={FORMATS.find((f) => f.key === format).id} sets={sets.filter((s) => !s.mine)} onChange={choose} title={false} />}
      short={[tr('wwe.short.1'), tr('cricket.short.2'), tr('wwe.short.3'), tr('wwe.short.4')]} cards={{ title: tr('cricket.manager'), to: '/cricket/sets' }}
    />
  );
}

const FAN = [1, 0, 3, 4, 2]; // which of the samples, the last one is in the middle
/** The logo in front of cards of the chosen format. */
const Hero = ({ format }) => <CardHero id="cricket" card={(i, w) => <MiniCard card={fanOf(format)[FAN[i]]} width={w} />} />;
