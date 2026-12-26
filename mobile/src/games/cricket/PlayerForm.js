/** The fields for a cricketer. An admin fills them in for both formats (app/(app)/cricket/player), you for a player of your own (…/cricket/card). */
import { StyleSheet, View } from 'react-native';
import { Chip, Field, Row, T } from '../../kit';
import { tr } from '../../platform/language';
import { statName } from '../wwe/labels';
import { TEAMS, readStat, writeStat } from './local/formats';

const EXAMPLE = { number: '9336', decimal: '40.41', score: '113*', bowling: '5/32' };
/** One format's record as it is typed. `r`: what is saved, if anything is. */
export const typed = (r, f) => ({
  on: r ? r.enabled !== false : false, team: r?.team ?? 'CSK', years: r?.years ?? '', cups: (r?.cups ?? []).join(', '),
  text: r ? Object.fromEntries(f.attributes.map((a) => [a.key, writeStat(a, r.stats?.[a.key])])) : {},
});
const years = (text) => text.match(/\d{4}/g) ?? [];
/** The same for the server, which reads the figures itself. */
export const written = (r) => ({ team: r.team, years: r.years, cups: years(r.cups), stats: r.text });
/** The same for the card at the top of the page. */
export const readable = (r, f) => ({ ...r, cups: years(r.cups).map(Number), stats: Object.fromEntries(f.attributes.map((a) => [a.key, readStat(a, r.text[a.key]) ?? null])) });
const wrong = (r, a) => readStat(a, r.text[a.key]) === undefined;
export const unreadable = (r, f) => f.attributes.some((a) => wrong(r, a));

export function Choice({ label, options, name = (x) => x, value, onChange }) {
  return (
    <View style={{ gap: 7 }}>
      <T v="bold" style={{ fontSize: 13.5 }}>{label}</T>
      <View style={s.choice}>{options.map((o) => <Chip key={o} label={name(o)} on={o === value} onPress={() => onChange(o)} />)}</View>
    </View>
  );
}

/** Team or World Cups, the years, and every figure of one format. */
export function Record({ f, r, onChange }) {
  return (
    <>
      {f.key === 'ipl' && <Choice label={tr('cricket.player.team')} options={Object.keys(TEAMS)} value={r.team} onChange={(team) => onChange({ team })} />}
      <Row style={{ alignItems: 'flex-start' }}>
        <View style={{ flex: 1 }}><Field label={tr('cricket.player.years')} value={r.years} onChangeText={(text) => onChange({ years: text })} maxLength={11} placeholder="2008–2026" keyboardType="numbers-and-punctuation" /></View>
        {f.key === 'odi' && <View style={{ flex: 1 }}><Field label={tr('cricket.player.cups')} value={r.cups} onChangeText={(cups) => onChange({ cups })} maxLength={40} placeholder="1983, 2011" keyboardType="numbers-and-punctuation" /></View>}
      </Row>
      <View><T v="bold">{tr('cricket.player.figures')}</T><T v="small">{tr('cricket.player.figures.text')}</T></View>
      <View style={s.figures}>
        {f.attributes.map((a) => (
          <View key={a.key} style={s.figure}>
            <Field
              label={statName(a)} value={r.text[a.key] ?? ''} onChangeText={(text) => onChange({ text: { ...r.text, [a.key]: text } })} placeholder="N/A" maxLength={8}
              keyboardType={a.format === 'score' || a.format === 'bowling' ? 'numbers-and-punctuation' : 'decimal-pad'} error={wrong(r, a) ? tr('server.cricket.read', { stat: statName(a), example: EXAMPLE[a.format] }) : undefined}
            />
          </View>
        ))}
      </View>
    </>
  );
}

const s = StyleSheet.create({
  choice: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  figures: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  figure: { flexBasis: '46%', flexGrow: 1 },
});
