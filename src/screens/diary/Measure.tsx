import React, { useState } from 'react';
import { View } from 'react-native';
import { randomUUID } from 'expo-crypto';
import { useApp } from '../../state/AppProvider';
import { localDate, morningSummary } from '../../domain/summary';
import { decimal, validDay } from '../../domain/journal';
import { Field, Choice, ModeNotice } from '../../components/JournalControls';
import { Card, Notice } from '../../components/ui';
import { Page, Avatar, Amount, Hint, Metric, Cta, Title, back } from '../../components/JournalUI';
export default function Measure() {
  const { mode, data, busy, applyAI } = useApp();
  const [id] = useState(() => randomUUID());
  const [date, setDate] = useState(localDate());
  const [value, change] = useState(() =>
    String(morningSummary(data.weights, localDate()).latest?.weight_kg ?? ''),
  );
  const [period, pick] = useState<'morning' | 'night' | ''>('');
  const [err, fail] = useState('');
  const submit = async () => {
    try {
      const kg = decimal(value, 'Težina', false)!;
      if (!validDay(date) || kg <= 0 || kg >= 500) throw Error('Proveri datum i težinu.');
      if (!period) throw Error('Izaberi doba merenja.');
      await applyAI({ type: 'measurement', id, date, kg, period, now: new Date().toISOString() });
      back('/weight');
    } catch (e) {
      fail(e instanceof Error ? e.message : 'Merenje nije sačuvano.');
    }
  };
  const kg = Number(value.replace(',', '.'));
  return (
    <Page
      title="Dodaj merenje"
      tag="Telesna težina"
      sub="Zabeleži težinu i vreme merenja."
      keyboard
      fallback="/weight"
      backTitle="Odustani"
      footer={
        <View style={{ gap: 6 }}>
          {err ? <Notice>{err}</Notice> : null}
          <Cta
            title="Sačuvaj merenje"
            disabled={busy || mode === 'demo'}
            icon="checkmark"
            onPress={() => void submit()}
          />
        </View>
      }
    >
      {mode === 'demo' ? <ModeNotice /> : null}
      <Card hero>
        <View style={{ gap: 12, alignItems: 'center', paddingVertical: 12 }}>
          <Avatar icon="scale-outline" />
          <Metric unit="kg">{kg > 0 && Number.isFinite(kg) ? String(kg) : '–'}</Metric>
        </View>
        <Amount
          decimalPoint
          label="Težina u kilogramima"
          value={value}
          change={change}
          step={0.1}
          max={499.9}
        />
      </Card>
      <Card>
        <Title icon="time-outline">Doba dana</Title>
        <Choice
          value={period}
          options={[
            { value: 'morning', label: 'Jutro', icon: 'sunny-outline' },
            { value: 'night', label: 'Veče', icon: 'moon-outline' },
          ]}
          onChange={pick}
        />
        <Field label="Datum (GGGG-MM-DD)" maxLength={10} value={date} onChangeText={setDate} />
        <Hint>
          {period === 'morning'
            ? 'Ovo merenje ulazi u jutarnji trend.'
            : period === 'night'
              ? 'Večernje merenje ostaje u istoriji i ne utiče na jutarnji trend.'
              : 'Izaberi jutro ili veče. Samo jutarnja merenja ulaze u trend.'}
        </Hint>
      </Card>
    </Page>
  );
}
