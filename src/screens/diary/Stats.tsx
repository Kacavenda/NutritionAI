import React, { useState } from 'react';
import { Linking, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useApp } from '../../state/AppProvider';
import { useTraining } from '../../training/TrainingProvider';
import { fold } from '../../catalog/foods';
import { dailySummary, localDate, shiftDay } from '../../domain/summary';
import { microDiary } from '../../domain/micronutrients';
import {
  nutrientList,
  microText,
  microNumber,
  forms,
  unitFor,
  favoritesFor,
  asNutrient,
  type NutrientName,
} from '../../domain/nutrientNames';
import { Card, Button, Label, Notice, Icon, IconButton, styles } from '../../components/ui';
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

export function Micros() {
  const { entries, mode } = useApp();
  const { data, save } = useTraining();
  const day = dayOrToday(useLocalSearchParams<{ date?: string }>().date);
  const [names, set] = useState(() => favoritesFor(data.favorites));
  const totals = React.useMemo(
    () => microDiary(mode === 'personal' ? entries : [], day),
    [mode, entries, day],
  );
  const [query, search] = useState('');
  const [error, fail] = useState('');
  const toggle = (name: NutrientName) => {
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
      sub={dateText(day) + ' · Hrana i napici'}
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
        {names.length ? (
          <View>
            {names.map((name, i) => {
              const v = totals(name);
              return (
                <Row
                  first={!i}
                  key={name}
                  name={name}
                  value={microText(name, v.amount)}
                  detail={
                    v.available && v.available < v.count
                      ? 'Delimično · ' + v.available + ' od ' + v.count
                      : undefined
                  }
                  onPress={() => open('/nutrient', { name, date: day })}
                />
              );
            })}
          </View>
        ) : (
          <Hint>Izaberi do tri nutrijenta za dnevni pregled.</Hint>
        )}
        <Field label="Pretraga" placeholder="Vitamin ili mineral" value={query} onChangeText={search} />
      </Card>
      <Hint>
        Dodirni naziv za izvore ili ikonu za izbor. Zbir uključuje poznate vrednosti i procene. Nepoznato ne
        znači nula.
      </Hint>
      {list.length ? (
        <Panel>
          {list.map((n, i) => {
            const v = totals(n);
            return (
              <View key={n} style={styles.row}>
                <View style={{ flex: 1 }}>
                  <Row
                    first={!i}
                    name={n}
                    detail={
                      microText(n, v.amount) +
                      (v.available && v.available < v.count
                        ? ' · ' + v.available + '/' + v.count + ' unosa'
                        : '')
                    }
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
    name = asNutrient(params.name) ?? 'Magnezijum';
  const totals = React.useMemo(
    () => microDiary(mode === 'personal' ? entries : [], shiftDay(day, -6), day),
    [entries, day, mode],
  );
  const [error, fail] = useState('');
  const [selectedDay, select] = useState(day);
  const val = totals(name, selectedDay);
  const series = Array.from({ length: 7 }, (_, i) => shiftDay(day, i - 6)).flatMap((day) => {
    const v = totals(name, day);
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
        <Metric unit={val.amount === null ? '' : unitFor(name)}>
          {val.amount === null ? '–' : microNumber(val.amount)}
        </Metric>
        <Hint>
          {val.amount === null
            ? 'Nema upisanih vrednosti za izabrani dan.'
            : 'Poznato za ' +
              val.available +
              ' od ' +
              val.count +
              ' unosa.' +
              (val.estimated ? ' Zbir uključuje procene.' : '')}
        </Hint>
        {series.length >= 2 ? (
          <Trend onPoint={select} samples={series} title={name} unit={unitFor(name)} />
        ) : null}
      </Card>
      {val.count ? (
        <Card style={dense}>
          <Title icon="restaurant-outline">Hrana i napici</Title>
          <View>
            {val.items.map(({ entry, fact }, i) => {
              const amount = fmt(entry.quantity, 3) + ' ' + (entry.unit === 'portion' ? 'kom.' : entry.unit);
              const detail = [amount, fact?.estimated ? 'Procena' : undefined, fact?.source]
                .filter(Boolean)
                .join(' · ');
              const url = fact?.url;
              return (
                <Row
                  key={entry.id}
                  first={i === 0}
                  name={entry.title}
                  detail={detail}
                  value={microText(name, fact?.amount ?? null)}
                  onPress={
                    url
                      ? () => void Linking.openURL(url).catch(() => fail('Izvor trenutno nije dostupan.'))
                      : undefined
                  }
                  tail={url ? <Icon name="open-outline" size={16} /> : null}
                />
              );
            })}
          </View>
          {error ? <Notice>{error}</Notice> : null}
        </Card>
      ) : null}
      <Card>
        <Title icon="information-circle-outline">Potpunost podataka</Title>
        {forms[name] ? <Hint>{forms[name]}</Hint> : null}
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
