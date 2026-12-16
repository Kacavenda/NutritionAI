import React, { useState } from 'react';
import { View } from 'react-native';
import { useApp } from '../state/AppProvider';
import { BackLink, Button, Card, Notice, Label, PageHeading, Screen } from '../components/ui';
import { Field, goBack, ModeNotice } from '../components/JournalControls';
import { Title, dense } from '../components/JournalUI';
import { canonical } from '../sync/records';
import { decimal, type Goals } from '../domain/journal';
const fields: { key: keyof Goals; label: string }[] = [
  { key: 'energy', label: 'Kalorije (kcal)' },
  { key: 'protein', label: 'Proteini (g)' },
  { key: 'carbs', label: 'Ugljeni hidrati (g)' },
  { key: 'fat', label: 'Masti (g)' },
  { key: 'fluids', label: 'Sve tečnosti (ml)' },
];
export default function GoalsScreen() {
  const { goals, mode, saveGoals, busy } = useApp();
  const [openedGoals] = useState(() => canonical(goals));
  const [draft, setDraft] = useState(
    () =>
      Object.fromEntries(
        fields.map(({ key }) => [key, mode === 'personal' ? (goals[key]?.toString() ?? '') : '']),
      ) as Record<keyof Goals, string>,
  );
  const [error, setError] = useState('');
  const save = async () => {
    try {
      if (openedGoals !== canonical(goals)) {
        throw new Error('Ciljevi su u međuvremenu izmenjeni. Ponovo otvori ekran pre čuvanja.');
      }
      const result = Object.fromEntries(
        fields.map(({ key, label }) => [key, decimal(draft[key], label)]),
      ) as Goals;
      await saveGoals(result);
      goBack();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Ciljevi nisu sačuvani.');
    }
  };
  if (mode === 'demo')
    return (
      <Screen standalone>
        <ModeNotice />
        <Button title="Nazad" onPress={goBack} />
      </Screen>
    );
  return (
    <Screen
      standalone
      keyboard
      footer={
        <View style={{ gap: 6 }}>
          {error ? <Notice>{error}</Notice> : null}
          <Button compact title="Sačuvaj ciljeve" disabled={busy} onPress={() => void save()} />
        </View>
      }
    >
      <BackLink title="Odustani" disabled={busy} onPress={goBack} />
      <PageHeading
        eyebrow="TVOJ PLAN"
        title="Dnevni ciljevi"
        subtitle="Ostavi prazno polje za svaki cilj koji ne pratiš."
      />
      {(['Energija', 'Makronutrijenti', 'Hidratacija'] as const).map((title, i) => (
        <Card hero={i === 0} style={dense} key={title}>
          <Title icon={i === 0 ? 'flame-outline' : i === 1 ? 'pie-chart-outline' : 'water-outline'}>
            {title}
          </Title>
          {fields.slice([0, 1, 4][i], [1, 4, 5][i]).map(({ key, label }) => (
            <Field
              key={key}
              label={label}
              value={draft[key]}
              keyboardType="decimal-pad"
              maxLength={12}
              placeholder="Bez cilja"
              onChangeText={(value) => setDraft((old) => ({ ...old, [key]: value }))}
            />
          ))}
        </Card>
      ))}
      <Label muted>
        Ovo su tvoji izabrani ciljevi, bez automatske procene. Trenutni ciljevi prikazuju se i kada pregledaš
        ranije dane.
      </Label>
    </Screen>
  );
}
