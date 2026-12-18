import React, { useState } from 'react';

import { View } from 'react-native';
import { useApp } from '../state/AppProvider';
import { Button, Card, DemoNote, Icon, Label, PageHeading, Screen, styles, Notice } from '../components/ui';
import { Panel, Row, Hint, Title } from '../components/JournalUI';
import { favoriteGroups } from '../domain/nutrientNames';
import { useTraining } from '../training/TrainingProvider';
import { storageLabel } from '../storage/openRepository';
import { CloudConnection } from '../components/CloudConnection';
import { Choice } from '../components/JournalControls';
export default function SettingsScreen() {
  const { colors, theme, setTheme, runTest, data, busy, mode, setMode } = useApp();
  const { data: training } = useTraining();
  const [error, setError] = useState('');
  return (
    <Screen>
      <PageHeading eyebrow="NUTRITION AI" title="Podešavanja" subtitle="Tvoj dnevnik, izgled i veze" />
      <Panel hero>
        <Row
          first
          name="Lični profil"
          detail="Aktivnost, mere i ciljevi"
          icon="person-outline"
          to="/profile"
        />
        <Row
          name="Dnevni ciljevi"
          label="Podesi dnevne ciljeve"
          detail="Ishrana i tečnosti"
          icon="flag-outline"
          to="/goals"
        />
        <Row
          name="Blokovi treninga"
          detail={training.source?.name ?? 'Izaberi plan'}
          icon="grid-outline"
          to="/blocks"
        />
      </Panel>
      <Card style={{ gap: 12 }}>
        <Title icon="color-palette-outline">Izgled aplikacije</Title>
        <Choice
          value={theme}
          options={[
            { value: 'system', label: 'Sistem', icon: 'phone-portrait-outline' },
            { value: 'light', label: 'Svetla', icon: 'sunny-outline' },
            { value: 'dark', label: 'Tamna', icon: 'moon-outline' },
          ]}
          onChange={(next) => void setTheme(next)}
        />
        <Hint>Izbor se čuva na ovom uređaju.</Hint>
      </Card>
      <Panel>
        <Row first name="AI nalog i kontekst" icon="pulse" to="/ai-settings" />
        <Row name="Obaveštenja" icon="notifications-outline" to="/notifications" />
        <Row
          name="Vitamini i minerali"
          detail={'Izdvojeno · ' + favoriteGroups(training).flat().length + ' od 6'}
          icon="leaf-outline"
          to="/micros"
        />
      </Panel>
      <Card>
        <View style={styles.row}>
          <Icon name="book-outline" />
          <Label style={styles.section}>Tvoj dnevnik</Label>
        </View>
        <Choice
          value={mode}
          options={[
            { value: 'personal', label: 'Moji podaci' },
            { value: 'demo', label: 'Demo prikaz' },
          ]}
          onChange={(value) => {
            void setMode(value)
              .then(() => setError(''))
              .catch(() => setError('Prikaz nije promenjen. Pokušaj ponovo.'));
          }}
        />
        <Label muted>Demo i tvoji unosi čuvaju se odvojeno. Promena prikaza ne briše podatke.</Label>
        {error ? <Notice>{error}</Notice> : null}
        {mode === 'personal' ? (
          <>
            <Label muted style={{ fontSize: 12 }}>
              {storageLabel}. Lokalni unos radi i bez interneta.
            </Label>
          </>
        ) : null}
      </Card>

      {mode === 'demo' ? (
        <Card>
          <View style={styles.row}>
            <Icon name="server-outline" />
            <Label style={[styles.title, { flexShrink: 1 }]}>Provera lokalnog čuvanja</Label>
          </View>
          <Label muted style={{ fontSize: 13 }}>
            {storageLabel}
          </Label>
          <Label>
            Sačuvaj test napitak (250 ml, 120 kcal) i večernje merenje (99 kg). Zatvori pa ponovo otvori
            aplikaciju: test treba da ostane sačuvan.
          </Label>
          <Label muted style={{ fontSize: 12 }}>
            Ovo su izmišljeni test podaci. Napitak dodaje kalorije samo jednom, a večernje merenje ne menja
            jutarnji trend.
          </Label>
          {data.testSavedAt ? (
            <View
              accessibilityRole="text"
              style={{ borderRadius: 15, padding: 13, backgroundColor: colors.subtle, gap: 5 }}
            >
              <Label style={{ color: colors.positive, fontWeight: '600' }}>Test je sačuvan</Label>
              <Label muted style={{ fontSize: 12 }}>
                {new Intl.DateTimeFormat('sr-Latn-RS', {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                  timeZone: 'Europe/Belgrade',
                }).format(new Date(data.testSavedAt))}
              </Label>
            </View>
          ) : null}
          <Button
            title={busy ? 'Čuvanje…' : data.testSavedAt ? 'Test je već sačuvan' : 'Sačuvaj test podatke'}
            icon="save-outline"
            disabled={busy || !!data.testSavedAt}
            onPress={() => void runTest()}
          />
          {data.testSavedAt ? (
            <Button
              secondary
              title="Ukloni samo test podatke"
              icon="trash-outline"
              disabled={busy}
              onPress={() => void runTest(true)}
            />
          ) : null}
        </Card>
      ) : null}
      <CloudConnection />
      {mode === 'demo' ? <DemoNote /> : null}
      <Label muted style={{ textAlign: 'center', fontSize: 11 }}>
        NutritionAI · Lični dnevnik
      </Label>
    </Screen>
  );
}
