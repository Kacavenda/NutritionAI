import React, { useState } from 'react';
import { View, Pressable } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Card, Label, IconButton } from '../../components/ui';
import {
  Page,
  Title,
  Hint,
  Metric,
  Link,
  Badge,
  Cta,
  Segments,
  fmt,
  dayOrToday,
  dense,
  dateText,
  split,
} from '../../components/JournalUI';
import { ModeNotice } from '../../components/JournalControls';
import { DiarySheet } from '../../components/DiarySheet';
import { useApp } from '../../state/AppProvider';
import { useTraining } from '../../training/TrainingProvider';
import { useGoalPlan } from '../../state/useGoalPlan';
import { localDate, shiftDay, dailySummary } from '../../domain/summary';
import { weeklyReport, trackedMacros } from '../../domain/weekly';

export function FinishDay({ day, summary }: { day: string; summary: ReturnType<typeof dailySummary> }) {
  const { save, data } = useTraining();
  const { personal, busy } = useApp();
  const [asking, ask] = useState(false);
  const closed = data.finishedDays?.includes(day);
  const pending = personal.plans?.filter((p) => p.day === day && !p.logged).length ?? 0;
  const toggle = () => {
    if (
      save((current) => {
        const days = (current.finishedDays ?? []).filter((d) => d !== day);
        return { finishedDays: closed ? days : [...days, day] };
      })
    )
      ask(false);
  };
  return (
    <>
      {closed ? (
        <View style={split}>
          <Badge good icon="checkmark">
            Dan završen
          </Badge>
          <Link onPress={toggle}>Ponovo otvori dan</Link>
        </View>
      ) : (
        <Cta
          title="Završi dan"
          icon="checkmark-circle-outline"
          disabled={busy || !summary.count}
          onPress={() => ask(true)}
        />
      )}
      {asking ? (
        <DiarySheet title={'Završi dan · ' + dateText(day)} close={() => ask(false)}>
          <Metric unit="kcal">
            {fmt(summary.energy.known)}
            {summary.energy.missing ? '*' : ''}
          </Metric>
          <Hint>
            U nedeljni prosek ulaze samo završeni dani sa ciljem i potpunim podacima za izabranu vrednost.
            Kasnije možeš da izmeniš unos ili ponovo otvoriš dan.
          </Hint>
          {trackedMacros.some((k) => summary[k].missing) ? (
            <Hint>* Nedostaju podaci za deo unosa. Nepotpune vrednosti se izostavljaju.</Hint>
          ) : null}
          {pending > 0 ? <Hint>Nepotvrđeni obroci ostaju u planu ({pending}) i ne ulaze u zbir.</Hint> : null}
          <Cta title="Potvrdi završetak" onPress={toggle} disabled={busy} />
        </DiarySheet>
      ) : null}
    </>
  );
}
const signed = (n: number | null, digits = 1) =>
  n === null
    ? '–'
    : (n >= 0.5 * 10 ** -digits ? '+' : '') + fmt(Math.abs(n) < 0.5 * 10 ** -digits ? 0 : n, digits);
