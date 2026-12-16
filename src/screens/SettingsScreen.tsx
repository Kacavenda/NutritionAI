import React from 'react';
import { Pressable, View } from 'react-native';
import { useApp } from '../state/AppProvider';
import { Button, Card, DemoNote, Icon, Label, PageHeading, Screen, styles, type IconName } from '../components/ui';
import { storageLabel } from '../storage/openRepository';
import type { ThemePreference } from '../domain/models';
export default function SettingsScreen() {
  const { colors, theme, setTheme, runTest, data, busy } = useApp();
  return <Screen>
    <PageHeading eyebrow="PO TVOJOJ MERI" title="Podešavanja" subtitle="Mali detalji koji prave razliku." />
    <Card>
      <View style={styles.row}><Icon name="color-palette-outline" /><Label style={styles.title}>Izgled aplikacije</Label></View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {([{ value: 'system', title: 'Sistem', icon: 'phone-portrait-outline' }, { value: 'light', title: 'Svetla', icon: 'sunny-outline' }, { value: 'dark', title: 'Tamna', icon: 'moon-outline' }] as { value: ThemePreference; title: string; icon: IconName }[]).map((option) =>
          <Pressable key={option.value} accessibilityRole="button" aria-pressed={theme === option.value} accessibilityState={{ selected: theme === option.value }} onPress={() => void setTheme(option.value)} style={{ flex: 1, alignItems: 'center', gap: 10, paddingVertical: 17, borderRadius: 18, backgroundColor: colors.subtle, borderWidth: 1.5, borderColor: theme === option.value ? colors.accent : 'transparent' }}>
            <Icon name={option.icon} /><Label style={{ fontSize: 13 }}>{option.title}</Label>
          </Pressable>)}
      </View>
      <Label muted style={{ fontSize: 12 }}>Izbor se čuva na ovom uređaju.</Label>
    </Card>
    <Card>
      <View style={styles.row}><Icon name="server-outline" /><Label style={styles.title}>Provera lokalnog čuvanja</Label></View>
      <Label muted style={{ fontSize: 13 }}>{storageLabel}</Label>
      <Label>Sačuvaj test napitak (250 ml, 120 kcal) i večernje merenje (99 kg). Zatvori pa ponovo otvori aplikaciju: test treba da ostane sačuvan.</Label>
      <Label muted style={{ fontSize: 12 }}>Ovo su izmišljeni test podaci. Napitak dodaje kalorije samo jednom, a večernje merenje ne menja jutarnji trend.</Label>
      {data.testSavedAt ? <View accessibilityRole="text" style={{ borderRadius: 15, padding: 13, backgroundColor: colors.subtle, gap: 5 }}>
        <Label style={{ color: colors.positive, fontWeight: '600' }}>Test je sačuvan</Label>
        <Label muted style={{ fontSize: 12 }}>{new Intl.DateTimeFormat('sr-Latn-RS', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Belgrade' }).format(new Date(data.testSavedAt))}</Label>
      </View> : null}
      <Button title={busy ? 'Čuvanje…' : data.testSavedAt ? 'Test je već sačuvan' : 'Sačuvaj test podatke'} icon="save-outline" disabled={busy || !!data.testSavedAt} onPress={() => void runTest()} />
      {data.testSavedAt ? <Button secondary title="Ukloni samo test podatke" icon="trash-outline" disabled={busy} onPress={() => void runTest(true)} /> : null}
    </Card>
    <DemoNote />
    <Label muted style={{ textAlign: 'center', fontSize: 11 }}>NutritionAI · Lokalni dnevnik</Label>
  </Screen>;
}
