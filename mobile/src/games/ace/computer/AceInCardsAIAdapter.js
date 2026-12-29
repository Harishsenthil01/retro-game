/**
 * How the computer plays Ace in Cards.
 *
 *   easy    any card it may play
 *   medium  the rules of thumb everybody learns: get rid of high cards while that is safe, stay under the
 *           highest card on the table, cut with the highest card, count whether everybody can still follow, and
 *           lead low where a later player will cut, so that somebody in between has to take the pile
 *   hard    remembers which cards are out, who took which pile and who has run out of a suit, and thinks
 *           through what each of its cards could lead to
 *
 * It only knows its own hand. What the others hold it can work out as far as an attentive player could. On every level
 * it has seen who couldn't follow a suit, and thinks of the cut that is coming: it doesn't lead that suit to them as long
 * as it has another one, and if they still have to play it goes under the highest card on the table, or else as low as it can.
 */
import { GameSpecificAIAdapter, best } from '../../../platform/computer/GameSpecificAIAdapter.js';
import { DECK, SUITS, highest, playable, rested, strength, suitOf } from '../local/deck.js';

const PASS = 10; // what it is worth to hand the pile to somebody else, against getting rid of a high card
const DEALS = 26; // how many ways the hidden cards could lie are looked at for one decision

const leadOf = (table) => (table.length ? suitOf(table[0].card) : null);
const lowest = (cards) => cards.reduce((a, b) => (strength(b) < strength(a) ? b : a));
const strongest = (cards) => cards.reduce((a, b) => (strength(b) > strength(a) ? b : a));

/** Who still has to play in this turn round the table, in order. */
function toCome({ seats, table, counts, turnId }) {
  const at = seats.indexOf(turnId);
  return [...seats.slice(at + 1), ...seats.slice(0, at)].filter((id) => counts[id] > 0 && !table.some((x) => x.userId === id));
}

/**
 * How many players will have followed before somebody who has none of this card's suit cuts it: 0 if that is the very
 * next one, -1 if nobody is known to have run out of it. Everybody at the table has seen who couldn't follow.
 */
const cutAfter = (card, later, none) => later.findIndex((id) => none[id]?.[suitOf(card)]);

/**
 * Is somebody after me sure to cut this suit? Yes if one of them has shown to be out of it, or if fewer cards of it are
 * left with the others (`left`) than there are players to come.
 */
const cutComes = ({ suit, later, none, left = Infinity }) => later.length > 0 && (left < later.length || later.some((id) => none[id]?.[suit]));

/** What to choose from when the cut is coming: what stays under the highest card, or else only the lowest one. Whoever is highest takes it all. */
function duck(cards, table) {
  const top = strength(highest(table).card);
  const under = cards.filter((card) => strength(card) < top);
  return under.length ? under : [lowest(cards)];
}

/** How many cards of a suit the others still have, as far as I have seen the cards go: not those in my hand, on the table or out of the round. */
const leftOf = (suit, { hand, table, out }) => 13 - [...hand, ...table.map((x) => x.card), ...out].filter((card) => suitOf(card) === suit).length;

/**
 * How likely one of the players before the cut has to go over this card, and so takes the pile. `chance` looks at how many
 * higher cards are about and how many of all the hidden cards those players have.
 */
function handsOn(card, { later, none, counts, hand, table, out }) {
  const k = cutAfter(card, later, none);
  if (k < 1 || !counts) return 0;
  const seen = new Set([...hand, ...out, ...table.map((x) => x.card)]);
  const higher = DECK.filter((x) => suitOf(x) === suitOf(card) && strength(x) > strength(card) && !seen.has(x)).length;
  const sum = (ids) => ids.reduce((n, id) => n + counts[id], 0);
  return 1 - (1 - sum(later.slice(0, k)) / sum(later)) ** higher;
}

/**
 * How likely everybody after me can follow this suit, from the cards I haven't seen and how many each of them holds. With
 * eight players and six cards each somebody lacks it more often than not, with three hardly ever at the beginning.
 */
function allFollow(suit, { later, counts, hand, table, out }) {
  const hidden = 52 - hand.length - table.length - out.length;
  const others = 1 - leftOf(suit, { hand, table, out }) / Math.max(1, hidden); // how likely a hidden card is of another suit
  return later.reduce((all, id) => all * (1 - others ** (counts?.[id] ?? 0)), 1);
}

