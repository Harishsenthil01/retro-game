import { useCallback, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Check, Pencil, Plus, Search, Trash2, WifiOff } from 'lucide-react-native';
import { formatName, roleName } from '../../../../games/cricket/figures';
import { ROLES, TEAMS } from '../../../../games/cricket/local/formats';
import { GROUND } from '../../../../games/cricket/theme';
import CardGrid from '../../../../games/wwe/CardGrid';
import { marked } from '../../../../games/wwe/Mark';
import Viewer from '../../../../games/wwe/Viewer';
import { Btn, Chip, Empty, Field, Header, IconBtn, Link, Notice, Page, Row, Sheet, Spinner, T } from '../../../../kit';
import { api } from '../../../../lib/api';
import { cachedApi } from '../../../../lib/cachedApi';
import { fail, success, tap } from '../../../../lib/haptics';
import { tr } from '../../../../platform/language';
import { useLanguage } from '../../../../platform/language/TranslationProvider';
import { useToast } from '../../../../state/toast';

const { c } = GROUND;
const FEWEST = 4; // two players with two cards each

/** A card set of your own: every player of its format, and a tap puts one in or takes one out. It is saved at once. */
export default function CricketSet() {
  useLanguage();
  const { id } = useLocalSearchParams();
  const toast = useToast();
  const [set, setSet] = useState(null);
  const [error, setError] = useState('');
  const [only, setOnly] = useState(false); // just the ones that are in
  const [role, setRole] = useState(null);
  const [find, setFind] = useState('');
  const [view, setView] = useState(null);
  const [name, setName] = useState(null); // while it is being changed
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState('');
  const path = `/cricket/sets/${id}`;

  const load = useCallback(() => { setError(''); cachedApi(path).then((d) => setSet(d.set)).catch((e) => setError(e.message)); }, [path]);
  useFocusEffect(load);

  const list = useMemo(() => (set ? marked(set.list, set.attributes) : []), [set]);
  const q = find.trim().toLowerCase();
  const shown = useMemo(() => list.filter((x) => (!only || x.enabled) && (!role || x.subtitle === role)
    && (!q || [x.name, x.art.country, x.art.team, TEAMS[x.art.team], x.subtitle, roleName(x.subtitle)].some((t) => t?.toLowerCase().includes(q)))), [list, only, role, q]);

  const run = async (what, job) => {
    setBusy(what);
    try {
      await job();
      success();
    } catch (e) {
      fail();
      toast(e.message, 'error');
    } finally {
      setBusy('');
    }
  };
  /** Seen at once, and saved behind it. If that fails the cards go back to how they were. */
  const queue = useRef(Promise.resolve());
  const put = (cards, enabled) => {
    const ids = cards.filter((x) => x.enabled !== enabled).map((x) => x.id);
    if (!ids.length) return;
    const flip = (to) => setSet((s) => ({ ...s, list: s.list.map((x) => (ids.includes(x.id) ? { ...x, enabled: to } : x)) }));
    flip(enabled);
    queue.current = queue.current.then(() => api(path, { method: 'PUT', body: { [enabled ? 'on' : 'off']: ids } })).catch((e) => {
      flip(!enabled);
      fail();
      toast(e.message, 'error');
    });
  };
  const rename = () => run('name', async () => {
    const d = await api(path, { method: 'PUT', body: { name } });
    setSet((s) => ({ ...s, name: d.set.name }));
    setName(null);
  });
  const remove = () => run('delete', async () => {
    await api(path, { method: 'DELETE' });
    setSure(false);
    router.back();
    toast(tr('wwe.one.deleted', { name: set.name }));
  });

  if (!set) return <Page header={<Header title={tr('cricket.manager')} />}>{error ? <Empty icon={WifiOff} title={tr('wwe.one.failed')} text={error}><Btn title={tr('common.again')} variant="second" onPress={load} /></Empty> : <Spinner />}</Page>;

  const on = list.filter((x) => x.enabled).length;
  const some = shown.length < list.length; // then everybody shown can be put in or taken out in one go
  return (
    <Page
      scroll={false}
      maxWidth={860}
      header={<Header title={set.name} sub={`${formatName(set.format, true)} · ${tr('cricket.set.in', { n: on, all: list.length })}`} right={<IconBtn icon={Pencil} label={tr('cricket.set.rename')} onPress={() => setName(set.name)} />} />}
      footer={<Btn title={tr('cricket.set.own')} icon={Plus} variant="second" onPress={() => router.push(`/cricket/card/new?set=${set.id}`)} />}
    >
      <CardGrid
        items={shown}
        keyOf={(card) => card.id}
        cardOf={(card) => card}
        find={{ value: find, onChange: setFind, label: tr('cricket.players.find') }}
        above={(
          <>
            <T v="small">{tr('cricket.set.tap')}</T>
            {on < FEWEST && <Notice icon={Plus} title={tr('cricket.set.few', { n: FEWEST })} />}
            <Row gap={8}>
              <Chip even label={tr('cricket.players.all')} on={!only} onPress={() => setOnly(false)} />
              <Chip even label={tr('cricket.set.only', { n: on })} on={only} onPress={() => setOnly(true)} />
            </Row>
            {[ROLES.slice(0, 2), ROLES.slice(2)].map((two) => <Row key={two[0]} gap={8}>{two.map((r) => <Chip key={r} even label={tr(`cricket.roles.${r}`)} on={role === r} onPress={() => setRole(role === r ? null : r)} />)}</Row>)}
          </>
        )}
        below={(
          <Row style={{ justifyContent: 'space-between' }}>
            <Link title={some ? tr('cricket.set.allIn.these', { n: shown.length }) : tr('cricket.set.allIn')} disabled={!shown.some((x) => !x.enabled)} onPress={() => put(shown, true)} />
            <Link title={some ? tr('cricket.set.allOut.these', { n: shown.length }) : tr('cricket.set.allOut')} disabled={!shown.some((x) => x.enabled)} onPress={() => put(shown, false)} />
          </Row>
        )}
        empty={<Empty icon={Search} title={q ? tr('cricket.players.none', { name: find.trim() }) : tr('cricket.set.nobody')} />}
        onPress={(card) => { tap(); put([card], !card.enabled); }}
        onLong={(card, index) => { tap(); setView(index); }}
        labelOf={(card) => card.name}
        roleOf={(card) => ({ accessibilityRole: 'switch', accessibilityState: { checked: card.enabled }, accessibilityHint: tr('cricket.set.tap') })}
        over={(card, w) => (
          <>
            {!card.enabled && <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: w * 0.07, backgroundColor: 'rgba(9,9,32,0.6)' }]} />}
            <View pointerEvents="none" style={[st.mark, { bottom: w * 0.24 + 5 }, card.enabled ? { backgroundColor: c.good, borderColor: '#06281c' } : { backgroundColor: 'rgba(9,9,32,0.75)', borderColor: '#ffffff' }]}>
              {card.enabled ? <Check size={17} color="#04231a" strokeWidth={3.4} /> : <Plus size={16} color="#ffffff" strokeWidth={3} />}
            </View>
            {!card.original && <View style={[st.edit, { bottom: w * 0.24 + 3 }]}><IconBtn icon={Pencil} size={32} label={tr('cricket.own.edit.name', { name: card.name })} onPress={() => router.push(`/cricket/card/${card.id}?set=${set.id}`)} /></View>}
          </>
        )}
      />
      <Viewer cards={shown} attributes={set.attributes} start={view} onClose={() => setView(null)} />

      <Sheet open={name !== null} onClose={() => setName(null)} title={tr('cricket.set.rename')}>
        <Field label={tr('common.name')} value={name ?? ''} onChangeText={setName} maxLength={40} />
        <Btn title={tr('common.save')} loading={busy === 'name'} disabled={(name ?? '').trim().length < 2} onPress={rename} />
        <Btn title={tr('wwe.one.delete')} icon={Trash2} variant="danger" onPress={() => { setName(null); setSure(true); }} />
      </Sheet>
      <Sheet open={sure} onClose={() => setSure(false)} title={tr('wwe.ask.delete', { name: set.name })}>
        <T v="muted">{`${tr('cricket.set.delete.text')} ${tr('wwe.ask.noWay')}`}</T>
        <Row>
          <Btn title={tr('wwe.ask.keep')} variant="second" flex onPress={() => setSure(false)} />
          <Btn title={tr('wwe.delete')} variant="danger" flex loading={busy === 'delete'} onPress={remove} />
        </Row>
      </Sheet>
    </Page>
  );
}

const st = StyleSheet.create({
  mark: { position: 'absolute', right: 6, width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', borderWidth: 2 },
  edit: { position: 'absolute', left: 5 },
});
