import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { ChevronRight, Plus, WifiOff } from 'lucide-react-native';
import { CardBack } from '../../../games/cricket/Card';
import { Tag, Tiles } from '../../../games/cricket/Deco';
import { formatName } from '../../../games/cricket/figures';
import { phone } from '../../../games/cricket/phone';
import { GROUND } from '../../../games/cricket/theme';
import { CreditsButton } from '../../../games/wwe/CreditsPage';
import { useWwe } from '../../../games/wwe/state';
import { Btn, Field, Header, Notice, Option, Page, Sheet, T } from '../../../kit';
import { api } from '../../../lib/api';
import { cachedApi } from '../../../lib/cachedApi';
import { dateTime } from '../../../lib/format';
import { fail, success, tap } from '../../../lib/haptics';
import Text from '../../../lib/Text';
import { tr } from '../../../platform/language';
import { useLanguage } from '../../../platform/language/TranslationProvider';
import { useToast } from '../../../state/toast';

const { c, f } = GROUND;

/** What Cricket Cards can be played with: the two formats, and card sets of your own. */
export default function CricketSets() {
  useLanguage();
  const { game } = useWwe();
  const toast = useToast();
  const [{ sets, offlineAt }, setData] = useState({ sets: phone.firstSets }); // the two formats are always there, also without internet
  const [making, setMaking] = useState(false);
  const [name, setName] = useState('');
  const [format, setFormat] = useState(phone.firstSets[0].id);
  const [from, setFrom] = useState('none');
  const [busy, setBusy] = useState(false);
  useFocusEffect(useCallback(() => { cachedApi('/cricket/formats').then((d) => d.sets && setData(d)).catch(() => {}); }, []));

  const formats = sets.filter((s) => !s.mine);
  const mine = sets.filter((s) => s.mine);
  const limit = game?.cardLimits?.setsPerUser ?? 12;
  const chosen = formats.find((s) => s.id === format) ?? formats[0];
  const make = async () => {
    setBusy(true);
    try {
      const { set } = await api('/cricket/sets', { method: 'POST', body: { name, format: chosen.format, from } });
      success();
      setMaking(false);
      setName('');
      setFrom('none');
      router.push(`/cricket/set/${set.id}`);
    } catch (e) {
      fail();
      toast(e.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Page
      header={<Header title={tr('cricket.manager')} sub={tr('cricket.sets.sub')} right={<CreditsButton base="/cricket" />} />}
      footer={<Btn title={tr('wwe.sets.new')} icon={Plus} disabled={mine.length >= limit} onPress={() => setMaking(true)} />}
    >
      {offlineAt && <Notice icon={WifiOff} title={tr('common.offline')} text={tr('common.offline.saved', { date: dateTime(offlineAt) })} />}
      {[...formats, ...mine].map((s) => {
        const title = s.mine ? s.name : formatName(s.format);
        const cards = tr('common.cards', { n: s.cards });
        return (
          <Pressable key={s.id} onPress={() => { tap(); router.push(s.mine ? `/cricket/set/${s.id}` : `/cricket/players?show=${s.format}`); }} style={({ pressed }) => [st.set, pressed && { opacity: 0.75 }]} accessibilityRole="button" accessibilityLabel={`${title}, ${cards}`}>
            <View style={{ width: 62, height: 62 }}>
              {[-13, 0, 13].map((turn, i) => <CardBack flat key={turn} width={33} style={{ position: 'absolute', left: 14, top: 6, transform: [{ translateX: (i - 1) * 11 }, { rotate: `${turn}deg` }] }} />)}
            </View>
            <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
              <Text style={st.name} numberOfLines={2}>{title}</Text>
              {s.mine ? <View style={{ flexDirection: 'row' }}><Tag set={s} /></View> : <T v="small" numberOfLines={2}>{tr(`cricket.format.${s.format}.text`, { n: s.cards })}</T>}
            </View>
            <Text style={st.count}>{s.cards}</Text>
            <ChevronRight size={20} color={c.faint} />
          </Pressable>
        );
      })}
      {mine.length === 0 && <T v="muted" style={{ textAlign: 'center', paddingHorizontal: 12 }}>{tr('cricket.sets.make')}</T>}
      {mine.length >= limit && <T v="small" style={{ textAlign: 'center' }}>{tr('wwe.sets.full', { n: limit })}</T>}

      <Sheet open={making} onClose={() => setMaking(false)} title={tr('wwe.sets.new')} scroll>
        <Field label={tr('common.name')} value={name} onChangeText={setName} maxLength={40} placeholder={tr('cricket.sets.name.example')} autoFocus returnKeyType="done" />
        <Tiles value={chosen.id} sets={formats} onChange={(id) => { setFormat(id); setFrom('none'); }} />
        <T v="bold">{tr('wwe.sets.start')}</T>
        <Option name={tr('cricket.sets.start.none')} desc={tr('cricket.sets.start.none.text')} on={from === 'none'} onPress={() => setFrom('none')} />
        <Option name={tr('cricket.sets.everybody', { n: chosen.cards })} desc={tr('cricket.sets.start.all.text')} on={from === 'all'} onPress={() => setFrom('all')} />
        {mine.filter((s) => s.format === chosen.format).map((s) => <Option key={s.id} name={tr('wwe.sets.start.copy', { name: s.name })} desc={tr('common.cards', { n: s.cards })} on={from === s.id} onPress={() => setFrom(s.id)} />)}
        <Btn title={tr('wwe.sets.go')} size="lg" loading={busy} disabled={name.trim().length < 2} onPress={make} />
      </Sheet>
    </Page>
  );
}

const st = StyleSheet.create({
  set: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 14, borderWidth: 1.2, borderColor: c.line2, backgroundColor: c.panel },
  name: { fontFamily: f.display, fontSize: 22, lineHeight: 26, color: c.text },
  count: { fontFamily: f.num, fontSize: 28, color: c.gold },
});
