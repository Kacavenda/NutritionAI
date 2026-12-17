import React, { useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { randomUUID } from 'expo-crypto';
import { useApp } from '../../state/AppProvider';
import { buildEntry, decimal, draftFor } from '../../domain/journal';
import { isWholeItem } from '../../catalog/foods';
import { canonical } from '../../sync/records';
import { Page, Amount, Hint, Title, Row, Cta, back, fmt } from '../../components/JournalUI';
import { Card, Button, Notice, Label } from '../../components/ui';
export default function Confirm() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { entries, saveEntry, busy, mode } = useApp();
  const current = mode === 'personal' && id ? entries.find((e) => e.id === id && !e.deleted_at) : undefined;
  const [row] = useState(current);
  const [qty, set] = useState(String(row?.quantity ?? ''));
  const [error, fail] = useState('');
  const initial = row?.quantity ?? 0;
  const amount = Number(qty.replace(',', '.'));
  const ratio = amount / initial;
  const valid =
    Number.isFinite(amount) &&
    amount > 0 &&
    row &&
    mode === 'personal' &&
    (!isWholeItem(row.title) || row.unit !== 'portion' || Number.isInteger(amount));
  const scale = (value: number | null) =>
    value === null ? '' : String(Math.round(value * ratio * 1000) / 1000);
  const submit = async () => {
    if (!row || !valid || !current || canonical(row) !== canonical(current))
      return fail('Unos je izmenjen. Otvori ga ponovo iz dnevnika.');
    try {
      decimal(qty, 'Količina', false);
      const draft = { ...draftFor(row), quantity: qty };
      if (row.basis === 'portion')
        Object.assign(draft, {
          energy: scale(row.energy_kcal),
          protein: scale(row.protein_g),
          carbs: scale(row.carbs_g),
          fat: scale(row.fat_g),
        });
      const next = buildEntry(draft, row.id, new Date(), row);
      if (row.ai_metadata)
        next.ai_metadata = {
          ...row.ai_metadata,
          ...Object.fromEntries(
            (['potassium_mg', 'magnesium_mg', 'sodium_mg'] as const).map((k) => [
              k,
              row.ai_metadata![k] === null ? null : Number(scale(row.ai_metadata![k])),
            ]),
          ),
        };
      await saveEntry(next, randomUUID(), row.local_revision);
      back('/nutrition');
    } catch (e) {
      fail(e instanceof Error ? e.message : 'Izmena nije sačuvana.');
    }
  };
  return (
    <Page
      keyboard
      title="Potvrdi izmenu"
      tag="Dnevnik"
      sub={row?.title ?? 'Izaberi unos u dnevniku.'}
      fallback="/nutrition"
      footer={
        <View style={{ gap: 5 }}>
          {error ? <Notice>{error}</Notice> : null}
          <Cta
            title="Potvrdi promenu"
            icon="checkmark"
            disabled={!valid || amount === initial || busy}
            onPress={() => void submit()}
          />
        </View>
      }
    >
      {row ? (
        <Card hero>
          <Title icon="shield-checkmark-outline">{row.title}</Title>
          <Amount
            label="Nova količina"
            value={qty}
            change={set}
            step={row.unit === 'portion' ? 1 : 25}
            min={1}
          />
          <View>
            {[initial, amount].map((v, i) => (
              <Row
                key={i}
                icon={i ? 'create-outline' : 'time-outline'}
                name={i ? 'Posle izmene' : 'Pre izmene'}
                detail={(v > 0 ? fmt(v) : '–') + ' ' + (row.unit === 'portion' ? 'porcija' : row.unit)}
                value={
                  v > 0 && row.energy_kcal !== null
                    ? fmt((row.energy_kcal * v) / initial) + ' kcal'
                    : 'Nepoznato'
                }
              />
            ))}
          </View>
          <Hint>
            Menja se samo količina izabranog unosa i odgovarajuće nutritivne vrednosti za {row.local_date}.
          </Hint>
        </Card>
      ) : (
        <Label>Nema izabranog unosa za izmenu.</Label>
      )}
      <Button secondary title="Odustani" onPress={() => back('/nutrition')} />
    </Page>
  );
}
