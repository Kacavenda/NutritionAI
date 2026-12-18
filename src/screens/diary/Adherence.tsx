import React, { useState, useEffect } from 'react';
import { AppState, Pressable, View } from 'react-native';
import { useApp } from '../../state/AppProvider';
import { useTraining } from '../../training/TrainingProvider';
import { adherence, type DoseRow } from '../../domain/adherence';
import { localDate } from '../../domain/summary';
import { doseText } from '../../domain/supplements';
import { Card, Label } from '../../components/ui';
import { Meter } from '../../components/Charts';
import {
  Page,
  Title,
  Row,
  Badge,
  Hint,
  Segments,
  Metric,
  dateText,
  dense,
  split,
} from '../../components/JournalUI';
import { DoseSheet } from './Supplements';

export default function Adherence() {
  const { data } = useTraining();
  const { colors } = useApp();
  const [period, set] = useState(0);
  const [day, select] = useState<string>();
  const [row, edit] = useState<DoseRow & { date: string }>();
  const [now, tick] = useState(() => new Date());
  useEffect(() => {
    const refresh = () => tick(new Date());
    const timer = setInterval(refresh, 15000);
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => {
      clearInterval(timer);
      listener.remove();
    };
  }, []);
  const today = localDate(now),
    clock = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
  const range = period ? 30 : 7;
  const report = adherence(data, today, clock, range);
  const selected = report.days.find((d) => d.date === day) ?? report.days.at(-1)!;
  return (
    <Page title="Redovnost" tag="Suplementi" fallback="/supplements">
      <Segments
        options={['7 dana', '30 dana']}
        index={period}
        choose={(i) => {
          set(i);
          select(undefined);
        }}
      />
      <Card hero style={dense}>
        <Title
          icon="medkit-outline"
          end={
            <Badge good>
              {report.taken} od {report.due}
            </Badge>
          }
        >
          Potvrđene doze
        </Title>
        <Metric unit={'u poslednjih ' + range + ' dana'}>
          {report.percent === null ? '–' : report.percent + '%'}
        </Metric>
        {report.due ? (
          <Meter amount={report.taken} goal={report.due} tint={colors.blue} />
        ) : (
          <Hint>Još nema doza za obračun.</Hint>
        )}
        <View style={split}>
          <Hint>{report.skipped} preskočeno</Hint>
          <Hint>{report.unconfirmed} bez potvrde</Hint>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {report.days.map((d) => {
            const active = d.date === selected.date;
            return (
              <Pressable
                key={d.date}
                accessibilityRole="button"
                accessibilityLabel={dateText(d.date, true) + ', ' + d.taken + ' od ' + d.due}
                accessibilityState={{ selected: active }}
                onPress={() => select(d.date)}
                style={{
                  width: '14.28%',
                  gap: 4,
                  alignItems: 'center',
                  paddingVertical: 7,
                  borderRadius: 14,
                  backgroundColor: active ? colors.elevated : 'transparent',
                }}
              >
                <Label style={{ fontSize: 11, fontWeight: active ? '700' : '400' }}>
                  {period
                    ? Number(d.date.slice(-2)) + '.'
                    : ['Ned', 'Pon', 'Uto', 'Sre', 'Čet', 'Pet', 'Sub'][
                        new Date(d.date + 'T12:00:00Z').getUTCDay()
                      ]}
                </Label>
                <View
                  style={{
                    borderWidth: 2,
                    borderColor:
                      d.percent === 100
                        ? colors.positive
                        : d.skipped
                          ? colors.warning
                          : d.due
                            ? colors.blue
                            : colors.track,
                    borderRadius: 22,
                    width: '94%',
                    maxWidth: 35,
                    aspectRatio: 1,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Label numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: 11, fontWeight: '600' }}>
                    {d.percent === 100 ? '✓' : d.due ? d.taken + '/' + d.due : '–'}
                  </Label>
                </View>
              </Pressable>
            );
          })}
        </View>
      </Card>
      <Card style={dense}>
        <Title
          icon="calendar-outline"
          end={
            <Badge>
              {selected.taken} od {selected.due}
            </Badge>
          }
        >
          {dateText(selected.date, true)}
        </Title>
        {selected.rows.map((r, i) => (
          <Row
            first={!i}
            key={r.item.id}
            icon="medkit-outline"
            name={r.item.name}
            label={r.item.name + ' · ' + r.status + ' · ' + r.item.time}
            detail={r.item.time + ' · ' + doseText(r.item) + (r.scheduled ? '' : ' · van rasporeda')}
            value={r.status}
            onPress={() => edit({ ...r, date: selected.date })}
          />
        ))}
        {!selected.rows.length ? (
          <Hint>Nema zabeleženih doza za ovaj dan.</Hint>
        ) : (
          <Hint>Dodirni dozu za ispravku. Kasniji termini bez odluke još ne utiču na procenat.</Hint>
        )}
      </Card>
      <Card style={dense}>
        <Title icon="stats-chart-outline">Po suplementu</Title>
        {report.products.map((r, i) => (
          <Row
            key={r.key}
            first={!i}
            name={r.name}
            detail={
              r.taken + ' od ' + r.due + ' · ' + r.skipped + ' preskočeno · ' + r.unconfirmed + ' bez potvrde'
            }
            value={r.percent === null ? '–' : r.percent + '%'}
          />
        ))}
        <Hint>
          {report.start
            ? 'Raspored se prati od ' +
              dateText(report.start) +
              '. Raniji unosi bez rasporeda ne utiču na procenat.'
            : 'Dodaj suplement u raspored za praćenje redovnosti.'}
        </Hint>
      </Card>
      {row ? (
        <DoseSheet
          historical
          scheduled={row.scheduled}
          item={row.item}
          today={row.date}
          close={() => edit(undefined)}
        />
      ) : null}
    </Page>
  );
}
