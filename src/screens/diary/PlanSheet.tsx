import React, { useState } from 'react';
import { router } from 'expo-router';
import { randomUUID } from 'expo-crypto';
import { localDate, shiftDay } from '../../domain/summary';
import { mealTotals, type Ingredient } from '../../domain/meals';
import { type MealPlan, type MealTemplate, planItems } from '../../domain/mealPlan';
import { positiveAmount } from '../../domain/cooking';
import { useApp } from '../../state/AppProvider';
import { DayPicker, Field } from '../../components/JournalControls';
import { DiarySheet } from '../../components/DiarySheet';
import { Notice } from '../../components/ui';
import { Segments, Link, Cta, Hint, fmt, Amount } from '../../components/JournalUI';

export function foodTemplate(item: Ingredient): MealTemplate {
  const quantity = positiveAmount(item.quantity);
  return { name: item.title, items: [item], basis: quantity, quantity, unit: item.unit };
}
export function PlanDate({ day, select }: { day: string; select: (v: string) => void }) {
  const dates = [localDate(), shiftDay(localDate(), 1)];
  return (
    <>
      <Segments options={['Danas', 'Sutra']} index={dates.indexOf(day)} choose={(i) => select(dates[i])} />
      <DayPicker future day={day} onChange={select} />
    </>
  );
}
export function planUnit(unit: MealTemplate['unit']) {
  return unit === 'portion' ? 'porc.' : unit === 'cooked' ? 'g posle kuvanja' : unit;
}
type Input = { template: MealTemplate; date: string; meal: string };
export function PlanLink(props: Input) {
  const [show, set] = useState(false);
  const { mode } = useApp();
  if (mode !== 'personal') return null;
  return (
    <>
      <Link icon="calendar-outline" onPress={() => set(true)}>
        Dodaj u plan
      </Link>
      {show ? (
        <PlanSheet
          {...props}
          close={() => set(false)}
          saved={(date) => {
            set(false);
            router.dismissTo({ pathname: '/meal-plan', params: { date } });
          }}
        />
      ) : null}
    </>
  );
}
export function PlanSheet({
  template,
  date,
  meal,
  before,
  close,
  saved,
  embedded,
}: Input & { embedded?: boolean; before?: MealPlan; close: () => void; saved: (day: string) => void }) {
  const { busy, saveEntries, personal } = useApp();
  const [day, select] = useState(date);
  const [label, setLabel] = useState(meal);
  const [value, change] = useState(String(template.quantity));
  const [error, fail] = useState('');
  const [target, setTarget] = useState<MealPlan>();
  const candidates = personal.plans?.filter((p) => p.day === day && !p.logged) ?? [];
  const quantity = positiveAmount(value);
  const unit = template.unit;
  let items: Ingredient[] = [];
  try {
    items = planItems({ ...template, quantity });
  } catch {
    /* invalid draft */
  }
  const kcal = mealTotals(items).energy;
  async function submit() {
    try {
      const previous = before ?? target;
      const after = { ...template, id: previous?.id ?? randomUUID(), quantity, day, label: label.trim() };
      await saveEntries([], { before: previous, after });
      saved(day);
    } catch (e) {
      fail(e instanceof Error ? e.message : 'Plan nije sačuvan.');
    }
  }
  return (
    <DiarySheet embedded={embedded} title={before ? 'Izmeni plan' : 'Planiraj obrok'} close={close}>
      <Hint>
        {template.name} · {kcal === null ? 'Nepotpun zbir' : fmt(kcal) + ' kcal'}
      </Hint>
      <PlanDate
        day={day}
        select={(d) => {
          select(d);
          setTarget(undefined);
        }}
      />
      {!before && candidates.length ? (
        <>
          <Hint>Dodaj novi obrok ili zameni postojeći</Hint>
          {candidates.map((p) => (
            <Link
              key={p.id}
              icon={p.id === target?.id ? 'checkmark-circle' : 'ellipse-outline'}
              onPress={() => {
                setTarget(target?.id === p.id ? undefined : p);
                setLabel(target?.id === p.id ? meal : p.label);
              }}
            >
              {(p.label ? p.label + ' · ' : '') + p.name + ' · ' + fmt(p.quantity) + ' ' + planUnit(p.unit)}
            </Link>
          ))}
        </>
      ) : null}
      <Field
        label="Naziv obroka"
        maxLength={60}
        placeholder="Npr. Ručak"
        value={label}
        onChangeText={setLabel}
      />
      <Hint>Količina · {planUnit(unit)}</Hint>
      <Amount
        decimalPoint
        label="Planirana količina"
        value={value}
        change={change}
        step={unit === 'portion' ? 0.5 : 10}
      />
      {!items.length ? (
        <Hint>Proveri količinu{unit === 'cooked' ? ' do ' + fmt(template.basis) + ' g' : ''}.</Hint>
      ) : null}
      <Hint>Plan ostaje na ovom uređaju. U dnevnik ulazi tek kada potvrdiš da si pojeo obrok.</Hint>
      {error ? <Notice>{error}</Notice> : null}
      <Cta
        icon="calendar-outline"
        title={before ? 'Sačuvaj izmene' : target ? 'Zameni obrok u planu' : 'Sačuvaj u plan'}
        disabled={busy || !items.length}
        onPress={() => void submit()}
      />
    </DiarySheet>
  );
}
