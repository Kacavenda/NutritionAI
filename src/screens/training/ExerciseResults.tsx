import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Svg, { Line } from 'react-native-svg';
import { useApp } from '../../state/AppProvider';
import { Card, Icon, Label, styles } from '../../components/ui';
import { Badge, Cta, dense, fmt, Hint, Link, Metric, split, Title } from '../../components/JournalUI';
import { DiarySheet } from '../../components/DiarySheet';
import { shortBlock, repLabel } from '../../training/comparison';
import { estimate, type SetLog } from '../../training/model';
import type { AnalysisFilter, BlockResult, ExerciseAnalysis } from '../../training/exerciseAnalysis';

type Props = { filter: AnalysisFilter; analysis: ExerciseAnalysis };
const kg = (v: number) => fmt(v, 3) + ' kg';
const source = (s: SetLog) => fmt(s.kg, 3) + ' × ' + s.reps;
const rpe = (s: SetLog) => (s.rpe == null ? '–' : fmt(s.rpe, 3));
const count = (r: { sets: number; planned: number }) => (r.sets || '–') + ' / ' + (r.planned || '–');
const result = (v: number, filter: AnalysisFilter) => fmt(v, filter.mode === 'max' ? 1 : 3);
const subtitle = (row: BlockResult) =>
  row.best ? [row.block.source.name, row.best.week, row.best.day, 'RPE ' + rpe(row.best)].join(' · ') : '';

export function Highlights({ analysis, filter }: Props) {
  const { winner, record, previous, total, selected, recorded } = analysis;
  const { mode, reps } = filter;
  const volume = mode === 'volume';
  const records = mode === 'records';
  const personal = record && record.score === winner?.score;
  const first = personal && record === winner;
  const tag = volume ? 'Sva ponavljanja' : records ? repLabel(reps) : '1–10 pon.';
  return (
    <>
      <Title
        icon={volume ? 'bar-chart-outline' : records ? 'trophy-outline' : 'trending-up-outline'}
        end={records && !reps ? null : <Badge>{tag}</Badge>}
      >
        {volume
          ? 'Ukupan volumen'
          : !records
            ? 'Najviša procena 1RM'
            : personal
              ? 'Lični rekord'
              : 'Najbolje u izboru'}
      </Title>
      {winner?.score != null ? (
        <>
          <View style={split}>
            <Metric unit="kg" testID="exercise-best">
              {volume ? fmt(total.kg, 3) : result(winner.score, filter)}
            </Metric>
            {volume ? (
              <Badge>
                {total.sets} ser. · {total.reps} pon.
              </Badge>
            ) : !records && winner.best ? (
              <Badge>Iz serije {source(winner.best)}</Badge>
            ) : first && previous !== null ? (
              <Badge good icon="trending-up-outline">
                {'+' + kg(winner.score - previous)}
              </Badge>
            ) : personal ? (
              <Badge icon="trophy-outline">{first ? 'Prvi zapis' : 'Izjednačen rekord'}</Badge>
            ) : record?.score != null ? (
              <Badge>Lični rekord · {kg(record.score)}</Badge>
            ) : null}
          </View>
          <Hint>{volume ? 'Blokovi sa unosom · ' + recorded + ' od ' + selected : subtitle(winner)}</Hint>
          {first && previous !== null ? <Hint>Prethodni rekord · {kg(previous)}</Hint> : null}
        </>
      ) : (
        <Hint>
          {records && reps
            ? 'U izabranim blokovima nema upisane serije za ' + repLabel(reps) + '.'
            : mode === 'max'
              ? 'Nema upisanih serija sa 1–10 ponavljanja u ovom izboru.'
              : 'Za ovaj izbor nema upisane kilaže i broja ponavljanja u delu „Klijent“.'}
        </Hint>
      )}
    </>
  );
}

type SelectBlock = (id: string) => void;

