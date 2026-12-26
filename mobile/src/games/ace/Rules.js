import { StyleSheet, View } from 'react-native';
import { Chip, Panel, Row, Stepper, T } from '../../kit';
import { tr } from '../../platform/language';
import { PlayingCard } from './PlayingCard';
import { cardName, stakes } from './labels';
import { penaltyFor } from './local/penalty';

/** How many rounds, and with that the last penalty card. What losing and winning a round means is the same in every match. */
export function Rounds({ value, set, limits }) {
  return (
    <Panel>
      <Row gap={14} style={{ alignItems: 'center' }}>
        <PlayingCard card={penaltyFor(value.rounds)} w={62} />
        <View style={{ flex: 1, gap: 7 }}>
          <View><T v="h2">{tr('ace.set.rounds')}</T><T v="small">{tr('ace.set.rounds.text', { stakes: stakes(value.rounds), card: cardName(penaltyFor(value.rounds)) })}</T></View>
          <Stepper label={tr('common.unit.rounds')} value={value.rounds} min={limits.rounds.min} max={limits.rounds.max} onChange={(rounds) => set({ rounds })} />
        </View>
      </Row>
      <T v="small">{tr('ace.set.rounds.rule')}</T>
      <View style={s.chips}>{[1, 4, 8, 12, 52].map((n) => <Chip even key={n} label={`${n}`} on={value.rounds === n} onPress={() => set({ rounds: n })} />)}</View>
    </Panel>
  );
}

/** The clock, which can be off. `local`: on one phone, where the shortest time is too short to pass it on. */
export function Timer({ value, set, local }) {
  return (
    <View style={{ gap: 9 }}>
      <T v="bold">{tr('common.turnTime')}</T>
      <View style={s.chips}>{(local ? [0, 15, 20, 30, 60] : [0, 10, 15, 20, 30, 45]).map((n) => <Chip even={n ? 1 : 1.45} key={n} label={n ? tr('common.sec', { n }) : tr('common.off')} on={value.turnSeconds === n} onPress={() => set({ turnSeconds: n })} />)}</View>
    </View>
  );
}

/** Everything the host of a room can set. The server checks it all again. */
export default function RulesForm({ value, onChange, game, minPlayers }) {
  const set = (patch) => onChange({ ...value, ...patch });
  const { limits } = game;
  return (
    <>
      <Panel>
        <Row>
          <View style={{ flex: 1 }}><T v="h2">{tr('common.players.title')}</T><T v="small">{tr('common.players.most')}</T></View>
          <Stepper label={tr('common.unit.players')} value={value.maxPlayers} min={Math.max(limits.minPlayers, minPlayers ?? 0)} max={limits.maxPlayers} onChange={(maxPlayers) => set({ maxPlayers })} />
        </Row>
        <Timer value={value} set={set} />
      </Panel>
      <Rounds value={value} set={set} limits={limits} />
    </>
  );
}

const s = StyleSheet.create({ chips: { flexDirection: 'row', gap: 7 } });
