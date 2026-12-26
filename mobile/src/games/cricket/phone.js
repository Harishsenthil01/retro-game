/**
 * Cricket Cards without a server: on one phone and against the computer, with IPL or ODI cards or a set of your own. The
 * rules, clocks and saving are those of WWE Cards (games/wwe/local, games/wwe/computer); the players come with the app. An
 * admin's changes and your own sets come along as soon as this phone has been online.
 */
import { cacheGet, getSetting, setSetting } from '../../db/repo';
import { cachedApi } from '../../lib/cachedApi';
import { createSoloTable } from '../wwe/computer/Table';
import { latest } from '../wwe/local/cards';
import { createLocalTable } from '../wwe/local/Table';
import { createRulesStore } from '../wwe/local/rules';
import { FORMATS, formatOf, played } from './local/formats';
import { ORIGINALS, deckOf as dealt } from './local/players';
import { host, match } from './match';

const PATH = '/cricket/players';
const PATIENCE = 1500; // for a server that is still waking up
const FRESH = 60_000;
let known = { at: 0, players: null };

/** The players as the server has them now; or as this phone saw them the last time; or as they come with the app. */
async function thePlayers() {
  if (Date.now() - known.at < FRESH) return known.players;
  const fresh = cachedApi(PATH).then((d) => d.players ?? null, () => null);
  const soon = await Promise.race([fresh, new Promise((done) => { setTimeout(() => done(null), PATIENCE); })]);
  if (soon) known = { at: Date.now(), players: soon };
  return soon ?? await cacheGet(`GET ${PATH}`).then((copy) => copy?.value?.players ?? null, () => null) ?? ORIGINALS;
}
/** After an admin has changed something: ask again. */
export const forgetPlayers = () => { known = { at: 0, players: null }; };

const setsOf = (players) => FORMATS.map((f) => {
  const { cards } = dealt(f.key, players);
  return { id: f.id, key: f.key, format: f.key, name: f.name, cards: cards.length, enabled: cards.length, builtIn: true };
});
/** Your own sets that have cards to play with. */
const ownSets = async () => (await latest('/cricket/formats')).sets.filter((s) => s.mine && s.enabled > 0);

/** The cards of a format, or of a set of your own, to deal from. */
export async function deckOf(setId) {
  const f = formatOf(setId ?? FORMATS[0].id);
  if (!f) {
    const { set } = await latest(`/cricket/sets/${setId}`);
    const cards = set.list.filter((c) => c.enabled);
    return { id: set.id, name: set.name, format: set.format, attributes: played(formatOf(set.format).attributes, cards), cards };
  }
  const { set, cards } = dealt(f.key, await thePlayers());
  return { ...set, format: f.key, cards };
}

export const phone = {
  ...match, ...createRulesStore('cricket', match.localGame), deckOf, Table: createLocalTable(match, deckOf),
  firstSets: setsOf(ORIGINALS), allSets: async () => [...setsOf(await thePlayers()), ...await ownSets().catch(() => [])],
};
export const solo = { host, Table: createSoloTable(host, match.localGame) };

/** IPL or ODI, chosen on the first screen: the start for a match on this phone and against the computer. (A room's rules are kept by state.js.) */
export async function startWith(setId) {
  phone.saveRules({ ...await phone.readRules(), setId, cardLimit: 0 });
  const key = `solo.${host.game.id}`; // where platform/computer/ComputerSetup.js keeps its choices
  const saved = await getSetting(key);
  await setSetting(key, { ...saved, rules: { ...saved?.rules, setId, cardLimit: 0 } });
}
