import React, { useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useApp } from '../../state/AppProvider';
import { useTraining } from '../../training/TrainingProvider';
import { fold } from '../../catalog/foods';
import { dailySummary, localDate, shiftDay } from '../../domain/summary';
import type { JournalEntry } from '../../domain/journal';
import { Card, Button, Label, Notice, IconButton, styles } from '../../components/ui';
import { Field } from '../../components/JournalControls';
import {
  Title,
  Page,
  Panel,
  Row,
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
  back,
  fmt,
  Metric,
} from '../../components/JournalUI';
import { Trend, Meter } from '../../components/Charts';

export function Macros({ day }: { day: string }) {
  const { data, goals, colors } = useApp();
  const sum = dailySummary(data.consumption, day);
  return (
    <View style={{ flexDirection: 'row', gap: 11 }}>
      {(['protein', 'carbs', 'fat'] as const).map((key, i) => {
        const val = sum[key];
        const goal = goals[key];
        return (
          <View key={key} style={{ flex: 1, gap: 5 }}>
            <Hint>{['Proteini', 'Uglj. hidrati', 'Masti'][i]}</Hint>
            <Label style={styles.title}>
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
  const { data, goals, colors } = useApp();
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
    const sum = dailySummary(data.consumption, day);
    if (key === 'fluids') return sum.fluidMl ? [{ day, value: sum.fluidMl }] : [];
    return sum.count && !sum[key].missing ? [{ day, value: sum[key].known }] : [];
  });
  const selectedDay = series.find((v) => v.day === selected)?.day ?? series.at(-1)?.day ?? day;
  const avg = series.length ? series.reduce((total, item) => total + item.value, 0) / series.length : null;
  const goal = goals[key];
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
              <Label>Dnevni cilj</Label>
              <Hint>
                {fmt(goal)} {unit}
              </Hint>
            </View>
            {avg !== null ? <Meter amount={avg} goal={goal} tint={colors.purple} /> : null}
          </>
        ) : (
          <Link to="/goals">Podesi dnevni cilj</Link>
        )}
      </Card>
      <Card style={dense}>
        <Title icon="calendar-outline" end={<Link to="/goals">Ciljevi</Link>}>
          {selectedDay === localDate() ? 'Danas' : dateText(selectedDay)}
        </Title>
        <Macros day={selectedDay} />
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

const nutrientList = [
  'Kalijum',
  'Natrijum',
  'Magnezijum',
  'Kalcijum',
  'Gvožđe',
  'Cink',
  'Fosfor',
  'Selen',
  'Bakar',
  'Mangan',
  'Jod',
  'Hrom',
  'Molibden',
  'Hlorid',
  'Fluorid',
  'Vitamin A',
  'Vitamin B1',
  'Vitamin B2',
  'Vitamin B3',
  'Vitamin B5',
  'Vitamin B6',
  'Vitamin B7',
  'Vitamin B9',
  'Vitamin B12',
  'Vitamin C',
  'Vitamin D',
  'Vitamin E',
  'Vitamin K',
];
const keys: Record<string, 'potassium_mg' | 'sodium_mg' | 'magnesium_mg' | undefined> = {
  Kalijum: 'potassium_mg',
  Natrijum: 'sodium_mg',
  Magnezijum: 'magnesium_mg',
};
function known(rows: JournalEntry[], name: string, day: string) {
  const active = rows.filter((r) => r.local_date === day && r.confirmed_intake && !r.deleted_at);
  const key = keys[name];
  const values = active.flatMap((r) => (key && r.ai_metadata?.[key] != null ? [r.ai_metadata[key]] : []));
  return {
    count: active.length,
    available: values.length,
    amount: values.length ? values.reduce((a, b) => a + b, 0) : null,
  };
}
export function Micros() {
  const { entries, mode } = useApp();
  const { data, save } = useTraining();
  const day = dayOrToday(useLocalSearchParams<{ date?: string }>().date);
  const [names, set] = useState(data.favorites);
  const [query, search] = useState('');
  const [error, fail] = useState('');
  const toggle = (name: string) => {
    if (names.includes(name)) set(names.filter((n) => n !== name));
    else if (names.length < 3) set([...names, name]);
    else return fail('Već imaš tri izbora. Ukloni jedan da dodaš drugi.');
    fail('');
  };
  const list = nutrientList.filter((n) => fold(n).includes(fold(query)));
  return (
    <Page
      title="Vitamini i minerali"
      tag="Mikronutrijenti"
      sub="Odaberi do tri za dnevni pregled."
      fallback="/nutrition"
      keyboard
      footer={
        <View style={{ gap: 6 }}>
          {error ? <Notice>{error}</Notice> : null}
          <Cta
            icon="checkmark"
            title="Sačuvaj izbor"
            onPress={() => {
              if (save({ favorites: names })) back('/nutrition');
            }}
          />
        </View>
      }
    >
      <Card hero>
        <Title icon="bookmarks-outline" end={<Badge>{names.length} od 3</Badge>}>
          Izdvojeno
        </Title>
        <Hint>{names.join(' · ') || 'Nema izdvojenih nutrijenata.'}</Hint>
        <Field label="Pretraga" placeholder="Vitamin ili mineral" value={query} onChangeText={search} />
      </Card>
      <Hint>Dodirni naziv za detalje ili ikonu za izbor. Nepoznate vrednosti se ne računaju kao nula.</Hint>
      {list.length ? (
        <Panel>
          {list.map((n, i) => {
            const v = known(mode === 'personal' ? entries : [], n, day);
            return (
              <View key={n} style={styles.row}>
                <View style={{ flex: 1 }}>
                  <Row
                    first={!i}
                    name={n}
                    detail={v.amount == null ? 'Nepoznato' : fmt(v.amount) + ' mg'}
                    onPress={() => open('/nutrient', { name: n, date: day })}
                    tail={null}
                  />
                </View>
                <IconButton
                  label={(names.includes(n) ? 'Ukloni ' : 'Izdvoji ') + n}
                  icon={names.includes(n) ? 'checkmark-circle' : 'add-circle-outline'}
                  onPress={() => toggle(n)}
                />
              </View>
            );
          })}
        </Panel>
      ) : (
        <Hint>Nema rezultata za tu pretragu.</Hint>
      )}
    </Page>
  );
}
export function Nutrient() {
  const { entries, mode } = useApp();
  const params = useLocalSearchParams<{ name?: string; date?: string }>();
  const day = dayOrToday(params.date),
    name = nutrientList.includes(params.name ?? '') ? params.name! : 'Magnezijum';
  const rows = mode === 'personal' ? entries : [];
  const [selectedDay, select] = useState(day);
  const val = known(rows, name, selectedDay);
  const series = Array.from({ length: 7 }, (_, i) => shiftDay(day, i - 6)).flatMap((day) => {
    const v = known(rows, name, day);
    return v.amount === null ? [] : [{ day, value: v.amount }];
  });
  return (
    <Page
      tag="Mikronutrijenti"
      title={name}
      sub={dateText(selectedDay) + ' · Dnevni unos'}
      fallback="/micros"
      footer={
        <Cta
          title="Nazad na dnevnik"
          icon="book-outline"
          onPress={() => router.dismissTo({ pathname: '/nutrition', params: { date: selectedDay } })}
        />
      }
    >
      <Card hero>
        <Title icon="leaf-outline">Poznati zbir</Title>
        <Metric unit={val.amount === null ? '' : 'mg'}>
          {val.amount === null ? '–' : fmt(val.amount, 2)}
        </Metric>
        <Hint>
          {val.amount === null
            ? 'Nema upisanih vrednosti za izabrani dan.'
            : val.available + ' od ' + val.count + ' unosa sadrži ovu vrednost.'}
        </Hint>
        {series.length >= 2 ? <Trend onPoint={select} samples={series} title={name} unit="mg" /> : null}
      </Card>
      <Card>
        <Title icon="information-circle-outline">Potpunost podataka</Title>
        <Hint>
          U zbir ulaze samo zabeležene količine. Nepoznata vrednost ne znači da ovog nutrijenta nema u
          namirnici.
        </Hint>
      </Card>
      <Button
        secondary
        title="Promeni izdvojene nutrijente"
        icon="options-outline"
        onPress={() => back('/micros')}
      />
    </Page>
  );
}
