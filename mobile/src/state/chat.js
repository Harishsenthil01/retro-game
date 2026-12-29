/**
 * What friends write to each other, and what is said at the table. The server decides who may; here it is only kept for the screens.
 * Every message gets a number on the phone before it goes out: if the line breaks, it is sent again with the same one, and the
 * server takes it once.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { usePathname } from 'expo-router';
import { useAuth } from './auth';
import { useRoom } from './room';
import { useSocial } from './social';
import { useToast } from './toast';
import { api } from '../lib/api';
import { tap } from '../lib/haptics';
import { tr } from '../platform/language';

const ChatCtx = createContext(null);
export const useChat = () => useContext(ChatCtx);
let count = 0;
const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}-${++count}`;
const KEEP = 60;

export function ChatProvider({ children }) {
  const { user } = useAuth();
  const { socket, connected, emit } = useRoom();
  const { inMatch } = useSocial();
  const toast = useToast();
  const path = usePathname();
  const [talks, setTalks] = useState({}); // friend's id -> { last, unread }
  const [tables, setTables] = useState({}); // `${game}:${code}` -> { messages, unread }
  const [able, setAble] = useState(false); // an older server has no messages
  const listeners = useRef(new Set()); // the page of a conversation that is open
  const now = useRef({});
  now.current = { path, inMatch };
  const reading = useRef(null); // the table whose messages are on the screen

  const load = useCallback(() => {
    api('/chat/').then(({ conversations }) => {
      setAble(true);
      setTalks(Object.fromEntries(conversations.map((c) => [c.with, { last: c.last, unread: c.unread }])));
    }).catch((e) => { if (e.status === 404) setAble(false); });
  }, []);
  useEffect(() => { if (user && connected) load(); }, [user, connected, load]);
  useEffect(() => { if (!user) { setTalks({}); setTables({}); setAble(false); } }, [user]);

  useEffect(() => {
    if (!socket) return undefined;
    const on = {
      'chat:message': (m) => {
        listeners.current.forEach((tell) => tell(m));
        const mine = m.from !== m.with;
        const here = now.current.path === `/chat/${m.with}`;
        setTalks((all) => ({ ...all, [m.with]: { last: { id: m.id, text: m.text, at: m.at, mine }, unread: mine || here ? 0 : (all[m.with]?.unread ?? 0) + 1 } }));
        if (!mine && !here && !now.current.inMatch) toast(tr('chat.new', { name: m.name }));
      },
      'chat:read': ({ with: id }) => setTalks((all) => (all[id] ? { ...all, [id]: { ...all[id], unread: 0 } } : all)),
      'chat:room': ({ game, code, message }) => {
        const key = `${game}:${code}`;
        setTables((all) => {
          const was = all[key] ?? { messages: [], unread: 0 };
          if (was.messages.some((m) => m.no === message.no)) return all;
          return { ...all, [key]: { messages: [...was.messages, message].slice(-KEEP), unread: message.from === user?.id || reading.current === key ? 0 : was.unread + 1 } };
        });
      },
    };
    for (const [event, fn] of Object.entries(on)) socket.on(event, fn);
    return () => { for (const [event, fn] of Object.entries(on)) socket.off(event, fn); };
  }, [socket, toast, user?.id]);

  const go = useMemo(() => ({
    newId,
    /** Sends a private message; `id` is its number. The same one may be sent again. */
    send: (to, text, id) => emit('chat:send', { to, text, id }).then((r) => r.message),
    page: (who, before) => api(`/chat/${who}${before ? `?before=${before}` : ''}`),
    read: (who, upTo) => { setTalks((all) => (all[who]?.unread ? { ...all, [who]: { ...all[who], unread: 0 } } : all)); emit('chat:read', { with: who, upTo }).catch(() => {}); },
    listen: (tell) => { listeners.current.add(tell); return () => listeners.current.delete(tell); },
    report: (what) => api('/chat/report', { method: 'POST', body: what }),
    /** At the table: a text, or one of the ready sentences. */
    say: (game, code, what) => { tap(); return emit('chat:say', { game, code, ...what, id: newId() }); },
    /** What was said before this phone came to the table. */
    open: (game, code) => emit('chat:said', { game, code }).then(({ messages }) => setTables((all) => ({ ...all, [`${game}:${code}`]: { messages, unread: all[`${game}:${code}`]?.unread ?? 0 } }))).catch(() => {}),
    /** Whether the messages of a table are on the screen just now. */
    look: (key, on) => { reading.current = on ? key : null; if (on) setTables((all) => (all[key] ? { ...all, [key]: { ...all[key], unread: 0 } } : all)); },
  }), [emit]);

  const unread = Object.values(talks).reduce((n, t) => n + (t.unread ? 1 : 0), 0);
  return <ChatCtx.Provider value={{ talks, tables, able, unread, ...go }}>{children}</ChatCtx.Provider>;
}