/** The rules of thumb. `last`: nobody plays after this card, so nobody can cut any more. `later`, `none`: who comes after, and what they have run out of. */
function sensible({ hand, legal = hand, table, last, later = [], none = {}, out = [], counts = null }) {
  const lead = leadOf(table);
  const safe = (suit) => allFollow(suit, { later, counts, hand, table, out }) > 0.5;
  if (!lead) {
    // While everybody most likely still has the suit, a high card is safe to get rid of. After that a low one is.
    const count = (card) => hand.filter((x) => suitOf(x) === suitOf(card)).length;
    // A suit that the next player cuts comes straight back, with one card more. If others play before that, one of
    // them may have a higher card and take it all: then a low one is the best bet.
    const risk = (card) => {
      const k = cutAfter(card, later, none);
      if (k < 0) return 0;
      if (k === 0) return 40;
      const on = handsOn(card, { later, none, counts, hand, table, out });
      return (14 + strength(card)) * (1 - on) - PASS * on;
    };
    const calm = legal.filter((card) => safe(suitOf(card)));
    if (calm.length) return best(calm, (card) => strength(card) - count(card) * 0.1 - risk(card), () => 0);
    return best(legal, (card) => -strength(card) + count(card) * 0.2 - risk(card), () => 0);
  }
  const mine = playable(hand, lead);
  if (suitOf(mine[0]) !== lead) return strongest(mine);
  if (last) return strongest(mine);
  if (cutComes({ suit: lead, later, none, left: leftOf(lead, { hand, table, out }) })) return strongest(duck(mine, table));
  const top = strength(highest(table).card);
  const under = mine.filter((card) => strength(card) < top);
  if (under.length) return strongest(under);
  return safe(lead) ? strongest(mine) : lowest(mine);
}

export class AceInCardsAIAdapter extends GameSpecificAIAdapter {
  memory() {
    return { round: 0, turn: 0, swept: 0, out: [], held: {}, none: {} };
  }

  observe(memory, view, me) {
    if (view.round !== memory.round) Object.assign(memory, this.memory(), { round: view.round });
    const { table, last, turn } = view;
    const lead = leadOf(table);
    for (const { userId, card } of table) {
      if (userId === me) continue;
      if (memory.held[userId]?.includes(card)) memory.held[userId] = memory.held[userId].filter((x) => x !== card);
      if (suitOf(card) !== lead) (memory.none[userId] ??= {})[lead] = true; // they would have had to follow
    }
    if (view.phase === 'sweep' && memory.swept !== turn) {
      memory.swept = turn;
      const cards = table.map((x) => x.card);
      if (last.kind !== 'cut') memory.out.push(...cards);
      else if (last.highId !== me) {
        // Everybody has seen what is in this pile.
        memory.held[last.highId] = [...(memory.held[last.highId] ?? []), ...cards];
        for (const card of cards) delete memory.none[last.highId]?.[suitOf(card)];
      }
    }
    for (const id of view.seats) if (!view.counts[id]) memory.held[id] = [];
  }

  legal(view, me) {
    return view.phase === 'play' && view.turnId === me && view.hand ? playable(view.hand, leadOf(view.table)) : [];
  }

  choose({ view, me, legal, memory, level, rng }) {
    const { hand, table } = view;
    const later = toCome({ ...view, turnId: me });
    const { none } = memory;
    // On no level a suit is led that the very next player is known to cut, as long as there is another one. (Now and
    // then it would be the better move by a hair, but to everybody at the table it looks like not paying attention.)
    // Nor does it lead one of the cards it has just had to take: people took that for the same card played twice.
    // And if somebody after it is known to cut, it doesn't throw a card on top that it would get straight back.
    const lead = leadOf(table);
    const own = table.length ? legal : rested(legal, view.pile);
    let calm;
    if (!table.length) calm = own.filter((card) => cutAfter(card, later, none) !== 0);
    else calm = suitOf(legal[0]) === lead && cutComes({ suit: lead, later, none }) ? duck(legal, table) : legal;
    const cards = calm.length ? calm : own;
    if (level === 'easy') return cards[Math.floor(rng() * cards.length)];
    const rule = sensible({ hand, legal: cards, table, last: !later.length, later, none, out: memory.out, counts: view.counts });
    if (level === 'medium') return rule;
    return think({ view, me, legal: cards, memory, later, rng }) ?? rule;
  }
}

