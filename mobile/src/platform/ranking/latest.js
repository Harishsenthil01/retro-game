/**
 * What the server says about the match that has just ended (`rank:result`): the new rating, XP and achievements. It often comes
 * before the page with the winner is there, so it is kept here until that page asks. The phone only shows it.
 */
import { useEffect, useState } from 'react';
import { api } from '../../lib/api';

const latest = new Map(); // game → result
const listeners = new Set();
export function noteResult(result) {
  latest.set(result.game, result);
  listeners.forEach((tell) => tell(result));
}

const PATIENCE = 1500; // ms, then the phone asks: maybe it wasn't connected at that moment
/** The result of exactly this match (`${code}-${startedAt}`), or null as long as there is none. */
export function useMatchResult(game, id, on = true) {
  const mine = () => { const r = latest.get(game); return r?.id === id ? r : null; };
  const [result, setResult] = useState(mine);
  useEffect(() => {
    if (!on) return undefined;
    const take = (r) => { if (r?.game === game && r.id === id) setResult(r); };
    take(latest.get(game));
    listeners.add(take);
    const timer = setTimeout(() => { if (!mine()) api(`/rank/${game}/last`).then(({ result: r }) => take(r)).catch(() => {}); }, PATIENCE);
    return () => { listeners.delete(take); clearTimeout(timer); };
  }, [game, id, on]); // eslint-disable-line react-hooks/exhaustive-deps
  return on ? result : null;
}
