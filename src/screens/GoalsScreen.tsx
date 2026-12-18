import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useApp } from '../state/AppProvider';
import { BackLink, Button, Card, Icon, Label, Notice, Screen, styles } from '../components/ui';
import { Field, goBack, ModeNotice } from '../components/JournalControls';
import { PointInput } from '../components/PointInput';
import { Badge, Cta, Head, Hint, Link, Segments, Title, dense, fmt, split } from '../components/JournalUI';
import {
  draft,
  editDraft,
  labels,
  modifyDraft,
  readDraft,
  suggest,
  type Draft,
  type Fields,
} from '../domain/goalDraft';
import { localDate, morningSummary } from '../domain/summary';
import { average, goalRevision, planAt } from '../domain/goalPlan';
import { type Measures, type Ratios, type Suggestion } from '../domain/calorieCalculator';
import { CalorieCalculator } from './CalorieCalculator';

const keys = ['energy', 'protein', 'carbs', 'fat'] as const;
const days = ['Pon', 'Uto', 'Sre', 'Čet', 'Pet', 'Sub', 'Ned'];
const types = ['train', 'rest'] as const;
const names = { train: 'Trening', rest: 'Odmor' };
export default function GoalsScreen() {
  return <PlanEditor />;
}
export function CalculatorScreen() {
  return <PlanEditor startCalculator />;
}
function PlanEditor({ startCalculator = false }: { startCalculator?: boolean }) {
  const { personal, mode, busy, colors, saveGoals } = useApp();
  const [expected] = useState(() => goalRevision(personal));
  const [morningKg] = useState(() => morningSummary(personal.weights, localDate()).latest?.weight_kg);
  const [d, set] = useState(() => draft(planAt(personal, localDate()), morningKg));
  const [error, fail] = useState('');
  const [calculator, show] = useState(startCalculator);
  const [measures, update] = useState<Measures>(() => ({
    cm: String(personal.ai.profile.height_cm ?? ''),
    age: String(personal.ai.profile.age ?? ''),
    kg: String(morningKg ?? ''),
    sex: '',
    activity: null,
    aim: 'maintain',
  }));
  const [custom, change] = useState<Ratios>();
  function transfer(s: Suggestion) {
    set((current) => suggest(current, s));
    fail('');
    show(false);
  }
  function modify(v: Partial<Pick<Draft, 'split' | 'days' | 'fluids'>>) {
    fail('');
    set((current) => modifyDraft(current, v));
  }
  function edit(column: 'base' | 'train' | 'rest', key: keyof Fields, text: string) {
    fail('');
    set((current) => editDraft(current, column, key, text));
  }
  async function save() {
    try {
      await saveGoals({ expected, plan: readDraft(d) });
      goBack();
    } catch (e) {
      fail(e instanceof Error ? e.message : 'Ciljevi nisu sačuvani.');
    }
  }
  if (mode === 'demo')
    return (
      <Screen standalone>
        <ModeNotice />
        <Button title="Nazad" onPress={goBack} />
      </Screen>
    );
  if (calculator)
    return (
      <CalorieCalculator
        measures={measures}
        update={update}
        custom={custom}
        change={change}
        close={() => show(false)}
        transfer={transfer}
        count={d.split ? d.days.length : null}
      />
    );
  const kcal = average(
    Number(d.train.energy.replace(',', '.')) || null,
    Number(d.rest.energy.replace(',', '.')) || null,
    d.days.length,
  );
  const box = { flex: 1, minWidth: 0 };
  const cell = {
    ...box,
    backgroundColor: colors.subtle,
    borderRadius: 14,
    minHeight: 45,
    paddingHorizontal: 4,
    color: colors.text,
    textAlign: 'center',
    fontSize: 17,
    fontWeight: '600',
  } as const;
  const unit = (k: keyof Fields) => (k === 'energy' ? 'kcal' : 'g');
  return (
    <Screen
      standalone
      keyboard
      contentStyle={{ gap: 12 }}
      footer={
        <View style={{ gap: 6 }}>
          {error || (d.split && d.problem) ? <Notice>{error || d.problem}</Notice> : null}
          <Cta
            title="Sačuvaj ciljeve"
            icon="checkmark"
            disabled={busy || (d.split && !!d.problem)}
            onPress={() => void save()}
          />
        </View>
      }
    >
      <View style={split}>
        <BackLink title="Odustani" disabled={busy} onPress={goBack} />
        <Link icon="calculator-outline" onPress={() => show(true)}>
          Kalkulator
        </Link>
      </View>
      <Head tag="Tvoj plan" title="Dnevni ciljevi" />
      <Segments
        options={['Svaki dan isto', 'Trening i odmor']}
        index={Number(d.split)}
        choose={(i) => modify({ split: !!i })}
      />
      {d.split ? (
        <>
          <Card hero style={[dense, { gap: 7, paddingHorizontal: 13 }]}>
            <View style={[styles.row, { gap: 6 }]}>
              <View style={{ flex: 1.18 }}>
                <Hint>Cilj</Hint>
              </View>
              {types.map((t, i) => (
                <View key={t} style={[styles.row, box, { justifyContent: 'center', gap: 4 }]}>
                  <Icon
                    name={i ? 'moon-outline' : 'barbell-outline'}
                    color={i ? colors.positive : colors.accent}
                    size={16}
                  />
                  <Label
                    style={{ fontSize: 13, fontWeight: '600', color: i ? colors.positive : colors.accent }}
                  >
                    {names[t]}
                  </Label>
                </View>
              ))}
            </View>
            {keys.map((k) => (
              <View key={k} style={[styles.row, { gap: 6 }]}>
                <Label style={{ flex: 1.18, fontSize: 14, fontWeight: '600' }}>
                  {k === 'carbs' ? 'Uglj. hidrati' : labels[k]}{' '}
                  <Label muted style={{ fontSize: 11 }}>
                    {unit(k)}
                  </Label>
                </Label>
                {types.map((t) => (
                  <PointInput
                    key={t}
                    accessibilityLabel={labels[k] + ' · ' + names[t]}
                    selectTextOnFocus
                    style={[
                      cell,
                      k === 'energy' && { color: t === 'train' ? colors.accent : colors.positive },
                    ]}
                    decimalPoint
                    keyboardType="decimal-pad"
                    maxLength={12}
                    value={d[t][k]}
                    placeholder="–"
                    placeholderTextColor={colors.muted}
                    onChangeText={(text) => edit(t, k, text)}
                    editable={!busy}
                  />
                ))}
              </View>
            ))}
            <View
              style={[
                styles.row,
                { borderTopWidth: 1, borderTopColor: colors.border, marginTop: 5, paddingTop: 8, gap: 6 },
              ]}
            >
              <Icon name="water-outline" size={18} />
              <View style={{ flex: 1.7 }}>
                <Label style={{ fontSize: 14, fontWeight: '600' }}>Sve tečnosti</Label>
                <Hint>Isti cilj svakog dana</Hint>
              </View>
              <PointInput
                style={cell}
                decimalPoint
                keyboardType="decimal-pad"
                accessibilityLabel="Sve tečnosti (ml)"
                value={d.fluids}
                selectTextOnFocus
                maxLength={12}
                editable={!busy}
                onChangeText={(fluids) => modify({ fluids })}
                placeholder="–"
                placeholderTextColor={colors.muted}
              />
              <Hint>ml</Hint>
            </View>
          </Card>
          <Card style={[dense, { paddingHorizontal: 13 }]}>
            <Title icon="calendar-outline" end={<Badge>{d.days.length} od 7</Badge>}>
              Dani treninga
            </Title>
            <View style={{ flexDirection: 'row', gap: 4 }}>
              {days.map((name, i) => {
                const on = d.days.includes(i);
                return (
                  <Pressable
                    key={name}
                    accessibilityRole="button"
                    accessibilityLabel={name}
                    accessibilityState={{ selected: on }}
                    onPress={() => modify({ days: on ? d.days.filter((n) => n !== i) : [...d.days, i] })}
                    style={[
                      box,
                      {
                        alignItems: 'center',
                        justifyContent: 'center',
                        minHeight: 57,
                        gap: 3,
                        paddingVertical: 5,
                        borderRadius: 15,
                        backgroundColor: on ? colors.primary[0] : colors.subtle,
                      },
                    ]}
                  >
                    <Label
                      adjustsFontSizeToFit
                      numberOfLines={1}
                      style={{ fontSize: 12, fontWeight: '600', color: on ? colors.white : colors.muted }}
                    >
                      {name}
                    </Label>
                    <Icon
                      name={on ? 'barbell-outline' : 'moon-outline'}
                      size={16}
                      color={on ? colors.white : colors.positive}
                    />
                  </Pressable>
                );
              })}
            </View>
            <Hint>
              Označi dane kada obično treniraš. Započet trening uključuje cilj za trening, osim ako ručno
              odabereš tip dana.
            </Hint>
            <View style={[split, { borderTopWidth: 1, borderColor: colors.border, paddingTop: 9 }]}>
              <Hint>Dnevni prosek plana</Hint>
              <Label style={styles.title}>
                {kcal && kcal > 0 && Number.isFinite(kcal) ? fmt(kcal, 0) + ' kcal' : '–'}
              </Label>
            </View>
          </Card>
        </>
      ) : (
        <>
          {(['Energija', 'Makronutrijenti'] as const).map((title, i) => (
            <Card key={title} hero={!i} style={dense}>
              <Title icon={i ? 'pie-chart-outline' : 'flame-outline'}>{title}</Title>
              {(i ? keys.slice(1) : keys.slice(0, 1)).map((k) => (
                <Field
                  key={k}
                  label={labels[k] + ' (' + unit(k) + ')'}
                  decimalPoint
                  keyboardType="decimal-pad"
                  maxLength={12}
                  value={d.base[k]}
                  placeholder="Bez cilja"
                  onChangeText={(v) => edit('base', k, v)}
                />
              ))}
            </Card>
          ))}
          <Card style={dense}>
            <Title icon="water-outline">Hidratacija</Title>
            <Field
              label="Sve tečnosti (ml)"
              decimalPoint
              keyboardType="decimal-pad"
              maxLength={12}
              value={d.fluids}
              placeholder="Bez cilja"
              onChangeText={(fluids) => modify({ fluids })}
            />
          </Card>
        </>
      )}
      <Hint>Izmene važe od danas. Raniji dani ostaju isti. Ostavi prazno polje za cilj koji ne pratiš.</Hint>
      {d.split ? (
        <Hint>
          Raspored i izmene po datumu ostaju na ovom uređaju. Za sinhronizaciju se koristi prosek plana.
        </Hint>
      ) : null}
    </Screen>
  );
}
