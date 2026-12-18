import { useGoalPlan } from '../../state/useGoalPlan';
import type { Goals } from '../../domain/journal';
import { useTraining } from '../../training/TrainingProvider';
import React, { useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useApp } from '../../state/AppProvider';
import { dailySummary, localDate, shiftDay } from '../../domain/summary';
import { Card, Button, Label, styles } from '../../components/ui';
import {
  Title,
  Page,
  Link,
  Hint,
  Badge,
  Cta,
  Segments,
  dayOrToday,
  dateText,
  open,
  split,
  dense,
  fmt,
  Metric,
} from '../../components/JournalUI';
import { Trend, Meter } from '../../components/Charts';

export function Macros({ day, preview }: { day: string; preview?: Goals }) {
  const { data, colors } = useApp();
  const target = useGoalPlan()(day);
  const goals = preview ?? target.goals;
  const { data: local } = useTraining();
  const sum = dailySummary(data.consumption, day, local.doses);
  return (
    <View style={{ flexDirection: 'row', gap: 11 }}>
      {(['protein', 'carbs', 'fat'] as const).map((key, i) => {
        const val = sum[key];
        const goal = goals[key];
        return (
          <View key={key} style={{ flex: 1, gap: 5 }}>
            <Hint>{['Proteini', 'Uglj. hidrati', 'Masti'][i]}</Hint>
            <Label style={styles.title} adjustsFontSizeToFit minimumFontScale={0.72} numberOfLines={1}>
              {val.missing === sum.count && sum.count ? '?' : fmt(val.known)}{' '}
              <Label muted style={{ fontSize: 12 }}>
                {goal ? '/ ' + fmt(goal) + ' ' : ''}g
              </Label>
            </Label>
            {goal && !val.missing ? (
              <Meter amount={val.known} goal={goal} tint={[colors.blue, colors.purple, colors.orange][i]} />
            ) : null}
          </View>
        );
      })}
    </View>
  );
}
export function Stats({ macros = false }: { macros?: boolean }) {
  const { data, colors, mode } = useApp();
  const resolve = useGoalPlan();
  const { data: local } = useTraining();
  const { date, metric, origin } = useLocalSearchParams<{
    date?: string;
    metric?: string;
    origin?: string;
  }>();
  const day = dayOrToday(date);
  const [type, choose] = useState(metric === '4' ? 4 : macros ? 1 : 0);
  const [period, range] = useState(0);
  const [selected, select] = useState<string>();
  const days = period ? 30 : 7;
  const key = (['energy', 'protein', 'carbs', 'fat', 'fluids'] as const)[type];
  const name = ['Kalorije', 'Proteini', 'Ugljeni hidrati', 'Masti', 'Tečnosti'][type];
  const unit = type === 0 ? 'kcal' : type === 4 ? 'ml' : 'g';
  const series = Array.from({ length: days }, (_, i) => shiftDay(day, i + 1 - days)).flatMap((day) => {
    const sum = dailySummary(data.consumption, day, local.doses);
    if (key === 'fluids') return sum.fluidMl ? [{ day, value: sum.fluidMl }] : [];
    return sum.count && !sum[key].missing ? [{ day, value: sum[key].known }] : [];
  });
  const selectedDay = series.find((v) => v.day === selected)?.day ?? series.at(-1)?.day ?? day;
  const avg = series.length ? series.reduce((total, item) => total + item.value, 0) / series.length : null;
  const selectedGoals = resolve(selectedDay).goals;
  const targets = series.map(({ day }) => resolve(day).goals[key]);
  const goal = targets.length
    ? targets.every((v) => v !== null)
      ? targets.reduce<number>((total, n) => total + (n ?? 0), 0) / targets.length
      : null
    : selectedGoals[key];
  return (
    <Page
      tag="Dnevni proseci"
      title={macros ? 'Makronutrijenti' : 'Statistika'}
      sub={'Do ' + dateText(day).toLowerCase()}
      fallback="/nutrition"
      footer={
        <Cta
          title={type === 4 ? 'Otvori hidrataciju' : 'Otvori dnevnik'}
          icon="book-outline"
          onPress={() =>
            router.dismissTo({
              pathname: type === 4 ? '/hydration' : '/nutrition',
              params:
                type === 4 ? { date: selectedDay, origin: origin ?? 'nutrition' } : { date: selectedDay },
            })
          }
        />
      }
    >
      {mode === 'personal' ? (
        <Link icon="bar-chart-outline" onPress={() => open('/weekly', { date: day })}>
          Nedeljni pregled
        </Link>
      ) : null}
      <Segments
        options={['7 dana', '30 dana']}
        index={period}
        choose={(i) => {
          range(i);
          select(undefined);
        }}
      />
      <Segments
        options={['kcal', 'P', 'UH', 'M', 'ml']}
        index={type}
        choose={(i) => {
          choose(i);
          select(undefined);
        }}
      />
      <Card hero>
        <Title icon="analytics-outline" end={<Badge>Prosek</Badge>}>
          {name}
        </Title>
        <Metric unit={unit}>{avg === null ? '–' : fmt(avg)}</Metric>
        <Trend key={key + period + day} onPoint={select} title={name} unit={unit} samples={series} />
        <Hint>
          Potpuni dani · {series.length}/{days}.{' '}
          {series.length > 1
            ? 'Dodirni grafikon za dnevnu vrednost.'
            : 'Dani bez podataka nisu uključeni u prosek.'}
        </Hint>
        {goal ? (
          <>
            <View style={split}>
              <Label>{targets.length > 1 ? 'Prosek ciljeva' : 'Dnevni cilj'}</Label>
              <Hint>
                {fmt(goal)} {unit}
              </Hint>
            </View>
            {avg !== null ? <Meter amount={avg} goal={goal} tint={colors.purple} /> : null}
          </>
        ) : targets.length && selectedGoals[key] ? (
          <Hint>Za deo prikazanih dana nema cilja.</Hint>
        ) : (
          <Link to="/goals">Podesi dnevni cilj</Link>
        )}
      </Card>
      <Card style={dense}>
        <Title icon="calendar-outline" end={<Link to="/goals">Ciljevi</Link>}>
          {selectedDay === localDate() ? 'Danas' : dateText(selectedDay)}
        </Title>
        {selectedGoals.energy ? <Hint>Cilj za dan · {fmt(selectedGoals.energy)} kcal</Hint> : null}
        <Macros day={selectedDay} />
        {mode === 'personal' ? (
          <Link icon="calculator-outline" to="/calorie-calculator">
            Kalkulator kalorija
          </Link>
        ) : null}
      </Card>
      <Button
        title="Vitamini i minerali"
        icon="leaf-outline"
        secondary
        onPress={() => open('/micros', { date: selectedDay })}
      />
    </Page>
  );
}
export function MacroStats() {
  return <Stats macros />;
}

export { Micros, Nutrient } from './Micros';
