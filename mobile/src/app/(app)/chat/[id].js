import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MessageCircle, WifiOff } from 'lucide-react-native';
import { Avatar, Btn, Empty, Header, Row, Sheet, Spinner, T } from '../../../kit';
import { shortDate } from '../../../lib/format';
import { useAuth } from '../../../state/auth';
import { useChat } from '../../../state/chat';
import { useSocial } from '../../../state/social';
import { useToast } from '../../../state/toast';
import Bubble from '../../../platform/chat/Bubble';
import Composer from '../../../platform/chat/Composer';
import { RetroScreen } from '../../../platform/Screen';
import { said, tr } from '../../../platform/language';
import { useLanguage } from '../../../platform/language/TranslationProvider';
import { presenceOf } from '../../../platform/social/People';

/** Two friends write to each other. */
export default function ChatPage() {
  useLanguage();
  return <RetroScreen><Conversation /></RetroScreen>;
}

const dayOf = (at) => new Date(at).toDateString();

function Conversation() {
  const id = Number(useLocalSearchParams().id);
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { send, page, read, listen, report, newId } = useChat();
  const { state, player } = useSocial();
  const toast = useToast();
  const friend = state?.friends.find((f) => f.id === id);
  const [other, setOther] = useState(null); // somebody who isn't a friend any more
  const [messages, setMessages] = useState(null); // from the server, the newest first
  const [hour, setHour] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setHour(Date.now()), 60_000); return () => clearInterval(t); }, []);
  const [mine, setMine] = useState([]); // on their way, or not arrived: { clientId, text, at, state }
  const [more, setMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [may, setMay] = useState({ canWrite: true });
  const [error, setError] = useState('');
  const [bad, setBad] = useState(null); // the message that is to be reported
  const newest = useRef(0);
  const name = friend?.username ?? other?.username ?? '';

  const load = useCallback(() => {
    setError('');
    page(id).then((p) => { setMessages((all) => join(p.messages, all ?? [])); setMore((m) => m || p.more); setMay(p); }).catch((e) => setError(e.message));
  }, [id, page]);
  useEffect(load, [load]);
  useEffect(() => { if (!friend && state) player(id).then(setOther).catch(() => {}); }, [id, !!friend, !!state]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => listen((m) => {
    if (m.with !== id) return;
    setMessages((all) => join([m], all ?? []));
    setMine((all) => all.filter((x) => x.clientId !== m.clientId));
  }), [id, listen]);
  // What is on the screen has been read.
  useEffect(() => {
    const top = messages?.[0]?.id ?? 0;
    if (top > newest.current) { newest.current = top; read(id, top); }
  }, [messages, id, read]);

  const deliver = async (m) => {
    setMine((all) => [{ ...m, state: 'sending' }, ...all.filter((x) => x.clientId !== m.clientId)]);
    try {
      const done = await send(id, m.text, m.clientId);
      setMessages((all) => join([done], all ?? []));
      setMine((all) => all.filter((x) => x.clientId !== m.clientId));
    } catch (e) {
      setMine((all) => all.map((x) => (x.clientId === m.clientId ? { ...x, state: 'failed' } : x)));
      toast(e.message, 'error');
    }
  };
  const older = async () => {
    if (loading || !more || !messages?.length) return;
    setLoading(true);
    await page(id, messages.at(-1).id).then((p) => { setMessages((all) => join(all, p.messages)); setMore(p.more); }).catch(() => {});
    setLoading(false);
  };
  const list = useMemo(() => [...mine, ...(messages ?? []).filter((m) => hour - new Date(m.at) < 24 * 3600_000)], [mine, messages, hour]); // nothing older than a day, as on the server

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'web' ? undefined : 'padding'}>
      <Header
        title={name || ' '} sub={friend ? presenceOf(friend) : undefined}
        right={!!name && <Pressable onPress={() => router.push(`/player/${id}`)} accessibilityRole="button" accessibilityLabel={tr('social.view')} hitSlop={6}><Avatar name={name} size={42} online={friend?.online} /></Pressable>}
      />
      <View style={s.page}>
        {!messages && !error && <Spinner />}
        {!messages && !!error && <Empty icon={WifiOff} title={error}><Btn title={tr('common.again')} variant="second" onPress={load} /></Empty>}
        {!!messages && !list.length && <View style={{ flex: 1, justifyContent: 'center' }}><Empty icon={MessageCircle} title={tr('chat.none')} text={tr('chat.none.text', { name })} /></View>}
        {!!messages && list.length > 0 && (
          <FlatList
            data={list} inverted keyExtractor={(m) => String(m.clientId ?? m.id)} onEndReached={older} onEndReachedThreshold={0.4}
            keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingVertical: 10 }}
            renderItem={({ item: m, index }) => {
              const before = list[index + 1]; // the one above it
              const isMine = m.from === undefined || m.from === user.id;
              const newDay = !before || dayOf(before.at) !== dayOf(m.at);
              const first = newDay || (before.from === undefined || before.from === user.id) !== isMine;
              return (
                <View>
                  {newDay && <T v="small" style={s.day}>{dayOf(m.at) === new Date().toDateString() ? tr('chat.today') : shortDate(m.at)}</T>}
                  <Bubble mine={isMine} text={m.text} at={m.at} first={first} state={m.state} onPress={() => deliver(m)} onLongPress={isMine ? undefined : () => setBad(m)} />
                </View>
              );
            }}
            ListFooterComponent={loading ? <Spinner /> : !more ? <T v="small" style={s.kept}>{tr('chat.kept')}</T> : null}
          />
        )}
      </View>
      <View style={[s.foot, { paddingBottom: insets.bottom + 10 }]}>
        {may.canWrite === false ? <T v="muted" style={{ textAlign: 'center', paddingVertical: 12 }}>{said(may.why)}</T>
          : <Composer onSend={(text) => deliver({ clientId: newId(), text, at: Date.now() })} disabled={!messages} />}
      </View>
      <Sheet open={!!bad} onClose={() => setBad(null)} title={tr('chat.report')}>
        <T v="muted">{tr('chat.report.text', { text: String(bad?.text ?? '').slice(0, 120), name })}</T>
        <Row>
          <Btn title={tr('common.cancel')} variant="second" flex onPress={() => setBad(null)} />
          <Btn title={tr('chat.report.go')} variant="danger" flex onPress={() => { const m = bad; setBad(null); report({ message: m.id }).then(() => toast(tr('social.report.done'), 'success')).catch((e) => toast(e.message, 'error')); }} />
        </Row>
      </Sheet>
    </KeyboardAvoidingView>
  );
}

/** Two lists into one, the newest first and each message once. */
function join(a, b) {
  const seen = new Set();
  return [...a, ...b].filter((m) => !seen.has(m.id) && seen.add(m.id)).sort((x, y) => y.id - x.id);
}

const s = StyleSheet.create({
  page: { flex: 1, width: '100%', maxWidth: 640, alignSelf: 'center', paddingHorizontal: 14 },
  foot: { width: '100%', maxWidth: 640, alignSelf: 'center', paddingHorizontal: 12, paddingTop: 6 },
  day: { alignSelf: 'center', marginTop: 16, marginBottom: 4 },
  kept: { textAlign: 'center', paddingVertical: 14 },
});
