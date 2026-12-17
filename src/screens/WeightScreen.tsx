import React, { useEffect } from 'react';
import { View } from 'react-native';
import { Segments, Link, Title, Badge, split, fmt } from '../components/JournalUI';
import { router, useLocalSearchParams } from 'expo-router';
import { useApp } from '../state/AppProvider';
import { Button, Card, DemoNote, Icon, Label, PageHeading, Screen, styles } from '../components/ui';
import { Sparkline } from '../components/Charts';
import { localDate, morningSummary, number } from '../domain/summary';
export default function WeightScreen() {
  const { data, mode, personal, colors } = useApp();
  const { view, date } = useLocalSearchParams<{ view?: string; date?: string }>();
  // Older links opened the training plan inside this tab. Clear that flag before
  // switching tabs so the next tap on Napredak can always return to weight.
  useEffect(() => {
    if (view !== 'training') return;
    router.setParams({ view: 'weight' });
    router.replace({ pathname: '/training', params: date ? { date } : {} });
  }, [date, view]);
  const [limit, show] = React.useState(25);
  const [notes, showNotes] = React.useState(20);
  const summary = morningSummary(data.weights, localDate());
  const rows = data.weights
    .filter((row) => !row.deleted_at)
    .sort((a, b) => b.local_date.localeCompare(a.local_date) || b.measured_at.localeCompare(a.measured_at));
  return (
    <Screen
      footer={<Button compact title="Dodaj merenje" icon="add" onPress={() => router.push('/measure')} />}
    >
      <PageHeading
        eyebrow="TVOJI REZULTATI"
        title="Napredak"
        subtitle="Samo jutarnja merenja utiču na trend."
      />
      <Segments
        options={['Kilaža', 'Treninzi']}
        index={0}
        choose={(i) => {
          if (i) router.navigate('/training');
        }}
      />
      {mode === 'demo' ? <DemoNote /> : null}
      <Card hero>
        <Title
          icon="analytics-outline"
          end={
            summary.change !== null ? (
              <Badge good>
                {summary.change > 0 ? '+' : ''}
                {fmt(summary.change)} kg
              </Badge>
            ) : null
          }
        >
          Jutarnji trend
        </Title>
        <Label testID="morning-latest" style={styles.metric}>
          {summary.latest ? number(summary.latest.weight_kg, 1) : '—'} kg
        </Label>
        <Sparkline rows={summary.week} expanded />
        <View style={split}>
          <Label muted>Prosek za 7 dana</Label>
          <Label style={styles.title}>
            {summary.average !== null ? fmt(summary.average) + ' kg' : 'Bez merenja'}
          </Label>
        </View>
      </Card>
      {mode === 'personal' ? (
        <Label muted>
          Cilj: {personal.ai.profile.target_weight_kg ?? '—'} kg
          {personal.ai.profile.target_date ? ` · ${personal.ai.profile.target_date}` : ''}. Početna referenca{' '}
          {personal.ai.profile.reference_start_weight_kg ?? '—'} kg nije jutarnje merenje.
        </Label>
      ) : null}
      <Card style={{ gap: 6 }}>
        <Title
          icon="scale-outline"
          end={
            <Link icon="add" to="/measure">
              Dodaj
            </Link>
          }
        >
          Merenja
        </Title>
        {rows.length ? (
          rows.slice(0, limit).map((row) => (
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
          <Label muted>Dodaj prvo merenje i izaberi doba dana.</Label>
        )}
        {rows.length > limit ? <Link onPress={() => show(limit + 25)}>Prikaži ranija merenja</Link> : null}
      </Card>
      {mode === 'personal' && personal.symptoms.some((row) => !row.deleted_at) ? (
        <Card>
          <Label style={styles.title}>Beleške o osećaju</Label>
          {personal.symptoms
            .filter((row) => !row.deleted_at)
            .slice(-notes)
            .reverse()
            .map((row) => (
              <View key={row.id} style={{ gap: 3 }}>
                <Label>{row.original_text}</Label>
                <Label muted>{row.local_date} · lična beleška</Label>
              </View>
            ))}
          {personal.symptoms.filter((row) => !row.deleted_at).length > notes ? (
            <Link onPress={() => showNotes(notes + 20)}>Prikaži ranije beleške</Link>
          ) : null}
        </Card>
      ) : null}
      <Link icon="chatbubble-outline" to="/ai-modal">
        Zabeleži kilažu kroz AI
      </Link>
    </Screen>
  );
}
