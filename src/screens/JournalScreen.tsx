import type { ConsumptionEntry } from '../domain/models';
import { Meter, Trend, WaterDrop } from '../components/Charts';
import React, { useState, useMemo } from 'react';
import { Pressable, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { BackLink, Button, Card, Icon, Label, PageHeading, Screen, styles } from '../components/ui';
import { Choice, DayPicker, ModeNotice } from '../components/JournalControls';
import { useApp } from '../state/AppProvider';
import { dailySummary, localDate, number, shiftDay } from '../domain/summary';
import { validDay, type JournalEntry } from '../domain/journal';

export default function JournalScreen({ hydration = false }: { hydration?: boolean }) {
  const { date } = useLocalSearchParams<{ date?: string }>();
  const [day, setDay] = useState(date && validDay(date) ? date : localDate());
  const { data, mode, goals, colors } = useApp();
  const summary = dailySummary(data.consumption, day);
  const [history, showHistory] = useState(false);
  const rows = data.consumption
    .filter(
      (row) =>
        !row.deleted_at &&
        row.confirmed_intake === 1 &&
        row.local_date === day &&
        (!hydration || row.item_kind === 'beverage'),
    )
    .sort((a, b) => b.occurred_at.localeCompare(a.occurred_at));
  const add = (kind: 'food' | 'beverage', water?: string) =>
    router.push({ pathname: '/entry', params: { kind, date: day, ...(water ? { water } : {}) } });
  const groups = [...new Set(rows.map((row) => (row as JournalEntry).meal_label || 'Pojedinačni unosi'))];
  return (
    <Screen
      standalone={hydration}
      keyboard
      footer={
        mode === 'personal' ? (
          <Button
            compact
            title={hydration ? 'Dodaj napitak' : 'Dodaj hranu'}
            icon="add"
            onPress={() => add(hydration ? 'beverage' : 'food')}
          />
        ) : undefined
      }
    >
      {hydration ? <BackLink title="Nazad na početnu" onPress={() => router.replace('/')} /> : null}
      <PageHeading
        eyebrow={hydration ? 'HIDRATACIJA' : 'DNEVNIK ISHRANE'}
        title={hydration ? 'Tečnosti' : 'Ishrana'}
        subtitle={hydration ? 'Svaka čaša se računa.' : 'Svaki obrok na svom mestu.'}
      />
      {mode === 'personal' ? <ModeNotice /> : null}
      <DayPicker day={day} onChange={setDay} />
      <Card hero style={{ gap: 12 }}>
        <View style={styles.row}>
          <Icon name={hydration ? 'water-outline' : 'flame-outline'} />
          <Label style={[styles.title, { flex: 1 }]}>{hydration ? 'Sve tečnosti' : 'Poznati dnevni zbir'}</Label>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Istorija unosa"
            accessibilityState={{ expanded: history }}
            onPress={() => showHistory(!history)}
            style={[styles.row, { minHeight: 44, gap: 5 }]}
          >
            <Label style={{ fontSize: 13, color: colors.accent, fontWeight: '500' }}>Trend</Label>
            <Icon name={history ? 'chevron-up' : 'stats-chart-outline'} size={18} />
          </Pressable>
        </View>
        <View style={styles.row}>
          <Label
            testID="journal-total"
            numberOfLines={1}
            adjustsFontSizeToFit
            style={[styles.metric, { flex: 1 }]}
          >
            {hydration ? `${number(summary.fluidMl)} ml` : `${number(summary.energy.known, 1)} kcal`}
          </Label>
          {hydration && <WaterDrop />}
        </View>
        {(hydration ? goals.fluids : goals.energy && !summary.energy.missing) ? (
          <Meter
            amount={hydration ? summary.fluidMl : summary.energy.known}
            goal={hydration ? goals.fluids : goals.energy}
            tint={hydration ? undefined : colors.purple}
          />
        ) : null}
        {hydration ? (
          <>
            <Label muted>Obična voda: {number(summary.waterMl)} ml</Label>
            <Label muted>
              {goals.fluids === null ? 'Cilj još nije postavljen.' : `Dnevni cilj: ${number(goals.fluids)} ml`}
            </Label>
            <Label muted style={{ fontSize: 12 }}>
              Kalorije iz napitaka već su uključene u Ishranu.
            </Label>
          </>
        ) : (
          <>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              {(
                [
                  ['protein', 'Proteini', colors.blue],
                  ['carbs', 'Hidrati', colors.purple],
                  ['fat', 'Masti', colors.orange],
                ] as const
              ).map(([key, label, tint]) => (
                <View key={key} style={{ flex: 1, gap: 4 }}>
                  <Label muted style={{ fontSize: 12 }}>
                    {label}
                  </Label>
                  <Label style={styles.title}>
                    {summary[key].missing === summary.count && summary.count > 0
                      ? '?'
                      : number(summary[key].known, 1)}{' '}
                    g
                  </Label>
                  {goals[key] && !summary[key].missing ? (
                    <Meter amount={summary[key].known} goal={goals[key]} tint={tint} />
                  ) : null}
                </View>
              ))}
            </View>
            {[summary.energy, summary.protein, summary.carbs, summary.fat].some((value) => value.missing > 0) ? (
              <Label muted style={{ fontSize: 13 }}>
                Nepotpuni podaci — prikazan je samo poznati zbir. „?“ označava nepoznatu vrednost.
              </Label>
            ) : null}
          </>
        )}
        {history ? <History day={day} hydration={hydration} /> : null}
      </Card>
      {mode === 'demo' ? <ModeNotice /> : null}
      {mode === 'personal' ? (
        hydration ? (
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Button compact secondary title="Voda 250 ml" onPress={() => add('beverage', '250')} />
            </View>
            <View style={{ flex: 1 }}>
              <Button compact secondary title="Voda 500 ml" onPress={() => add('beverage', '500')} />
            </View>
          </View>
        ) : (
          <Button
            secondary
            compact
            title="Otvori tečnosti"
            icon="water-outline"
            onPress={() => router.push({ pathname: '/hydration', params: { date: day } })}
          />
        )
      ) : null}
      {rows.length === 0 ? (
        <Card style={{ alignItems: 'center', paddingVertical: 26, gap: 10 }}>
          <Icon name={hydration ? 'water-outline' : 'restaurant-outline'} size={30} />
          <Label style={styles.title}>
            {hydration ? 'Još nema napitaka za ovaj dan.' : 'Još nema unosa za ovaj dan.'}
          </Label>
          <Label muted>Dodaj ono što si uneo. Nepoznate nutritivne vrednosti možeš ostaviti prazne.</Label>
        </Card>
      ) : (
        groups.map((group) => (
          <Card key={group} style={{ gap: 2 }}>
            <Label style={[styles.section, { marginBottom: 6 }]}>{group}</Label>
            {rows
              .filter((row) => ((row as JournalEntry).meal_label || 'Pojedinačni unosi') === group)
              .map((row, index) => {
                const entry = row as JournalEntry;
                const amount = (value: number | null) => (value === null ? '?' : number(value, 1));
                return (
                  <Pressable
                    key={row.id}
                    accessibilityRole={mode === 'personal' ? 'button' : 'text'}
                    accessibilityLabel={mode === 'personal' ? `Izmeni ${row.title}` : row.title}
                    disabled={mode === 'demo'}
                    onPress={() => router.push({ pathname: '/entry', params: { id: row.id } })}
                  >
                    <View
                      testID={`entry-${row.id}`}
                      style={{
                        paddingVertical: 12,
                        gap: 6,
                        borderTopWidth: index ? 1 : 0,
                        borderTopColor: colors.border,
                      }}
                    >
                      <View style={styles.row}>
                        <Icon name={row.item_kind === 'beverage' ? 'water-outline' : 'restaurant-outline'} />
                        <Label style={[styles.title, { flex: 1 }]}>{row.title}</Label>
                        {mode === 'personal' ? <Icon name="chevron-forward" size={16} /> : null}
                      </View>
                      <Label>
                        {hydration ? `${number(row.fluid_ml)} ml · ` : ''}
                        {amount(row.energy_kcal)} kcal · P {amount(row.protein_g)} · UH {amount(row.carbs_g)} · M{' '}
                        {amount(row.fat_g)} g
                      </Label>
                      {entry.quantity !== undefined ? (
                        <Label muted style={{ fontSize: 12 }}>
                          {number(entry.quantity, 1)} {entry.unit === 'portion' ? 'porcija' : entry.unit} ·{' '}
                          {entry.source === 'label'
                            ? 'Ručno sa deklaracije'
                            : entry.source === 'water'
                              ? 'Obična voda'
                              : 'Procena'}
                        </Label>
                      ) : null}
                    </View>
                  </Pressable>
                );
              })}
          </Card>
        ))
      )}
    </Screen>
  );
}

function History({ day, hydration }: { day: string; hydration: boolean }) {
  const { data } = useApp();
  const [metric, setMetric] = useState<'energy' | 'protein' | 'carbs' | 'fat'>('energy');
  const [period, setPeriod] = useState<'7' | '30'>('7');
  const days = useMemo(() => {
    const entries = new Map<string, ConsumptionEntry[]>();
    for (const row of data.consumption) {
      const group = entries.get(row.local_date) ?? [];
      group.push(row);
      entries.set(row.local_date, group);
    }
    return Array.from({ length: Number(period) }, (_, i) => {
      const date = shiftDay(day, i + 1 - Number(period));
      return { date, summary: dailySummary(entries.get(date) ?? [], date) };
    });
  }, [day, period, data.consumption]);
  // Don't draw a zero or an apparent total on days without a complete measurement.
  const samples = days.flatMap(({ date, summary }) => {
    if (hydration) return summary.fluidMl > 0 ? [{ day: date, value: summary.fluidMl }] : [];
    return summary.count && !summary[metric].missing ? [{ day: date, value: summary[metric].known }] : [];
  });
  return (
    <View style={{ gap: 12 }}>
      <Choice
        value={period}
        options={[
          { label: '7 dana', value: '7' },
          { label: '30 dana', value: '30' },
        ]}
        onChange={setPeriod}
      />
      {!hydration && (
        <Choice
          value={metric}
          options={[
            { label: 'kcal', value: 'energy' },
            { label: 'P', value: 'protein' },
            { label: 'UH', value: 'carbs' },
            { label: 'M', value: 'fat' },
          ]}
          onChange={setMetric}
        />
      )}
      <Trend
        key={period + metric}
        title="Istorija unosa"
        samples={samples}
        unit={hydration ? 'ml' : metric === 'energy' ? 'kcal' : 'g'}
      />
      <Label muted style={{ fontSize: 12 }}>
        Prikazani dani sa podacima: {samples.length}/{period}.{' '}
        {hydration
          ? 'Računaju se samo dani sa zabeleženim napicima.'
          : 'Dani sa nepoznatim vrednostima su izostavljeni.'}
      </Label>
    </View>
  );
}
