import { PlanLink } from './PlanSheet';
import React, { useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { randomUUID } from 'expo-crypto';
import { catalogDraft } from '../../catalog/foods';
import { draftFor } from '../../domain/journal';
import { cookPortion, positiveAmount } from '../../domain/cooking';
import { mealEntries, mealTotals, type Ingredient } from '../../domain/meals';
import { useFoodCatalog } from '../../state/FoodCatalog';
import { useTraining } from '../../training/TrainingProvider';
import { useApp } from '../../state/AppProvider';
import { Card, Notice } from '../../components/ui';
import { DayPicker, Field, ModeNotice } from '../../components/JournalControls';
import {
  Page,
  Segments,
  Title,
  Hint,
  Metric,
  Row,
  Badge,
  Cta,
  fmt,
  dayOrToday,
  dense,
} from '../../components/JournalUI';
import { MacroLine } from './Meals';

function Weight({ label, value, change }: { label: string; value: string; change: (v: string) => void }) {
  return (
    <View style={{ flex: 1 }}>
      <Field
        label={label}
        suffix="g"
        keyboardType="decimal-pad"
        decimalPoint
        value={value}
        onChangeText={change}
      />
    </View>
  );
}
export default function Cooking() {
  const { recipe, food, qty, date, meal } = useLocalSearchParams<{
    recipe?: string;
    food?: string;
    qty?: string;
    date?: string;
    meal?: string;
  }>();
  const current = useTraining().data.recipes?.find((r) => r.id === recipe);
  const catalog = useFoodCatalog();
  const [selectedId, pick] = useState(food);
  const selected = catalog.resolve(selectedId);
  const quick = ['Beli pirinač (pre kuvanja)', 'Pileće belo meso bez kože'].map(
    (name) => catalog.ids[catalog.indexOf(name)],
  );
  const which = selectedId ? quick.indexOf(selectedId) : -1;
  const { mode, busy, saveEntries, colors } = useApp();
  const [raw, setRaw] = useState(qty ?? '');
  const [yieldText, setYield] = useState(current?.cookedGrams?.toString() ?? '');
  const [plate, setPlate] = useState('');
  const [day, select] = useState(dayOrToday(date));
  const [label, name] = useState(meal ?? '');
  const [error, fail] = useState('');
  const cooked = positiveAmount(yieldText),
    portion = positiveAmount(plate),
    before = positiveAmount(raw);
  const batch: Ingredient[] =
    current?.ingredients ?? (selected && before ? [catalogDraft(selected, draftFor(), String(before))] : []);
  const title = current?.name ?? selected?.[0] ?? '';
  let result;
  let warning = '';
  if (batch.length && cooked && portion) {
    try {
      result = cookPortion(batch, cooked, portion);
    } catch {
      warning =
        portion > cooked ? 'Porcija je veća od ukupne spremljene težine.' : 'Proveri težine i sastojke.';
    }
  }
  const items = result?.items ?? [];
  const totals = mealTotals(items);
  async function commit() {
    try {
      await saveEntries(mealEntries(items, day, label.trim(), randomUUID));
      router.dismissTo({ pathname: '/nutrition', params: { date: day } });
    } catch (e) {
      fail(e instanceof Error ? e.message : 'Porcija nije sačuvana.');
    }
  }
  return (
    <Page
      tag={current ? 'Moji recepti' : 'Namirnice'}
      title="Pre i posle kuvanja"
      sub={title}
      keyboard
      fallback="/nutrition"
      footer={
        <View style={{ gap: 5 }}>
          {error ? <Notice>{error}</Notice> : null}
          <Cta
            title="Dodaj u dnevnik"
            icon="add"
            disabled={busy || !result || mode !== 'personal'}
            onPress={() => void commit()}
          />
        </View>
      }
    >
      {mode === 'demo' ? <ModeNotice /> : null}
      {!current && which >= 0 && quick.every(Boolean) ? (
        <Segments
          options={['Beli pirinač', 'Pileće belo meso']}
          index={which}
          choose={(i) => {
            if (i !== which) {
              pick(quick[i]);
              setRaw('');
              setYield('');
              setPlate('');
              fail('');
            }
          }}
        />
      ) : null}
      <Card hero style={dense}>
        <Title icon="scale-outline">Cela količina</Title>
        {current ? (
          <Hint>
            {batch
              .map((i) => i.title + ' · ' + i.quantity + ' ' + (i.unit === 'portion' ? 'porc.' : i.unit))
              .join('\n')}
          </Hint>
        ) : null}
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {!current ? <Weight label="Pre kuvanja" value={raw} change={setRaw} /> : null}
          <Weight label="Posle kuvanja" value={yieldText} change={setYield} />
        </View>
        {before && cooked && !current ? (
          <Hint>100 g pre kuvanja → {fmt((cooked / before) * 100)} g posle kuvanja</Hint>
        ) : (
          <Hint>
            {current
              ? 'Izmeri celo gotovo jelo bez posude. Svi sastojci se dele prema težini porcije.'
              : 'Izaberi namirnicu sa vrednostima pre kuvanja. Za jelo sa uljem koristi recept i dodaj ulje kao sastojak.'}
          </Hint>
        )}
      </Card>
      <Card style={dense}>
        <Title icon="restaurant-outline" end={<Badge>Posle kuvanja</Badge>}>
          Moja porcija
        </Title>
        <Weight label="Težina na tanjiru" value={plate} change={setPlate} />
        {warning ? <Notice>{warning}</Notice> : null}
        {result ? (
          <>
            {result.equivalent !== null ? (
              <View>
                <Hint>Odgovara količini pre kuvanja</Hint>
                <Metric unit="g">{fmt(result.equivalent, 2)}</Metric>
              </View>
            ) : null}
            <Row
              name={fmt(result.share * 100) + '% pripremljene hrane'}
              value={totals.energy === null ? '–' : fmt(totals.energy, 0) + ' kcal'}
            />
            <View style={{ backgroundColor: colors.track, height: 7, borderRadius: 6 }}>
              <View
                style={{
                  backgroundColor: colors.blue,
                  height: 7,
                  borderRadius: 6,
                  width: (result.share * 100 + '%') as `${number}%`,
                }}
              />
            </View>
            <MacroLine totals={totals} />
            {current
              ? items.map((i, index) => (
                  <Row
                    key={index}
                    name={i.title}
                    value={fmt(Number(i.quantity), 3) + ' ' + (i.unit === 'portion' ? 'porc.' : i.unit)}
                  />
                ))
              : null}
          </>
        ) : null}
      </Card>
      <Card style={dense}>
        <DayPicker day={day} onChange={select} />
        <Field label="Obrok" placeholder="Npr. Ručak" maxLength={60} value={label} onChangeText={name} />
        {result ? (
          <PlanLink
            date={day}
            meal={label}
            template={{ items: batch, basis: cooked, quantity: portion, name: title, unit: 'cooked' }}
          />
        ) : null}
      </Card>
    </Page>
  );
}
