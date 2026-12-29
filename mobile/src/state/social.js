/**
 * Friends: who they are, who of them is online, requests, invitations and news. The server keeps all of it and sends the whole
 * picture whenever something changes (`social:state`), so nothing in here has to be put together. `state` is null until it has
 * come, and stays null with an older server.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Share } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { router, usePathname } from 'expo-router';
import { useAuth } from './auth';
import { useRoom } from './room';
import { useToast } from './toast';
import { api } from '../lib/api';
import { fail, success } from '../lib/haptics';
import { gameAt, gameById, nameOf } from '../games/registry';
import { tr } from '../platform/language';
import { useCurtain } from '../platform/Curtain';
import { openGame } from '../platform/open';
import { noteResult } from '../platform/ranking/latest';
import { noteFaces } from '../platform/social/faces';
import { lookAtReferrer, onLink, takeLink } from '../platform/social/links';
import { useNotifications } from '../platform/social/notifications';

const SocialCtx = createContext(null);
export const useSocial = () => useContext(SocialCtx);
const NEW = 24 * 3600_000; // an account this young may have come through a friend

export function SocialProvider({ children }) {
  const { user, status, offline } = useAuth();
  const { socket, connected } = useRoom();
  const toast = useToast();
  const curtain = useCurtain();
  const path = usePathname();
  const [state, setState] = useState(null);
  const [ringing, setRinging] = useState([]); // invitations that have just come in
  const [expected, setExpected] = useState({}); // `${game}:${code}` -> who has been invited into that room and isn't there
  const [inMatch, setInMatch] = useState(false); // in a room whose match is running, whichever game it is
  const here = useRef(path);
  here.current = path;

  // ---- what the server says
  useEffect(() => {
    if (!socket) {
      setState(null);
      setRinging([]);
      setExpected({});
      return undefined;
    }
    const on = {
      'social:state': (s) => {
        noteFaces([...s.friends, ...s.asks, ...s.asked, ...s.recent, ...s.blocked, ...s.invites.map((i) => i.who), ...s.sent.map((i) => i.who), ...s.notices.map((n) => n.who)]);
        setState(s);
        const open = new Set(s.invites.map((i) => i.id));
        setRinging((all) => all.filter((i) => open.has(i.id)));
      },
      'social:presence': ({ id, ...now }) => setState((s) => s && { ...s, friends: s.friends.map((f) => (f.id === id ? { ...f, ...now } : f)) }),
      'social:invite': (i) => { noteFaces([i.who]); setRinging((all) => [...all.filter((x) => x.id !== i.id), i].slice(-3)); },
      'social:invite:over': ({ id }) => setRinging((all) => all.filter((i) => i.id !== id)),
      'social:room': ({ game, code, invited }) => { noteFaces(invited); setExpected((all) => ({ ...all, [`${game}:${code}`]: invited })); },
      'rank:result': noteResult,
      'social:news': ({ kind, who }) => {
        if (kind === 'declined') toast(tr('social.invite.declined', { name: who.username }));
        else toast(tr(`social.news.${kind}`, { name: who.username }), 'success');
      },
    };
    const table = (event, now) => { if (now?.code && String(event).endsWith(':state')) setInMatch(['playing', 'round_end'].includes(now.status)); };
    for (const [event, fn] of Object.entries(on)) socket.on(event, fn);
    socket.onAny(table);
    return () => { for (const [event, fn] of Object.entries(on)) socket.off(event, fn); socket.offAny(table); };
  }, [socket, toast]);
  useEffect(() => { if (user) noteFaces([user]); }, [user]);

  /** Does something at the server. What goes wrong is said, and gives back undefined. */
  const act = useCallback(async (method, where, body, { quiet } = {}) => {
    try {
      return await api(`/social${where}`, { method, body });
    } catch (e) {
      if (!quiet) { fail(); toast(e.message, 'error'); }
      return undefined;
    }
  }, [toast]);

  // ---- into a room, from wherever one is
  const enter = useCallback(({ game: id, code }) => {
    const game = gameById(id);
    if (!game) return;
    if (gameAt(here.current)?.id === id) {
      if (here.current !== game.room(code)) router.push(game.room(code));
      return;
    }
    router.dismissTo('/hub');
    openGame(curtain, game, code);
  }, [curtain]);

  const go = useMemo(() => ({
    async ask(who) {
      const r = await act('POST', `/ask/${who.id}`);
      if (r) { success(); toast(tr(r.is === 'friend' ? 'social.friend.now' : 'social.asked.done', { name: who.username }), 'success'); }
      return r?.is;
    },
    async answer(who, yes) {
      const r = await act('POST', `/answer/${who.id}`, { yes });
      if (r?.is === 'friend') { success(); toast(tr('social.friend.now', { name: who.username }), 'success'); }
      return r;
    },
    remove: (who) => act('DELETE', `/friend/${who.id}`),
    favourite: (who, on) => act('PUT', `/favourite/${who.id}`, { on }),
    block: (who, on) => act('PUT', `/block/${who.id}`, { on }),
    async report(who, reason) {
      if (await act('POST', `/report/${who.id}`, { reason })) toast(tr('social.report.done'), 'success');
    },
    /** A room of this game with these friends invited, and into it. */
    async play(friends, game) {
      const r = await act('POST', '/play', { to: friends.map((f) => f.id), game });
      if (!r) return false;
      success();
      enter(r);
      return true;
    },
    /** One more friend into the room one is in. */
    async invite(friend, game) {
      const r = await act('POST', '/play', { to: friend.id, game });
      if (r) { success(); toast(tr('social.invite.sent', { name: friend.username }), 'success'); }
      return !!r;
    },
    async take(invite, yes) {
      if (yes && !gameById(invite.game)) { toast(tr('common.game.missing'), 'info'); return false; } // the seat would be taken for nothing
      setRinging((all) => all.filter((i) => i.id !== invite.id));
      const r = await act('POST', `/invite/${invite.id}`, { yes });
      if (r && yes) { success(); enter(r); }
      return !!r;
    },
    later: (invite) => setRinging((all) => all.filter((i) => i.id !== invite.id)),
    takeBack: (id) => act('DELETE', `/invite/${id}`),
    read: () => act('POST', '/read', {}, { quiet: true }),
    async picture(avatar) {
      const r = await act('PUT', '/avatar', { avatar });
      if (r) { success(); noteFaces([{ username: user?.username, avatar: r.avatar }]); }
      return r;
    },
    privacy: (what) => act('PUT', '/privacy', what),
    find: (text) => api(`/social/find?q=${encodeURIComponent(text)}`).then((r) => { noteFaces(r.people); return r.people; }),
    player: (id) => api(`/social/player/${id}`).then((p) => { noteFaces([p]); return p; }),
    look: (token) => api(`/social/link/${encodeURIComponent(token)}`),
    async follow(token) {
      const r = await act('POST', `/link/${encodeURIComponent(token)}`);
      if (r) { success(); enter(r); }
      return !!r;
    },
    /** The phone's own way of sharing, with a link into the room. An older server has no links: then the code goes along as before. */
    async shareRoom(game, code) {
      const link = (await act('POST', '/link', { game, code }, { quiet: true }))?.url;
      const name = nameOf(gameById(game));
      const message = link?.startsWith('http') ? tr('social.share.room', { game: name, link }) : tr('common.share', { game: name, code });
      await Share.share({ message }).catch(() => {});
    },
    async shareApp() {
      const link = (await act('GET', '/link'))?.url;
      if (link) await Share.share({ message: tr('social.share.app', { link }) }).catch(() => {});
    },
    async copyApp() {
      const link = (await act('GET', '/link'))?.url;
      if (!link) return;
      await Clipboard.setStringAsync(link);
      success();
      toast(tr('social.copied'), 'success');
    },
  }), [act, enter, toast, user?.username]);

  // ---- an invitation that was tapped outside the app: it waits until somebody is signed in and connected
  const ready = status === 'in' && !offline && connected;
  const young = !!user?.createdAt && Date.now() - new Date(user.createdAt).getTime() < NEW;
  const follow = useCallback(async () => {
    const link = await takeLink();
    if (!link) return;
    if (young) await act('POST', '/came', { token: link.token }, { quiet: true }); // whose link it was
    if (link.kind === 'i') router.push(`/join?token=${encodeURIComponent(link.token)}`);
  }, [young, act]);
  useEffect(() => { lookAtReferrer(); }, []);
  useEffect(() => {
    if (!ready) return undefined;
    follow();
    return onLink(follow);
  }, [ready, follow]);

  useNotifications({ on: ready && !!state?.push && (state.friends.length > 0 || state.asks.length > 0) });

  const value = { state, ringing, expected, inMatch, enter, ...go };
  return <SocialCtx.Provider value={value}>{children}</SocialCtx.Provider>;
}

/** How many things wait for an answer. */
export const waitingFor = (state) => (state ? state.asks.length + state.invites.length : 0);
