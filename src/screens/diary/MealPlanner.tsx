import React, { useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { randomUUID } from 'expo-crypto';
import { mealGroups, ingredientFrom, mealTotals } from '../../domain/meals';
import {
  type MealPlan,
  type MealTemplate,
  planItems,
  confirmPlan,
  unchangedMeal,
  undoPlan,
} from '../../domain/mealPlan';
import { dailySummary, localDate } from '../../domain/summary';
import { planDate } from '../../training/model';
import { useGoalPlan } from '../../state/useGoalPlan';
import { useTraining } from '../../training/TrainingProvider';
import { useApp } from '../../state/AppProvider';
import { DiarySheet } from '../../components/DiarySheet';
import { ModeNotice } from '../../components/JournalControls';
import { Card, Label, Notice } from '../../components/ui';
import {
  Page,
  Title,
  Row,
  Badge,
  Cta,
  Link,
  Hint,
  Segments,
  fmt,
  Metric,
  dense,
  split,
  dateText,
} from '../../components/JournalUI';
import { IngredientSheet, SourceSheet, MacroLine } from './Meals';
import { foodTemplate, PlanDate, PlanSheet, planUnit } from './PlanSheet';

function Forecast({ day, plans }: { day: string; plans: MealPlan[] }) {
  const { data, colors } = useApp();
  const { goals, type } = useGoalPlan()(day);
  const actual = dailySummary(data.consumption, day, useTraining().data.doses);
  const pending = plans.filter((p) => !p.logged);
  const planned = pending.length
    ? mealTotals(pending.flatMap(planItems))
    : { energy: 0, protein: 0, carbs: 0, fat: 0 };
  function left(key: keyof typeof planned) {
    const target = goals[key],
      future = planned[key];
    return target === null || future === null || actual[key].missing
      ? null
      : target - actual[key].known - future;
  }
  const goal = goals.energy;
  const a = goal ? Math.min(100, (actual.energy.known / goal) * 100) : 0;
  const b = goal ? Math.min(100 - a, ((planned.energy ?? 0) / goal) * 100) : 0;
  const remaining = left('energy');
  return (
    <Card hero style={dense}>
      <Title
        icon="flag-outline"
        end={type ? <Badge good={type === 'rest'}>{type === 'rest' ? 'Odmor' : 'Trening'}</Badge> : null}
      >
        Dnevni cilj
      </Title>
      <Metric unit={goal ? '/ ' + fmt(goal) + ' kcal' : 'kcal'}>
        {fmt(actual.energy.known) + (actual.energy.missing ? '*' : '')}
      </Metric>
      {goal ? (
        <View
          style={{
            height: 8,
            overflow: 'hidden',
            borderRadius: 8,
            backgroundColor: colors.track,
            flexDirection: 'row',
          }}
        >
          <View style={{ width: `${a}%`, backgroundColor: colors.blue }} />
          <View style={{ width: `${b}%`, backgroundColor: colors.purple }} />
        </View>
      ) : null}
      <View style={split}>
        <Label style={{ color: colors.blue }}>● Uneto {fmt(actual.energy.known)}</Label>
        <Label style={{ color: colors.purple }}>
          ● Planirano {planned.energy === null ? '–' : fmt(planned.energy)}
        </Label>
      </View>
      <Row
        name={remaining !== null && remaining < 0 ? 'Preko cilja posle plana' : 'Preostaje posle plana'}
        value={remaining === null ? '–' : fmt(Math.abs(remaining)) + ' kcal'}
      />
      <MacroLine totals={{ protein: left('protein'), carbs: left('carbs'), fat: left('fat') }} />
      <Hint>
        Minus označava višak. Crtica znači da nedostaje cilj ili deo podataka.
        {actual.energy.missing ? ' * Zbir je nepotpun.' : ''}
      </Hint>
    </Card>
  );
}
type Picker = 'choose' | 'food' | 'recipe' | 'copy';
export default function MealPlanner() {
  const params = useLocalSearchParams<{ date?: string }>();
  const { entries, personal, mode, saveEntries, busy } = useApp();
  const recipes = useTraining().data.recipes ?? [];
  const day = planDate(params.date);
  const select = (date: string) => router.setParams({ date });
  const [picker, show] = useState<Picker>();
  const [before, replace] = useState<MealPlan>();
  const [draft, edit] = useState<MealTemplate>();
  const [error, fail] = useState('');
  const today = localDate();
  const plans = (personal.plans ?? []).filter((p) => p.day === day);
  function close() {
    show(undefined);
    replace(undefined);
    edit(undefined);
  }
  function start(p?: MealPlan) {
    replace(p);
    show('choose');
  }
  function choose(t: MealTemplate) {
    show(undefined);
    edit(t);
  }
  async function persist(p: MealPlan, action: 'remove' | 'undo' | 'confirm' | number) {
    if (busy) return;
    fail('');
    try {
      if (action === 'confirm' || action === 'undo') {
        const { changes, plan } =
          action === 'confirm' ? confirmPlan(p, randomUUID) : undoPlan(p, entries, randomUUID);
        await saveEntries(changes, plan);
      } else
        await saveEntries([], {
          before: p,
          after: action === 'remove' ? undefined : { ...p, quantity: action },
        });
    } catch (e) {
      fail(e instanceof Error ? e.message : 'Izmena nije sačuvana.');
    }
  }
  const backToDiary = () =>
    router.dismissTo({ pathname: '/nutrition', params: { date: day > today ? today : day } });
  if (mode !== 'personal')
    return (
      <Page title="Plan obroka" tag="Ishrana" fallback="/nutrition">
        <ModeNotice />
      </Page>
    );
  return (
    <Page
      tag="Ishrana"
      title="Plan obroka"
      fallback="/nutrition"
      right={<Link onPress={backToDiary}>Dnevnik</Link>}
      footer={
        <View style={{ gap: 5 }}>
          {error ? <Notice>{error}</Notice> : null}
          <Cta icon="add" title="Planiraj obrok" disabled={busy} onPress={() => start()} />
        </View>
      }
    >
      <PlanDate
        day={day}
        select={(d) => {
          fail('');
          select(d);
        }}
      />
      <Forecast day={day} plans={plans} />
      {!plans.length ? (
        <Card style={dense}>
          <Title icon="calendar-outline">{dateText(day, true)}</Title>
          <Hint>
            Još nema plana. Izaberi namirnicu, recept ili obrok iz dnevnika. Plan se čuva na ovom uređaju.
          </Hint>
        </Card>
      ) : null}
      {plans.map((p) => {
        const items = planItems(p),
          totals = mealTotals(items);
        const same = unchangedMeal(p, entries);
        return (
          <Card key={p.id} style={dense}>
            <Title
              icon="restaurant-outline"
              end={
                <Badge good={!!p.logged}>{p.logged ? (same ? 'Pojedeno' : 'Izmenjeno') : 'Planirano'}</Badge>
              }
            >
              {p.label || 'Obrok'}
            </Title>
            <Row
              name={p.name}
              value={totals.energy === null ? '–' : fmt(totals.energy) + ' kcal'}
              detail={
                fmt(p.quantity, 3) +
                ' ' +
                planUnit(p.unit) +
                (items.length > 1 ? ' · ' + items.map((i) => i.title).join(', ') : '')
              }
            />
            {!p.logged && p.unit === 'portion' ? (
              <Segments
                options={['½', '1', '1½', '2']}
                index={[0.5, 1, 1.5, 2].indexOf(p.quantity)}
                choose={(i) => void persist(p, (i + 1) / 2)}
              />
            ) : null}
            <MacroLine totals={totals} />
            {p.logged ? (
              same ? (
                <Link icon="arrow-undo-outline" onPress={() => void persist(p, 'undo')}>
                  Vrati u plan
                </Link>
              ) : (
                <>
                  <Hint>
                    Unos je promenjen ili obrisan u dnevniku. Prikazan je prvobitni plan. Uklanjanje ove
                    kartice čuva izmene u dnevniku.
                  </Hint>
                  <Link onPress={() => void persist(p, 'remove')}>Ukloni iz plana</Link>
                </>
              )
            ) : (
              <>
                <View style={split}>
                  <Link
                    icon="create-outline"
                    onPress={() => {
                      replace(p);
                      choose(p);
                    }}
                  >
                    Izmeni količinu
                  </Link>
                  <Link onPress={() => start(p)}>Zameni obrok</Link>
                  <Link icon="close" onPress={() => void persist(p, 'remove')}>
                    Ukloni
                  </Link>
                </View>
                {day > today ? (
                  <Hint>Datum potvrde · {dateText(day)}</Hint>
                ) : (
                  <Cta
                    icon="checkmark"
                    title="Potvrdi kao pojedeno"
                    disabled={busy}
                    onPress={() => void persist(p, 'confirm')}
                  />
                )}
              </>
            )}
          </Card>
        );
      })}
      {picker || draft ? (
        <DiarySheet
          title={
            draft
              ? before
                ? 'Izmeni plan'
                : 'Planiraj obrok'
              : picker === 'recipe'
                ? 'Moji recepti'
                : picker === 'copy'
                  ? 'Izaberi obrok'
                  : picker === 'food'
                    ? 'Namirnica ili napitak'
                    : before
                      ? 'Zameni obrok'
                      : 'Planiraj obrok'
          }
          close={close}
        >
          {picker === 'choose' ? (
            <>
              <Row first icon="nutrition-outline" name="Namirnica ili napitak" onPress={() => show('food')} />
              <Row icon="bookmark-outline" name="Moji recepti" onPress={() => show('recipe')} />
              <Row icon="copy-outline" name="Iz dnevnika" onPress={() => show('copy')} />
            </>
          ) : null}
          {picker === 'food' ? (
            <IngredientSheet
              embedded
              action="Nastavi"
              close={close}
              submit={(item) => choose(foodTemplate(item))}
            />
          ) : null}
          {picker === 'recipe' ? (
            <>
              {!recipes.length ? <Hint>Prvo sačuvaj recept u dnevniku.</Hint> : null}
              {recipes.map((r) => (
                <View key={r.id}>
                  <Row
                    name={r.name}
                    detail={r.ingredients.map((i) => i.title).join(', ')}
                    onPress={() =>
                      choose({
                        name: r.name,
                        items: r.ingredients,
                        unit: 'portion',
                        basis: r.portions,
                        quantity: 1,
                      })
                    }
                  />
                  {r.cookedGrams ? (
                    <Link
                      icon="scale-outline"
                      onPress={() =>
                        choose({
                          name: r.name,
                          items: r.ingredients,
                          unit: 'cooked',
                          basis: r.cookedGrams!,
                          quantity: Math.round((r.cookedGrams! / r.portions) * 100) / 100,
                        })
                      }
                    >
                      Po težini · {fmt(r.cookedGrams)} g posle kuvanja
                    </Link>
                  ) : null}
                </View>
              ))}
            </>
          ) : null}
          {picker === 'copy' ? (
            <SourceSheet
              embedded
              initial={day > today ? today : day}
              close={close}
              pick={(date, meal) =>
                choose({
                  name: meal || 'Iz dnevnika',
                  items: (mealGroups(entries, date).get(meal) ?? []).map(ingredientFrom),
                  basis: 1,
                  quantity: 1,
                  unit: 'portion',
                })
              }
            />
          ) : null}
          {draft ? (
            <PlanSheet
              embedded
              before={before}
              template={draft}
              date={day}
              meal={before?.label ?? ''}
              close={close}
              saved={(d) => {
                close();
                select(d);
              }}
            />
          ) : null}
        </DiarySheet>
      ) : null}
    </Page>
  );
}
