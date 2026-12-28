import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Copy, Search, Send, UserPlus, UsersRound, WifiOff, X } from 'lucide-react-native';
import { Btn, Chip, Empty, Field, Header, IconBtn, Page, Panel, Row, Spinner, T, useKit } from '../../kit';
import { gameById, nameOf } from '../../games/registry';
import { useAuth } from '../../state/auth';
import { useRoom } from '../../state/room';
import { useSocial, waitingFor } from '../../state/social';
import { RetroScreen } from '../../platform/Screen';
import { tr } from '../../platform/language';
import { useLanguage } from '../../platform/language/TranslationProvider';
import { NewsBtn } from '../../platform/social/FriendsBar';
import { AddBtn, ago, Friend, Invitation, Person, Request, showNumber } from '../../platform/social/People';

/** Friends: who is there, who asks, who one has played with, and finding more. For every game. */
export default function PeoplePage() {
  useLanguage();
  return <RetroScreen><People /></RetroScreen>;
}

const TABS = ['friends', 'requests', 'played'];

function People() {
  const { state } = useSocial();
  const { offline } = useAuth();
  const { connected } = useRoom();
  const { tab: wanted } = useLocalSearchParams();
  const [tab, setTab] = useState(TABS.includes(wanted) ? wanted : 'friends');
  const [text, setText] = useState('');
  useEffect(() => { if (TABS.includes(wanted)) setTab(wanted); }, [wanted]);
  const header = <Header title={tr('social.title')} right={<NewsBtn />} />;
  if (!state) {
    return (
      <Page header={header}>
        {offline || !connected ? <Empty icon={WifiOff} title={tr('social.net')} text={tr('social.net.text')} /> : <Waiting />}
      </Page>
    );
  }
  const requests = state.asks.length + state.invites.length;
  return (
    <Page header={header}>
      <Field icon={Search} value={text} onChangeText={setText} placeholder={tr('social.find')} autoCapitalize="none" autoCorrect={false} maxLength={24} accessibilityLabel={tr('social.find')} />
      {text.trim().length >= 3 ? <Found text={text.trim()} /> : (
        <>
          <Row gap={7}>
            {TABS.map((t) => <Chip key={t} even={t === 'played' ? 1.25 : 1} label={`${tr(`social.tab.${t}`)}${t === 'requests' && requests ? ` ${requests}` : ''}`} on={tab === t} onPress={() => setTab(t)} />)}
          </Row>
          {tab === 'friends' && <Friends state={state} />}
          {tab === 'requests' && <Requests state={state} />}
          {tab === 'played' && <Played state={state} />}
          <TellFriends n={state.me.invited} />
        </>
      )}
    </Page>
  );
}

/** The picture comes a moment after the connection. An older server never sends it. */
function Waiting() {
  const [long, setLong] = useState(false);
  useEffect(() => { const t = setTimeout(() => setLong(true), 6000); return () => clearTimeout(t); }, []);
  return long ? <Empty icon={UsersRound} title={tr('social.title')} text={tr('social.older')} /> : <Spinner />;
}

function Friends({ state }) {
  const k = useKit();
  const { friends, invites } = state;
  const stars = friends.filter((f) => f.favourite);
  const rest = friends.filter((f) => !f.favourite);
  const groups = [['favourites', stars], ['online', rest.filter((f) => f.online)], ['offline', rest.filter((f) => !f.online)]].filter(([, list]) => list.length);
  return (
    <>
      {invites.length > 0 && <Panel tone="strong">{invites.map((i, n) => <Invitation key={i.id} invite={i} first={n === 0} />)}</Panel>}
      {!friends.length && <Panel><Empty icon={UserPlus} title={tr('social.none.title')} text={tr('social.none.text')} /></Panel>}
      {groups.map(([name, list]) => (
        <Panel key={name} style={{ gap: 4 }}>
          <T v="bold" style={{ color: k.c.muted, fontSize: 14 }}>{`${tr(`social.${name}`)} · ${list.length}`}</T>
          <View>{list.map((f, i) => <Friend key={f.id} who={f} first={i === 0} />)}</View>
        </Panel>
      ))}
    </>
  );
}

