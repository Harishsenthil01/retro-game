/**
 * How the computer plays Raja Rani. It knows its own card and what everybody at the table has seen.
 *
 *   easy    remembers who turned out not to have the card it is looking for
 *   medium  also knows which card it has given away itself, and who got it
 *   hard    also remembers where every card went that it knows, however often it has changed hands
 *
 * On no level it points at somebody whom everybody at the table has seen to hold another card. That goes for swaps too:
 * after "wrong" the hunter holds the card that wasn't the one they looked for, and it stays with them until it moves again.
 */
import { GameSpecificAIAdapter, pick } from '../../../platform/computer/GameSpecificAIAdapter.js';

export class RajaRaniAIAdapter extends GameSpecificAIAdapter {
  memory() {
    return { round: 0, seen: 0, role: null, not: {}, is: {}, own: {} };
  }

  observe(memory, view, me) {
    if (view.number !== memory.round) Object.assign(memory, this.memory(), { round: view.number, role: view.myRole });
    const from = view.logFrom ?? 0; // a long round is sent without its first moves
    for (const e of view.log.slice(Math.max(0, memory.seen - from))) {
      if (e.kind !== 'wrong') continue;
      const { seekerId, accusedId, targetRole, rule } = e;
      if (rule === 'swap') {
        // The accused takes the hunter's card. The hunter now holds a card that isn't the one they looked for.
        const moved = memory.is[accusedId];
        const ruledOut = [...(memory.not[accusedId] ?? []), targetRole];
        delete memory.is[accusedId];
        delete memory.not[accusedId];
        memory.not[seekerId] = ruledOut;
        delete memory.is[seekerId];
        delete memory.own[accusedId];
        memory.own[seekerId] = accusedId === me;
        if (accusedId === me) memory.is[seekerId] = memory.role; // I know what I gave away
        else if (moved !== undefined) memory.is[seekerId] = moved;
      } else if (rule === 'reshuffle') {
        memory.is = {};
        memory.not = {};
        memory.own = {};
      } else memory.not[accusedId] = [...(memory.not[accusedId] ?? []), targetRole];
    }
    memory.seen = from + view.log.length;
    memory.role = view.myRole;
  }

  legal(view, me) {
    return view.phase === 'seeking' && view.seekerId === me ? view.candidates : [];
  }

  choose({ view, legal, memory, level, rng }) {
    const target = view.targetRole;
    const possible = legal.filter((id) => !memory.not[id]?.includes(target));
    if (level === 'easy') return pick(possible.length ? possible : legal, rng);
    const knows = (id) => memory.is[id] !== undefined && (level === 'hard' || memory.own[id]);
    const sure = legal.find((id) => knows(id) && memory.is[id] === target);
    if (sure !== undefined) return sure;
    const left = possible.filter((id) => !knows(id));
    return pick(left.length ? left : possible.length ? possible : legal, rng);
  }
}
