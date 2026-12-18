import { FinishDay } from './diary/Weekly';
import { useGoalPlan } from '../state/useGoalPlan';
import { DaySwitch } from './DaySwitch';
import { useFoodCatalog } from '../state/FoodCatalog';
import React, { useEffect, useState } from 'react';
import { Platform, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { randomUUID } from 'expo-crypto';
import { BackLink, Button, Card, IconButton, Label, Screen, Notice } from '../components/ui';
import { DayPicker, ModeNotice } from '../components/JournalControls';
import {
  Title,
  Head,
  Panel,
  Row,
  Link,
  Hint,
  Badge,
  Cta,
  Segments,
  open,
  back,
  split,
  dense,
  fmt,
  Metric,
  dayOrToday,
  dateText,
} from '../components/JournalUI';
import { Meter } from '../components/Charts';
import { useApp } from '../state/AppProvider';
import { dailySummary, localDate, number } from '../domain/summary';
import { buildEntry, draftFor, type JournalEntry } from '../domain/journal';
import { useTraining } from '../training/TrainingProvider';
import { Macros } from './diary/Stats';
import { dailyProgress } from '../domain/microGoals';
import { useMicroGoals } from '../state/useMicroGoals';
import { reminderDetail } from '../domain/supplements';
import { microDiary } from '../domain/micronutrients';
import { favoriteGroups, microText } from '../domain/nutrientNames';

export default function JournalScreen({ hydration = false }: { hydration?: boolean }) {
  const { date, origin } = useLocalSearchParams<{ date?: string; origin?: string }>();
  // The web export splits routes into chunks. Make the editor available before losing connectivity.
  useEffect(() => {
    if (Platform.OS === 'web') void import('../../app/entry').catch(() => {});
  }, []);
  const day = dayOrToday(date);
  const setDay = (value: string) => router.setParams({ date: value });
  const { data, personal, entries, mode, colors, saveEntry, busy } = useApp();
  const { data: local } = useTraining();
  const { products } = useFoodCatalog();
  const goalFor = useMicroGoals(day);
  const highlights = React.useMemo(() => {
    const totals = microDiary(mode === 'personal' ? entries : [], day, day, local.doses, products);
    return favoriteGroups({ favorites: local.favorites, extraFavorites: local.extraFavorites })
      .filter((group) => group.length)
      .map((group) =>
        group
          .map((name) => {
            const { amount, available, count } = totals(name);
            const progress = dailyProgress(amount, goalFor(name).value, count);
            return (
              name +
              (amount !== null ? ' ' + microText(name, amount) + (available < count ? '*' : '') : '') +
              (progress ? ' (' + progress.text + ')' : '')
            );
          })
          .join(' · '),
      )
      .join('\n');
  }, [entries, mode, day, local.favorites, local.extraFavorites, local.doses, goalFor, products]);
  const { goals, type } = useGoalPlan()(day);
  const [quantity, pick] = useState(0);
  const [notice, notify] = useState('');
  const [error, fail] = useState('');
  const volume = [250, 500, 750][quantity];
  const addWater = async () => {
    if (mode !== 'personal' || busy) return;
    try {
      const drink = buildEntry(
        { ...draftFor(undefined, day, 'beverage'), source: 'water', title: 'Voda', quantity: String(volume) },
        randomUUID(),
      );
      await saveEntry(drink, randomUUID(), 0);
      notify('Dodato ' + volume + ' ml vode.');
      fail('');
    } catch (e) {
      notify('');
      fail(e instanceof Error ? e.message : 'Voda nije sačuvana. Proveri dnevnik i pokušaj ponovo.');
    }
  };
  const stats = () =>
    open('/stats', {
      date: day,
      metric: hydration ? '4' : '0',
      origin: hydration ? (origin ?? '') : 'nutrition',
    });
  const summary = dailySummary(data.consumption, day, local.doses);
  const rows = data.consumption
    .filter(
      (r) =>
        r.confirmed_intake === 1 &&
        !r.deleted_at &&
        r.local_date === day &&
        (!hydration || r.item_kind === 'beverage'),
    )
    .sort((a, b) => b.occurred_at.localeCompare(a.occurred_at));
  const groups = [...new Set(rows.map((r) => (r as JournalEntry).meal_label || ''))].sort(
    (a, b) => Number(!a) - Number(!b),
  );
  const add = () =>
    open(
      '/search',
      hydration
        ? { date: day, kind: 'beverage', origin: 'hydration', returnTo: origin ?? '' }
        : { date: day },
    );
  const goal = hydration ? goals.fluids : goals.energy;
  const amount = hydration ? summary.fluidMl : summary.energy.known;
  return (
    <Screen
      standalone={hydration}
      keyboard
      footer={<Cta title={hydration ? 'Dodaj napitak' : 'Dodaj hranu'} icon="add" onPress={add} />}
    >
      {hydration ? (
        <BackLink
          title={
            origin === 'nutrition' ? 'Nazad na ishranu' : origin === 'home' ? 'Nazad na početnu' : 'Nazad'
          }
          onPress={() => back(origin === 'nutrition' ? '/nutrition' : '/')}
        />
      ) : null}
      <Head
        tag={hydration ? 'Hidratacija' : 'Dnevni pregled'}
        title={hydration ? 'Tečnosti' : 'Ishrana'}
        sub={hydration ? 'Svaka čaša se računa.' : dateText(day, true)}
        right={<IconButton icon="stats-chart-outline" label="Istorija unosa" onPress={stats} />}
      />
      <DayPicker
        day={day}
        onChange={(v) => {
          notify('');
          fail('');
          setDay(v);
        }}
      />
      <Card hero style={dense}>
        <Title
          icon={hydration ? 'water-outline' : 'flame-outline'}
          end={
            hydration ? (
              goal ? (
                <Badge>{fmt((amount / goal) * 100, 0)}% cilja</Badge>
              ) : null
            ) : (
              <Link onPress={() => open('/macros', { date: day })}>Detalji</Link>
            )
          }
        >
          {hydration ? 'Ukupno tečnosti' : 'Dnevni zbir'}
        </Title>
        <Metric testID="journal-total" unit={goal ? '/ ' + fmt(goal) + (hydration ? ' ml' : ' kcal') : ''}>
          {hydration
            ? fmt(amount, 2) + (goal ? '' : ' ml')
            : summary.count && summary.energy.missing === summary.count
              ? goal
                ? '?'
                : '? kcal'
              : goal
                ? fmt(amount)
                : number(amount, 1) + ' kcal'}
        </Metric>
        {goal && (hydration || !summary.energy.missing) ? (
          <Meter amount={amount} goal={goal} tint={colors.blue} />
        ) : null}
        {hydration ? (
          <>
            <View style={split}>
              <Label>Obična voda: {fmt(summary.waterMl, 2)} ml</Label>
              <Hint>Ostali napici · {fmt(amount - summary.waterMl, 2)} ml</Hint>
            </View>
          </>
        ) : (
          <>
            <Macros day={day} />
            {type ? (
              <View style={split}>
                <Hint>Tip dana</Hint>
                <DaySwitch key={day} day={day} />
              </View>
            ) : null}
            {[summary.energy, summary.protein, summary.carbs, summary.fat].some((x) => x.missing > 0) ? (
              <Hint>Nepotpuni podaci — prikazan je samo poznati zbir. „?“ označava nepoznatu vrednost.</Hint>
            ) : null}
          </>
        )}
      </Card>
      {mode === 'demo' ? <ModeNotice /> : null}
      {!hydration && mode === 'personal' ? (
        <Panel>
          <Row
            first
            name="Plan obroka"
            icon="calendar-outline"
            detail={
              personal.plans?.some((p) => p.day === day && !p.logged)
                ? 'Za potvrdu · ' + personal.plans.filter((p) => p.day === day && !p.logged).length
                : 'Danas, sutra ili drugi datum'
            }
            onPress={() => open('/meal-plan', { date: day })}
          />
        </Panel>
      ) : null}
      {hydration ? (
        <Card style={dense}>
          <Title icon="add-circle-outline">Dodaj vodu</Title>
          <Segments
            index={quantity}
            choose={(i) => {
              pick(i);
              notify('');
            }}
            options={['250 ml', '500 ml', '750 ml']}
          />
          <Button
            compact
            secondary
            disabled={busy || mode === 'demo'}
            icon="water-outline"
            title={'Dodaj ' + volume + ' ml'}
            onPress={() => void addWater()}
          />
          {error ? <Notice>{error}</Notice> : notice ? <Hint>{notice}</Hint> : null}
        </Card>
      ) : null}
      {rows.length ? (
        <Card style={dense}>
          <Title
            icon={hydration ? 'cafe-outline' : 'restaurant-outline'}
            end={
              <Link icon="add" onPress={add}>
                Novi unos
              </Link>
            }
          >
            {hydration ? 'Dnevnik napitaka' : 'Obroci'}
          </Title>
          <View>
            {groups.map((group) => {
              const items = rows.filter((r) => ((r as JournalEntry).meal_label || '') === group);
              const total = dailySummary(items, day);
              return (
                <View key={group}>
                  {!hydration && group ? (
                    <Row
                      name={group}
                      icon={group.toLowerCase().includes('doru') ? 'sunny-outline' : 'basket-outline'}
                      detail={items.length + ' ' + (items.length === 1 ? 'unos' : 'unosa')}
                      value={total.energy.missing ? 'Nepotpun zbir' : fmt(total.energy.known) + ' kcal'}
                      onPress={() => open('/meal', { meal: group, date: day })}
                    />
                  ) : null}
                  {!hydration && !group && mode === 'personal' ? (
                    <Link icon="restaurant-outline" onPress={() => open('/meal', { meal: '', date: day })}>
                      Pojedinačni unosi
                    </Link>
                  ) : null}
                  {!group || hydration
                    ? items.map((row) => {
                        const entry = row as JournalEntry;
                        const edit = mode === 'personal' ? () => open('/entry', { id: row.id }) : undefined;
                        const kcal = row.energy_kcal === null ? '? kcal' : fmt(row.energy_kcal) + ' kcal';
                        return (
                          <View key={row.id} testID={'entry-' + row.id}>
                            <Row
                              name={row.title}
                              label={'Izmeni ' + row.title}
                              onPress={edit}
                              icon={row.item_kind === 'beverage' ? 'water-outline' : 'nutrition-outline'}
                              value={hydration ? fmt(row.fluid_ml) + ' ml' : kcal}
                              detail={
                                hydration
                                  ? kcal + ' · već u dnevniku'
                                  : entry.quantity
                                    ? fmt(entry.quantity) +
                                      ' ' +
                                      (entry.unit === 'portion' ? 'porcija' : entry.unit) +
                                      ' · ' +
                                      (entry.source === 'label'
                                        ? 'Deklaracija'
                                        : entry.source === 'water'
                                          ? 'Voda'
                                          : 'Procena')
                                    : 'Primer iz dnevnika'
                              }
                            />
                          </View>
                        );
                      })
                    : null}
                </View>
              );
            })}
          </View>
        </Card>
      ) : (
        <Card style={{ alignItems: 'center', gap: 12, paddingVertical: 24 }} testID="empty-journal">
          <Title icon={hydration ? 'water-outline' : 'restaurant-outline'}>
            {hydration
              ? 'Još nema napitaka za ovaj dan.'
              : summary.count
                ? 'U zbir su uključene potvrđene doze. Još nema obroka.'
                : 'Još nema unosa za ovaj dan.'}
          </Title>
          <Hint>Dan bez unosa se ne prikazuje kao nula na grafikonu.</Hint>
          {!hydration ? (
            <View style={split}>
              <Link icon="search" onPress={add}>
                Pronađi namirnicu
              </Link>
              <Link icon="book-outline" onPress={() => open('/empty', { date: day })}>
                Otvori dan
              </Link>
            </View>
          ) : null}
          {day !== localDate() ? (
            <Link onPress={() => setDay(localDate())} icon="calendar-outline">
              Vrati se na danas
            </Link>
          ) : null}
        </Card>
      )}
      {!hydration ? (
        <Panel>
          <Row
            first
            icon="water-outline"
            name="Tečnosti"
            label="Otvori tečnosti"
            detail={
              fmt(summary.fluidMl / 1000, 2) +
              ' l' +
              (goals.fluids ? ' od ' + fmt(goals.fluids / 1000, 2) + ' l' : '')
            }
            onPress={() => open('/hydration', { date: day, origin: 'nutrition' })}
          />
          <Row
            icon="leaf-outline"
            name="Vitamini i minerali"
            detail={
              highlights
                ? highlights + (highlights.includes('*') ? '\n* Delimičan zbir' : '')
                : 'Izaberi nutrijente za praćenje'
            }
            onPress={() => open('/micros', { date: day })}
          />
          <Row
            icon="medkit-outline"
            name="Suplementi"
            detail={reminderDetail(local.supplements ?? [], localDate())}
            to="/supplements"
          />
          <Row icon="analytics-outline" name="Statistika" detail="7 i 30 dana" onPress={stats} />
          {mode === 'personal' ? (
            <Row
              name="Nedeljni pregled"
              icon="bar-chart-outline"
              detail="Odstupanje od cilja"
              onPress={() => open('/weekly', { date: day })}
            />
          ) : null}
        </Panel>
      ) : null}
      {!hydration && mode === 'personal' ? <FinishDay key={day} day={day} summary={summary} /> : null}
      <View style={split}>
        <Link
          icon="create-outline"
          onPress={() =>
            open(hydration ? '/beverage' : '/manual', {
              date: day,
              origin: hydration ? 'hydration' : 'nutrition',
              returnTo: origin ?? '',
            })
          }
        >
          Ručni unos
        </Link>
        <Link icon="flag-outline" to="/goals">
          Ciljevi
        </Link>
      </View>
    </Screen>
  );
}
