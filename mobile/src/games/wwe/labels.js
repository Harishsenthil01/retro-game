import { choices, tr } from '../../platform/language';
import { deckSize } from './format';

const pick = (rule, options, id) => choices('wwe', rule, options).find((o) => o.id === id)?.name.toLowerCase() ?? '';

/** The stats every card has. A set of your own can have others, which are called what you called them. */
export const STATS = { Rank: 'wwe.stat.rank', Fights: 'wwe.stat.fights', Chest: 'wwe.stat.chest', Biceps: 'wwe.stat.biceps', Height: 'wwe.stat.height', Weight: 'wwe.stat.weight' };
export const statName = ({ name }) => (Object.hasOwn(STATS, name) ? tr(STATS[name]) : name);

/** A room's rules in a few short labels. */
export function ruleLabels(config, game, cards) {
  const { rules } = game ?? {};
  return [
    tr('common.cards', { n: deckSize(config, cards, game?.limits) }),
    config.turnSeconds ? tr('common.turns', { n: config.turnSeconds }) : tr('common.noTimer'),
    config.maxRounds ? tr('common.rounds', { n: config.maxRounds }) : tr('wwe.label.all'),
    config.nextTurn === 'rotate' && tr('wwe.label.rotate'),
    config.tieRule !== 'repick' && tr('wwe.label.tie', { rule: pick('tieRule', rules?.tieRule, config.tieRule) }),
  ].filter(Boolean);
}