/* ---------- hard: what could happen after each card */

/** How bad it is to be left with these cards: every card counts, and high ones and single ones more. */
function burden(hand, dangerous) {
  let sum = 0;
  for (const card of hand) sum += 1 + (strength(card) / 13) * 0.75 + (dangerous(card) ? 0.35 : 0);
  return sum;
}

function think({ view, me, legal, memory, later, rng }) {
  const { hand, table, counts, seats } = view;
  const others = seats.filter((id) => id !== me && counts[id] > 0);
  const gone = new Set([...memory.out, ...hand, ...table.map((x) => x.card)]);
  const held = Object.fromEntries(others.map((id) => [id, (memory.held[id] ?? []).filter((card) => !gone.has(card)).slice(0, counts[id])]));
  for (const id of others) for (const card of held[id]) gone.add(card);
  const hidden = DECK.filter((card) => !gone.has(card));
  // Higher cards of a suit that are still about: with none, a card of mine is the highest wherever it is played.
  const above = (card) => [...hidden, ...others.flatMap((id) => held[id])].filter((x) => suitOf(x) === suitOf(card) && strength(x) > strength(card)).length;
  const danger = new Set(hand.filter((card) => above(card) === 0));

  const deals = Array.from({ length: DEALS }, () => guess({ others, counts, held, hidden, none: memory.none, rng })).filter(Boolean);
  if (!deals.length) return null;
  // Cards of a suit next to each other do the same: one of them is enough to look at.
  const options = legal.filter((card, i) => !(i && suitOf(legal[i - 1]) === suitOf(card) && above(legal[i - 1]) === above(card)));
  return best(options, (card) => {
    let cost = 0;
    for (const deal of deals) cost += outcome({ card, me, hand, table, later, deal, danger, memory, counts });
    return -cost / deals.length;
  }, rng);
}

/** One way the hidden cards could lie: everyone gets as many as they have, and none of a suit they have run out of. */
function guess({ others, counts, held, hidden, none, rng }) {
  const need = Object.fromEntries(others.map((id) => [id, counts[id] - held[id].length]));
  const hands = Object.fromEntries(others.map((id) => [id, [...held[id]]]));
  const cards = [...hidden];
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  // The suits that the fewest players can have go first, so that they find a place.
  const open = (card) => others.filter((id) => !none[id]?.[suitOf(card)]).length;
  const places = Object.fromEntries(SUITS.map((s) => [s, open(`2${s}`)]));
  cards.sort((a, b) => places[suitOf(a)] - places[suitOf(b)]);
  for (const card of cards) {
    const can = others.filter((id) => need[id] > 0 && !none[id]?.[suitOf(card)]);
    const pool = can.length ? can : others.filter((id) => need[id] > 0);
    if (!pool.length) break;
    // More free places, more likely to have it.
    let x = rng() * pool.reduce((n, id) => n + need[id], 0);
    const id = pool.find((p) => (x -= need[p]) < 0) ?? pool.at(-1);
    hands[id].push(card);
    need[id] -= 1;
  }
  return hands;
}

/** What this card costs if the cards lie like this and the others play sensibly. */
function outcome({ card, me, hand, table, later, deal, danger, memory, counts }) {
  const played = [...table, { userId: me, card }];
  const lead = leadOf(played);
  let cut = suitOf(card) !== lead;
  for (let i = 0; i < later.length && !cut; i++) {
    const id = later[i];
    const theirs = deal[id];
    if (!theirs?.length) continue;
    const answer = sensible({ hand: theirs, table: played, last: i === later.length - 1, later: later.slice(i + 1), none: memory.none, out: memory.out, counts });
    played.push({ userId: id, card: answer });
    cut = suitOf(answer) !== lead;
  }
  const rest = hand.filter((x) => x !== card);
  const high = highest(played).userId;
  const mine = high === me;
  if (cut && mine) return burden([...rest, ...played.map((x) => x.card)], (x) => danger.has(x)) + 1.2;
  if (!rest.length) return -4; // out of cards, and the table goes with them
  let cost = burden(rest, (x) => danger.has(x));
  if (cut) cost -= 0.5; // somebody else has more cards now
  if (mine) {
    // I lead next. That is only a burden if all I could lead is likely to be cut.
    const safe = rest.some((x) => !danger.has(x));
    cost += safe ? 0.15 : 1.1;
  }
  return cost;
}