function Requests({ state }) {
  const k = useKit();
  const { takeBack, remove } = useSocial();
  const { asks, asked, invites, sent } = state;
  return (
    <>
      {!waitingFor(state) && !asked.length && !sent.length && <Panel><Empty title={tr('social.requests.none')} /></Panel>}
      {invites.length > 0 && <Panel tone="strong">{invites.map((i, n) => <Invitation key={i.id} invite={i} first={n === 0} />)}</Panel>}
      {asks.length > 0 && (
        <Panel style={{ gap: 4 }}>
          <T v="bold" style={{ color: k.c.muted, fontSize: 14 }}>{tr('social.requests.in')}</T>
          <View>{asks.map((p, i) => <Request key={p.id} who={p} first={i === 0} />)}</View>
        </Panel>
      )}
      {asked.length + sent.length > 0 && (
        <Panel style={{ gap: 4 }}>
          <T v="bold" style={{ color: k.c.muted, fontSize: 14 }}>{tr('social.requests.out')}</T>
          <View>
            {sent.map((x, i) => <Person key={`i${x.id}`} who={x.who} first={i === 0} line={`${nameOf(gameById(x.game))} · ${tr('social.waits')}`} right={<Btn title={tr('social.takeBack')} size="sm" variant="second" onPress={() => takeBack(x.id)} />} />)}
            {asked.map((p, i) => <Person key={p.id} who={p} first={i === 0 && !sent.length} line={tr('social.waits')} right={<IconBtn icon={X} size={40} label={`${tr('social.takeBack')}: ${p.username}`} onPress={() => remove(p)} />} />)}
          </View>
        </Panel>
      )}
    </>
  );
}

function Played({ state }) {
  if (!state.recent.length) return <Panel><Empty icon={UsersRound} title={tr('social.played.none')} text={tr('social.played.none.text')} /></Panel>;
  return (
    <Panel>
      <View>
        {state.recent.map((p, i) => <Person key={p.id} who={p} first={i === 0} line={`${nameOf(gameById(p.game))} · ${ago(p.at)}`} right={<AddBtn who={p} is={p.is} />} />)}
      </View>
    </Panel>
  );
}

function Found({ text }) {
  const { find } = useSocial();
  const [people, setPeople] = useState(null);
  const [error, setError] = useState('');
  const latest = useRef('');
  useEffect(() => {
    latest.current = text;
    const t = setTimeout(() => {
      find(text).then((list) => { if (latest.current === text) { setPeople(list); setError(''); } }).catch((e) => setError(e.message));
    }, 350); // while somebody is still typing nothing is asked
    return () => clearTimeout(t);
  }, [text, find]);
  if (error) return <Panel><Empty title={error} /></Panel>;
  if (!people) return <Spinner />;
  if (!people.length) return <Panel><Empty icon={Search} title={tr('social.find.none')} text={tr('social.find.none.text')} /></Panel>;
  return <Panel><View>{people.map((p, i) => <Person key={p.id} who={p} first={i === 0} line={showNumber(p.number)} right={<AddBtn who={p} is={p.is} />} />)}</View></Panel>;
}

/** The app itself, for friends who don't have it. Something else than an invitation into a room, so it says so. */
export function TellFriends({ n }) {
  const k = useKit();
  const { shareApp, copyApp } = useSocial();
  return (
    <Panel>
      <T v="h2">{tr('social.app.title')}</T>
      <T v="muted">{tr('social.app.text')}</T>
      <Row>
        <Btn title={tr('social.app.copy')} icon={Copy} variant="second" flex onPress={copyApp} />
        <Btn title={tr('social.app.send')} icon={Send} flex onPress={shareApp} />
      </Row>
      {n > 0 && <T v="small" style={{ color: k.c.good }}>{tr('social.app.count', { n })}</T>}
    </Panel>
  );
}
