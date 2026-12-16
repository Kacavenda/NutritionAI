import React from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { useApp } from '../state/AppProvider';
import { Button, Card, DemoNote, Icon, Label, PageHeading, Screen, styles } from '../components/ui';
import { Sparkline } from '../components/Charts';
import { localDate, morningSummary, number } from '../domain/summary';
export default function WeightScreen() {
  const { data, mode, personal, colors } = useApp();
  const summary = morningSummary(data.weights, localDate());
  const rows = data.weights
    .filter((row) => !row.deleted_at)
    .sort((a, b) => b.local_date.localeCompare(a.local_date) || b.measured_at.localeCompare(a.measured_at));
  return (
    <Screen footer={<Button compact title="Zabeleži kilažu kroz AI" onPress={() => router.push('/ai-modal')} />}>
      <PageHeading eyebrow="KORAK PO KORAK" title="Kilaža" subtitle="Trend uključuje samo jutarnja merenja." />
      {mode === 'demo' ? <DemoNote /> : null}
      <Card hero>
        <View style={styles.row}>
          <Icon name="trending-up-outline" />
          <Label style={styles.section}>Jutarnji trend</Label>
        </View>
        <Label style={styles.metric}>{summary.latest ? number(summary.latest.weight_kg, 1) : '—'} kg</Label>
        <Sparkline rows={summary.week} expanded />
        <Label style={{ color: colors.accent, fontWeight: '500' }}>
          {summary.change === null
            ? 'Potrebno je više jutarnjih merenja.'
            : `${number(summary.change, 1)} kg za 7 dana`}{' '}
          · {summary.week.length}/7 dana
        </Label>
      </Card>
      {mode === 'personal' ? (
        <Label muted>
          Cilj: {personal.ai.profile.target_weight_kg ?? '—'} kg
          {personal.ai.profile.target_date ? ` · ${personal.ai.profile.target_date}` : ''}. Početna referenca{' '}
          {personal.ai.profile.reference_start_weight_kg ?? '—'} kg nije jutarnje merenje.
        </Label>
      ) : null}
      <Card style={{ gap: 6 }}>
        <Label style={styles.section}>Merenja</Label>
        {rows.length ? (
          rows.slice(0, 100).map((row) => (
            <View
              key={row.id}
              style={{
                paddingVertical: 11,
                borderBottomWidth: 1,
                borderBottomColor: colors.border,
                gap: 12,
                flexDirection: 'row',
                alignItems: 'center',
              }}
            >
              <View style={{ backgroundColor: colors.subtle, padding: 9, borderRadius: 18 }}>
                <Icon
                  name={
                    row.period === 'morning'
                      ? 'sunny-outline'
                      : row.period === 'night'
                        ? 'moon-outline'
                        : 'time-outline'
                  }
                  size={18}
                  color={row.period === 'morning' ? colors.orange : colors.accent}
                />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Label style={{ fontWeight: '600' }}>
                  {number(row.weight_kg, 1)} kg ·{' '}
                  {row.period === 'morning'
                    ? 'Jutarnje'
                    : row.period === 'night'
                      ? 'Večernje'
                      : 'Vreme nije navedeno'}
                </Label>
                <Label muted style={{ fontSize: 12 }}>
                  {row.local_date}
                </Label>
              </View>
            </View>
          ))
        ) : (
          <Label muted>Nema sačuvanih merenja. Napiši, na primer: „Jutros sam imao 92,4 kg.“</Label>
        )}
      </Card>
      {mode === 'personal' && personal.symptoms.some((row) => !row.deleted_at) ? (
        <Card>
          <Label style={styles.title}>Beleške o osećaju</Label>
          {personal.symptoms
            .filter((row) => !row.deleted_at)
            .slice(-20)
            .reverse()
            .map((row) => (
              <View key={row.id} style={{ gap: 3 }}>
                <Label>{row.original_text}</Label>
                <Label muted>{row.local_date} · lična beleška</Label>
              </View>
            ))}
        </Card>
      ) : null}
    </Screen>
  );
}