// Keep time flowing left to right, independently of the weight-sorted ranking.
function BlockChart({
  rows,
  filter,
  peak,
  select,
}: {
  rows: BlockResult[];
  filter: AnalysisFilter;
  peak: number;
  select: SelectBlock;
}) {
  const { colors, dark } = useApp();
  const bars = filter.mode === 'volume';
  const wide = rows.length > 4;
  const tonnes = bars && !filter.bySets && filter.exercise === null;
  const unit = bars && filter.bySets ? 'ser.' : 'kg';
  const values = rows.flatMap((r) => (r.score === null ? [] : [r.score]));
  if (!values.length) return null;
  const low = Math.min(...values);
  const gold = dark ? '#FFCF79' : '#925400';
  const x = (i: number) => (100 * (i + 0.5)) / rows.length + '%';
  const heights = rows.map(({ score: n }) =>
    n === null
      ? 52
      : bars
        ? 97 - (n ? Math.max(3, (70 * n) / peak) : 0)
        : peak === low
          ? 50
          : 73 - (42 * (n - low)) / (peak - low),
  );
  const plot = (
    <View
      testID="exercise-timeline"
      style={[styles.row, { height: 130, gap: 0 }, wide && { width: rows.length * 78 }]}
    >
      {!bars ? (
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          <Svg width="100%" height={100}>
            {[28, 53, 78].map((y) => (
              <Line key={y} x1="4%" x2="96%" y1={y} y2={y} stroke={colors.border} strokeDasharray="3 4" />
            ))}
            {rows.map(({ block, score }, i) =>
              i && score !== null && rows[i - 1].score !== null ? (
                <Line
                  key={block.id}
                  x1={x(i - 1)}
                  x2={x(i)}
                  y1={heights[i - 1]}
                  y2={heights[i]}
                  stroke={colors.blue}
                  strokeWidth={2.5}
                  strokeLinecap="round"
                />
              ) : null,
            )}
          </Svg>
        </View>
      ) : null}
      {rows.map(({ block, score }, i) => {
        const top = heights[i];
        const best = score === peak;
        const name = shortBlock(block);
        const value = score === null ? '–' : tonnes ? fmt(score / 1000, 2) : result(score, filter);
        return (
          <Pressable
            key={block.id}
            accessibilityRole="button"
            accessibilityLabel={
              'Grafikon · ' +
              block.source.name +
              ' · ' +
              (score === null ? 'bez rezultata' : result(score, filter) + ' ' + unit)
            }
            onPress={() => select(block.id)}
            style={({ pressed }) => ({
              flex: 1,
              height: 130,
              alignItems: 'center',
              opacity: pressed ? 0.6 : 1,
            })}
          >
            <Label
              numberOfLines={1}
              adjustsFontSizeToFit
              style={[
                s.small,
                {
                  position: 'absolute',
                  top: top - 25,
                  fontWeight: '700',
                  color: best ? gold : colors.text,
                  maxWidth: '100%',
                },
              ]}
            >
              {value}
            </Label>
            {score === null ? null : bars ? (
              <View
                style={{
                  position: 'absolute',
                  top,
                  height: 97 - top,
                  width: '54%',
                  maxWidth: 48,
                  backgroundColor: best ? colors.purple : colors.blue,
                  borderRadius: 7,
                }}
              />
            ) : (
              <View
                style={{
                  position: 'absolute',
                  top: top - 9,
                  width: 18,
                  height: 18,
                  borderRadius: 10,
                  borderWidth: 2,
                  borderColor: best ? gold + '88' : 'transparent',
                  backgroundColor: colors.surface,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <View
                  style={{
                    width: 10,
                    height: 10,
                    borderRadius: 6,
                    backgroundColor: best ? gold : colors.blue,
                  }}
                />
              </View>
            )}
            <Label
              muted
              numberOfLines={1}
              style={[s.small, { position: 'absolute', bottom: 6, maxWidth: '100%' }]}
            >
              {/^\d+$/.test(name) ? 'B' + name : name}
            </Label>
          </Pressable>
        );
      })}
    </View>
  );
  return wide ? (
    <ScrollView horizontal showsHorizontalScrollIndicator>
      {plot}
    </ScrollView>
  ) : (
    plot
  );
}

function Details({ row, filter, close }: { row: BlockResult; filter: AnalysisFilter; close: () => void }) {
  const { colors } = useApp();
  const { mode, exercise } = filter;
  const volume = mode === 'volume';
  const records = mode === 'records';
  const weeks = row.weeks.filter((w) => w.sets);
  return (
    <DiarySheet title={row.block.source.name} close={close}>
      <Label muted>{exercise ?? 'Sve vežbe'}</Label>
      <Card hero style={dense}>
        <Title
          icon={volume ? 'bar-chart-outline' : records ? 'trophy-outline' : 'trending-up-outline'}
          end={<Badge>{volume ? 'Sve serije' : records ? repLabel(filter.reps) : '1–10 pon.'}</Badge>}
        >
          {volume ? 'Volumen' : records ? 'Najteža serija' : 'Procenjeni 1RM'}
        </Title>
        {row.score === null ? (
          <Hint>{row.planned ? 'Nema upisanih rezultata za ovaj izbor.' : 'Vežba nije u ovom planu.'}</Hint>
        ) : (
          <>
            <View style={split}>
              <Metric unit="kg">{result(volume ? row.kg : row.score, filter)}</Metric>
              <Badge>
                {row.best
                  ? source(row.best) + ' · RPE ' + rpe(row.best)
                  : row.sets + ' ser. · ' + row.reps + ' pon.'}
              </Badge>
            </View>
            <Hint>{row.best ? subtitle(row) : 'Serije / plan · ' + count(row)}</Hint>
          </>
        )}
      </Card>
      {row.sets ? (
        <Card style={dense}>
          <Title icon="list-outline">{exercise ? 'Upisane serije' : 'Sve vežbe po nedeljama'}</Title>
          {!exercise ? (
            <View style={styles.row}>
              <Label muted style={[s.small, { flex: 1 }]}>
                Nedelja
              </Label>
              <Hint>Serije / plan</Hint>
              <Label muted style={[s.small, s.right]}>
                kg
              </Label>
            </View>
          ) : null}
          {(exercise ? weeks : row.weeks).map((week, i) => (
            <View
              key={i}
              style={{ borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 10, gap: 6 }}
            >
              <View style={styles.row}>
                <Label style={[s.cell, { flex: 1 }]}>{week.name}</Label>
                {volume ? (
                  <>
                    <Hint>{count(week)}</Hint>
                    <Label style={[s.cell, s.right]}>{week.sets ? fmt(week.kg, 3) : '–'}</Label>
                  </>
                ) : null}
              </View>
              {week.entries.map((entry, j) => (
                <View key={j} style={{ gap: 3 }}>
                  {week.entries[j - 1]?.day !== entry.day ? <Hint>{entry.day}</Hint> : null}
                  <View style={[styles.row, { gap: 4 }]}>
                    <Label
                      style={[
                        s.cell,
                        { flex: 1 },
                        entry === row.best && { color: colors.accent, fontWeight: '700' },
                      ]}
                    >
                      {kg(entry.kg)} × {entry.reps}
                    </Label>
                    <Hint>{entry.count} ser.</Hint>
                    <Label
                      style={[
                        s.small,
                        s.right,
                        entry === row.best && { color: colors.accent, fontWeight: '700' },
                      ]}
                    >
                      {mode === 'max' ? fmt(estimate(entry.kg, entry.reps)) + ' kg' : 'RPE ' + rpe(entry)}
                    </Label>
                  </View>
                </View>
              ))}
            </View>
          ))}
          <Hint>
            Nedelje sa unosom · {weeks.length} od {row.weeks.length}
          </Hint>
        </Card>
      ) : null}
      <Cta title="Nazad na poređenje" onPress={close} />
    </DiarySheet>
  );
}

const size = 4;
export function ExerciseResults({ analysis, filter }: Props) {
  const { colors } = useApp();
  const [selected, select] = useState('');
  const [page, turn] = useState(0);
  const { ranking, winner, timeline } = analysis;
  const last = Math.ceil(ranking.length / size) - 1;
  const offset = Math.min(last, page) * size;
  const rows = ranking.slice(offset, offset + size);
  const detail = timeline.find((r) => r.block.id === selected);
  const volume = filter.mode === 'volume';
  const records = filter.mode === 'records';
  const unit = filter.bySets ? 'ser.' : filter.exercise === null ? 't' : 'kg';
  if (!winner || winner.score === null) return null;
  return (
    <>
      <Card style={[dense, { paddingHorizontal: 15, gap: 6 }]}>
        <Title
          icon={volume ? 'bar-chart-outline' : 'trending-up-outline'}
          end={<Badge>{volume ? unit : records ? filter.reps + ' pon.' : 'kg'}</Badge>}
        >
          {volume
            ? filter.bySets
              ? 'Radne serije'
              : 'Volumen po bloku'
            : records
              ? 'Najteže serije'
              : 'Procene po bloku'}
        </Title>
        <BlockChart
          rows={records ? timeline : rows.map(({ row }) => row)}
          peak={winner.score}
          filter={filter}
          select={select}
        />
        <View style={[styles.row, { gap: 6, paddingVertical: 4 }]}>
          {records ? (
            <Label muted style={[s.small, s.rank]}>
              Rang
            </Label>
          ) : null}
          <Label muted style={[s.small, { flex: 1 }]}>
            Blok
          </Label>
          <Label muted style={[s.small, s.middle]}>
            {volume ? 'Serije / plan' : 'kg × pon.'}
          </Label>
          <Label muted style={[s.small, s.right]}>
            {volume ? 'kg' : records ? 'RPE' : '1RM (kg)'}
          </Label>
          <View style={{ width: 14 }} />
        </View>
        <View testID="exercise-results">
          {rows.map(({ row, place }) => {
            const { block, best, score } = row;
            const lead = score === winner.score;
            const first = volume ? count(row) : best ? source(best) : '–';
            const second =
              score === null ? '–' : volume ? fmt(row.kg, 3) : records && best ? rpe(best) : fmt(score);
            const highlight = lead && { color: colors.accent, fontWeight: '700' as const };
            return (
              <Pressable
                key={block.id}
                accessibilityRole="button"
                accessibilityLabel={[
                  place ? place + '. mesto' : '',
                  block.source.name,
                  first,
                  records ? 'RPE ' + second : second + ' kg',
                ]
                  .filter(Boolean)
                  .join(' · ')}
                onPress={() => select(block.id)}
                style={({ pressed }) => [
                  styles.row,
                  {
                    minHeight: 46,
                    gap: 6,
                    borderTopWidth: 1,
                    borderColor: colors.border,
                    opacity: pressed ? 0.6 : 1,
                  },
                ]}
              >
                {records ? (
                  <View style={[s.rank, { flexDirection: 'row', alignItems: 'center', gap: 2 }]}>
                    <Label style={[s.cell, highlight]}>{place}.</Label>
                    {lead ? <Icon name="trophy-outline" size={14} color={colors.orange} /> : null}
                  </View>
                ) : null}
                <Label style={[s.cell, { flex: 1 }, highlight]}>{shortBlock(block)}</Label>
                <Label style={[s.cell, s.middle, highlight]}>{first}</Label>
                <Label style={[s.cell, s.right, highlight]}>{second}</Label>
                <Icon name="chevron-forward" size={14} />
              </Pressable>
            );
          })}
        </View>
        {last > 0 ? (
          <View style={split}>
            {offset ? (
              <Link label="Prethodni blokovi" icon="chevron-back" onPress={() => turn(offset / size - 1)} />
            ) : (
              <View style={{ width: 44 }} />
            )}
            <Hint>
              {offset + 1}–{offset + rows.length} od {ranking.length}
            </Hint>
            {offset / size < last ? (
              <Link label="Sledeći blokovi" icon="chevron-forward" onPress={() => turn(offset / size + 1)} />
            ) : (
              <View style={{ width: 44 }} />
            )}
          </View>
        ) : null}
        {!records && !rows.some(({ row }) => row === winner) ? (
          <Link icon="locate-outline" onPress={() => turn(Math.floor(timeline.indexOf(winner) / size))}>
            Najviše · {winner.block.source.name}
          </Link>
        ) : null}
      </Card>
      <Hint>
        {records
          ? 'Klijent · po jedna najteža serija iz svakog bloka sa izabranim brojem ponavljanja.'
          : volume
            ? 'Zbir uključuje samo upisane serije. Crtica označava da nema unosa.'
            : 'Eplijeva procena iz 1–10 ponavljanja bez korekcije za RPE. Za jedno ponavljanje prikazujemo upisanu kilažu.'}
      </Hint>
      {detail ? <Details row={detail} filter={filter} close={() => select('')} /> : null}
    </>
  );
}

const s = StyleSheet.create({
  small: { fontSize: 12, lineHeight: 17 },
  cell: { fontSize: 14, lineHeight: 20, fontWeight: '500', fontVariant: ['tabular-nums'] },
  rank: { width: 34 },
  middle: { flex: 1.55, textAlign: 'right' },
  right: { flex: 1.1, textAlign: 'right' },
});