export default function Weekly() {
  const { date } = useLocalSearchParams<{ date?: string }>();
  const { data, colors, mode } = useApp();
  const { data: local } = useTraining();
  const resolve = useGoalPlan();
  const [day, choose] = useState(dayOrToday(date));
  const [index, set] = useState(0);
  const today = localDate(),
    unit = index ? 'g' : 'kcal';
  const report = weeklyReport(
    data.consumption,
    local.doses,
    local.finishedDays,
    resolve,
    day,
    trackedMacros[index],
    today,
  );
  const { days, count, average, total } = report;
  const max = Math.max(1, ...days.map((d) => Math.abs(d.delta ?? 0)));
  const current = days.find((d) => d.day === day)!;
  const preview = average === null && current.delta !== null;
  const name = ['Kalorije', 'Proteini', 'Ugljeni hidrati', 'Masti'][index];
  if (mode !== 'personal')
    return (
      <Page tag="Statistika" title="Nedeljni pregled">
        <ModeNotice />
      </Page>
    );
  return (
    <Page
      tag="Statistika"
      title="Nedeljni pregled"
      fallback="/nutrition"
      right={<Badge>{count} od 7 dana</Badge>}
      footer={
        day <= today && current.summary.count > 0 ? (
          <FinishDay key={day} day={day} summary={current.summary} />
        ) : null
      }
    >
      <View style={split}>
        <IconButton
          icon="chevron-back"
          label="Prethodna nedelja"
          onPress={() => {
            if (days[0].day > '1900-01-01') choose(shiftDay(day, -7));
          }}
        />
        <Label style={{ flex: 1, textAlign: 'center' }}>
          {dateText(days[0].day)} – {dateText(days[6].day)} {days[6].day.slice(0, 4)}.
        </Label>
        <IconButton
          icon="chevron-forward"
          label="Sledeća nedelja"
          onPress={() => {
            if (days[6].day < today) choose(shiftDay(day, 7));
          }}
        />
      </View>
      <Segments options={['kcal', 'Proteini', 'UH', 'Masti']} index={index} choose={set} />
      <Card hero style={dense}>
        <Title icon="analytics-outline">{name} · odstupanje</Title>
        <Metric unit={unit + (preview ? ' · ' + dateText(day) : ' dnevno')}>
          {signed(preview ? current.delta : average, 2)}
        </Metric>
        <Hint>
          {count
            ? 'Ukupno ' + signed(total, 2) + ' ' + unit + ' · u proseku ' + count + ' od 7 dana'
            : preview
              ? 'Razlika za izabrani dan. Završi dan da uđe u nedeljni prosek.'
              : 'Za prosek je potreban završen dan sa unosom i ciljem.'}
        </Hint>
        <View style={{ flexDirection: 'row' }}>
          {days.map(({ day: d, delta, included, reason }, i) => {
            const active = d === day;
            const height = delta === null ? 0 : Math.max(2, (Math.abs(delta) * 58) / max);
            return (
              <Pressable
                key={d}
                accessibilityRole="button"
                accessibilityLabel={[
                  dateText(d, true),
                  delta !== null ? signed(delta, 2) + ' ' + unit : null,
                  reason,
                ]
                  .filter(Boolean)
                  .join(', ')}
                accessibilityState={{ selected: active }}
                onPress={() => choose(d)}
                style={{
                  flex: 1,
                  gap: 6,
                  backgroundColor: active ? colors.elevated : 'transparent',
                  borderRadius: 12,
                  paddingVertical: 8,
                }}
              >
                <Label numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: 11, textAlign: 'center' }}>
                  {signed(delta, 0)}
                </Label>
                <View style={{ height: 126, alignItems: 'center', justifyContent: 'center' }}>
                  <View style={{ height: 1, width: '100%', backgroundColor: colors.muted }} />
                  {delta !== null ? (
                    <View
                      style={{
                        height,
                        width: '52%',
                        borderRadius: 5,
                        position: 'absolute',
                        top: delta >= 0 ? 63 - height : 63,
                        opacity: included ? 1 : 0.62,
                        backgroundColor: delta >= 0 ? colors.blue : colors.purple,
                      }}
                    />
                  ) : null}
                </View>
                <Label style={{ fontSize: 13, textAlign: 'center', fontWeight: active ? '700' : '400' }}>
                  {['Pon', 'Uto', 'Sre', 'Čet', 'Pet', 'Sub', 'Ned'][i]}
                </Label>
              </Pressable>
            );
          })}
        </View>
        <View style={split}>
          <Label style={{ fontSize: 13, color: colors.blue }}>● Iznad cilja</Label>
          <Label style={{ fontSize: 13, color: colors.purple }}>● Ispod cilja</Label>
          <Hint>– Bez podataka</Hint>
        </View>
        {days.some((d) => d.delta !== null && !d.included) && count > 0 ? (
          <Hint>Bledi stubići su otvoreni dani i ne ulaze u prosek.</Hint>
        ) : null}
      </Card>
      <Card style={dense}>
        <Title
          icon="calendar-outline"
          end={
            current.type ? (
              <Badge good={current.type === 'rest'}>{current.type === 'rest' ? 'Odmor' : 'Trening'}</Badge>
            ) : null
          }
        >
          {dateText(day, true)}
        </Title>
        <View style={{ flexDirection: 'row', gap: 5 }}>
          {[current.goal, current.actual, current.delta].map((v, i) => (
            <View key={i} style={{ flex: 1 }}>
              <Hint>{['Cilj', 'Uneto', 'Razlika'][i]}</Hint>
              <Label>{i === 2 ? signed(v, 2) : v === null ? '–' : fmt(v, 2)}</Label>
            </View>
          ))}
        </View>
        <Hint>
          {unit} · {current.reason ?? 'Završen dan · ulazi u prosek'}
        </Hint>
        {day <= today ? (
          <Link
            icon="book-outline"
            onPress={() => router.dismissTo({ pathname: '/nutrition', params: { date: day } })}
          >
            Otvori dnevnik
          </Link>
        ) : null}
      </Card>
    </Page>
  );
}
