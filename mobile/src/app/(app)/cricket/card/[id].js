import { useCallback, useEffect, useState } from 'react';
import { BackHandler, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { ImagePlus, Trash2, WifiOff } from 'lucide-react-native';
import { TrumpCard } from '../../../../games/cricket/Card';
import { Choice, Record, readable, typed, unreadable, written } from '../../../../games/cricket/PlayerForm';
import { formatName, roleName } from '../../../../games/cricket/figures';
import { COUNTRIES, ROLES, formatOf } from '../../../../games/cricket/local/formats';
import { cardOf } from '../../../../games/cricket/local/players';
import { pickPhoto } from '../../../../games/wwe/pickPhoto';
import { Btn, Empty, Field, Header, IconBtn, Page, Panel, Row, Sheet, Spinner, T } from '../../../../kit';
import { api } from '../../../../lib/api';
import { fail, success } from '../../../../lib/haptics';
import { tr } from '../../../../platform/language';
import { useLanguage } from '../../../../platform/language/TranslationProvider';
import { useToast } from '../../../../state/toast';

/** A player of your own in one of your card sets: add one, or change one. The card at the top shows every change as it's made. */
export default function OwnPlayer() {
  useLanguage();
  const { id, set: setId } = useLocalSearchParams();
  const toast = useToast();
  const [set, setSet] = useState(null);
  const [card, setCard] = useState(null); // as saved; null for a new one
  const [draft, setDraft] = useState(null); // { name, country, role, record }
  const [error, setError] = useState('');
  const [file, setFile] = useState(null); // a photo chosen but not saved yet
  const [bare, setBare] = useState(false); // the photo is to be removed
  const [dirty, setDirty] = useState(false);
  const [ask, setAsk] = useState(null); // 'leave' | 'delete'
  const [busy, setBusy] = useState('');
  const fresh = id === 'new';

  const load = useCallback(() => {
    setError('');
    api(`/cricket/sets/${setId}`).then(({ set: s }) => {
      const found = fresh ? null : s.list.find((x) => String(x.id) === String(id));
      if (!fresh && !found) throw new Error(tr('wwe.edit.gone'));
      const { team, years, cups, country } = found?.art ?? {};
      setSet(s);
      setCard(found);
      setDraft({ name: found?.name ?? '', country: country ?? 'India', role: found?.subtitle ?? ROLES[0], record: typed(found ? { team, years, cups, stats: found.stats } : null, formatOf(s.format)) });
    }).catch((e) => setError(e.message));
  }, [id, setId, fresh]);
  useEffect(load, [load]);
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { if (!dirty) return false; setAsk('leave'); return true; });
    return () => sub.remove();
  }, [dirty]);

  const title = fresh ? tr('cricket.own.new') : tr('cricket.player.edit');
  if (!draft) return <Page header={<Header title={title} />}>{error ? <Empty icon={WifiOff} title={tr('cricket.player.failed')} text={error}><Btn title={tr('common.again')} variant="second" onPress={load} /></Empty> : <Spinner />}</Page>;

  const f = formatOf(set.format);
  const change = (patch) => { setDirty(true); setDraft((d) => ({ ...d, ...patch })); };
  const upload = bare ? null : card?.photo;
  const has = Boolean(file || upload);
  const look = cardOf({ id: card?.id ?? 'new', no: 0, name: draft.name.trim() || tr('common.name'), country: draft.country, role: draft.role, photo: null, upload, [f.key]: readable(draft.record, f) }, f.key);

  const choose = async () => {
    setBusy('photo');
    try {
      const picked = await pickPhoto(400 * 1024);
      if (picked) { setFile(picked); setDirty(true); }
    } catch (e) {
      fail();
      toast(e.message || tr('wwe.edit.photo.failed'), 'error');
    } finally {
      setBusy('');
    }
  };
  const save = async () => {
    setBusy('save');
    let now = card;
    try {
      const body = { name: draft.name, country: draft.country, role: draft.role, ...written(draft.record) };
      now = (await (card ? api(`/cricket/cards/${card.id}`, { method: 'PUT', body }) : api(`/cricket/sets/${setId}/cards`, { method: 'POST', body }))).card;
      setCard(now); // from here on it exists, so trying again changes it instead of adding a second one
      if (file) await api(`/cricket/cards/${now.id}/photo`, { method: 'PUT', raw: { bytes: file.bytes, type: file.type }, timeout: 60000 });
      else if (bare && now.photo) await api(`/cricket/cards/${now.id}/photo`, { method: 'DELETE' });
      success();
      toast(tr('cricket.player.saved', { name: now.name }), 'success');
      router.back();
    } catch (e) {
      fail();
      toast(now !== card && file ? tr('wwe.edit.photo.half', { why: e.message }) : e.message, 'error');
      setBusy('');
    }
  };
  const remove = async () => {
    setBusy('delete');
    try {
      await api(`/cricket/cards/${card.id}`, { method: 'DELETE' });
      success();
      setAsk(null);
      router.back();
      toast(tr('wwe.edit.removed', { name: card.name }));
    } catch (e) {
      fail();
      toast(e.message, 'error');
      setBusy('');
    }
  };

  return (
    <Page
      header={<Header title={title} sub={set.name} onBack={() => (dirty ? setAsk('leave') : router.back())} right={card && <IconBtn icon={Trash2} label={tr('cricket.player.delete')} onPress={() => setAsk('delete')} />} />}
      footer={<Btn title={tr('cricket.player.save')} size="lg" loading={busy === 'save'} disabled={draft.name.trim().length < 2 || unreadable(draft.record, f) || busy === 'photo'} onPress={save} />}
    >
      <View style={{ alignItems: 'center' }}><TrumpCard card={look} attributes={f.attributes} width={230} uri={file?.uri} /></View>
      <Row>
        <Btn title={has ? tr('wwe.edit.photo.change') : tr('wwe.edit.photo.add')} icon={ImagePlus} variant="second" flex loading={busy === 'photo'} onPress={choose} />
        {has && <Btn title={tr('common.remove')} icon={Trash2} variant="ghost" label={tr('wwe.edit.photo.remove')} onPress={() => { setDirty(true); if (file) setFile(null); else setBare(true); }} />}
      </Row>
      <T v="small">{tr('cricket.own.text')}</T>

      <Panel>
        <Field label={tr('common.name')} value={draft.name} onChangeText={(name) => change({ name })} maxLength={28} placeholder={tr('cricket.player.name.example')} autoCapitalize="words" />
        <Choice label={tr('cricket.player.role')} options={ROLES} name={roleName} value={draft.role} onChange={(role) => change({ role })} />
        <Choice label={tr('cricket.player.country')} options={COUNTRIES} value={draft.country} onChange={(country) => change({ country })} />
      </Panel>
      <Panel>
        <T v="h2">{formatName(f.key)}</T>
        <Record f={f} r={draft.record} onChange={(patch) => change({ record: { ...draft.record, ...patch } })} />
      </Panel>

      <Sheet open={ask === 'leave'} onClose={() => setAsk(null)} title={tr('wwe.ask.unsaved')}>
        <T v="muted">{tr('wwe.ask.unsaved.card')}</T>
        <Row>
          <Btn title={tr('wwe.ask.editing')} variant="second" flex onPress={() => setAsk(null)} />
          <Btn title={tr('common.leave')} variant="danger" flex onPress={() => { setAsk(null); router.back(); }} />
        </Row>
      </Sheet>
      <Sheet open={ask === 'delete'} onClose={() => setAsk(null)} title={tr('wwe.ask.delete', { name: card?.name ?? '' })}>
        <T v="muted">{tr('wwe.edit.delete.text', { set: set.name })}</T>
        <Row>
          <Btn title={tr('wwe.ask.keep')} variant="second" flex onPress={() => setAsk(null)} />
          <Btn title={tr('wwe.delete')} variant="danger" flex loading={busy === 'delete'} onPress={remove} />
        </Row>
      </Sheet>
    </Page>
  );
}
