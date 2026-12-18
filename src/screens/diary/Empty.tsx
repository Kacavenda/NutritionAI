import { useTraining } from '../../training/TrainingProvider';
import React from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { Page, Cta, Title, Hint, Link, dateText, open, dayOrToday } from '../../components/JournalUI';
import { Button, Card } from '../../components/ui';
import { useApp } from '../../state/AppProvider';
import { dailySummary, localDate } from '../../domain/summary';
export default function Empty() {
  const { data } = useApp();
  const { data: local } = useTraining();
  const day = dayOrToday(useLocalSearchParams<{ date?: string }>().date);
  const total = dailySummary(data.consumption, day, local.doses);
  return (
    <Page
      tag="Nutrition AI"
      title="Dnevnik ishrane"
      sub={dateText(day, true)}
      fallback="/nutrition"
      footer={<Cta title="Piši AI asistentu" icon="chatbubble-ellipses-outline" to="/ai-modal" />}
    >
      <Card hero>
        <Title icon="restaurant-outline">
          {total.count ? 'Dnevnik za izabrani dan' : 'Za ovaj dan nema unosa'}
        </Title>
        <Hint>
          {total.count
            ? 'Broj unosa · ' + total.count
            : 'Dodaj obrok ili napitak. Dani bez unosa ne prikazuju se kao nula na grafikonu.'}
        </Hint>
        <Button title="Pronađi namirnicu" icon="search" onPress={() => open('/search', { date: day })} />
        <Button
          title="Dodaj napitak"
          secondary
          icon="water-outline"
          onPress={() => open('/search', { date: day, kind: 'beverage' })}
        />
      </Card>
      <Link
        icon="calendar-outline"
        onPress={() => router.dismissTo({ pathname: '/nutrition', params: { date: localDate() } })}
      >
        Vrati se na danas
      </Link>
    </Page>
  );
}
