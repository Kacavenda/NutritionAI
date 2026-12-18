import { FoodCatalogProvider } from '../src/state/FoodCatalog';
import { useSupplementLinks } from '../src/notifications/supplements';
import { TrainingProvider } from '../src/training/TrainingProvider';
import { MotionProvider, useReducedMotion } from '../src/theme/motion';
import { Atmosphere } from '../src/components/Atmosphere';

import React from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Stack } from 'expo-router/stack';
import { DarkTheme, DefaultTheme, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppProvider, useApp } from '../src/state/AppProvider';
import { Field } from '../src/components/JournalControls';
import { Button, Label, Card, Icon, Screen, PageHeading, Notice } from '../src/components/ui';
import { JournalSync } from '../src/sync/JournalSync';
import { AIProvider, useAI } from '../src/ai/AIProvider';
function LockedJournal() {
  const ai = useAI();
  const [email,setEmail] = React.useState('');
  const [password,setPassword] = React.useState('');
  const [error,setError] = React.useState('');
  const [waiting,setWaiting] = React.useState(false);
  return (
    <Screen keyboard standalone>
      <PageHeading eyebrow="NUTRITIONAI" title="Privatni dnevnik" subtitle="Prijavi se nalogom koji je povezan sa ovim uređajem." />
      <Card>
        <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" />
        <Field label="Lozinka" value={password} onChangeText={setPassword} secureTextEntry />
        {error ? <Notice>{error}</Notice> : null}
        <Button title={ai.session ? 'Odjavi drugi nalog' : 'Prijavi se'} disabled={waiting || (!ai.session && (!email || !password))} onPress={() => {
          setWaiting(true);
          void (ai.session ? ai.signOut() : ai.signIn(email,password))
            .catch(() => setError('Proveri nalog, lozinku i vezu.'))
            .finally(() => { setPassword(''); setWaiting(false); });
        }} />
      </Card>
    </Screen>
  );
}
function RootNavigator() {
  const reduced = useReducedMotion();
  const { colors, dark, ready, error, reload, personal } = useApp();
  const { session } = useAI();
  const locked = personal.ai.ownerId && personal.ai.ownerId !== session?.user.id;
  useSupplementLinks(ready && !locked && personal.mode==='personal');
  return (
    <ThemeProvider
      value={{
        ...(dark ? DarkTheme : DefaultTheme),
        colors: {
          ...(dark ? DarkTheme : DefaultTheme).colors,
          background: colors.background,
          card: colors.surface,
          text: colors.text,
          border: colors.border,
          primary: colors.accent,
        },
      }}
    >
      <StatusBar style={dark ? 'light' : 'dark'} />
      {ready && locked ? <LockedJournal /> : ready ? (
        <FoodCatalogProvider>
        <Stack
          screenOptions={{
            headerShown: false,
            animation: reduced ? 'none' : 'default',
            contentStyle: { backgroundColor: colors.background },
          }}
        >
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="hydration" options={{ presentation: 'card' }} />
          <Stack.Screen name="entry" options={{ presentation: 'card', gestureEnabled: false }} />
          <Stack.Screen name="calorie-calculator" options={{ presentation: 'card' }} />
          <Stack.Screen name="goals" options={{ presentation: 'card' }} />
          <Stack.Screen
            name="ai-modal"
            options={{
              presentation: 'modal',
              gestureEnabled: true,
              animation: reduced ? 'none' : 'slide_from_bottom',
            }}
          />
          <Stack.Screen name="ai-settings" options={{ presentation: 'card' }} />
          <Stack.Screen name="confirm" options={{presentation:'modal'}}/>
          <Stack.Screen name="conflict" options={{presentation:'modal'}}/>
        </Stack>
        </FoodCatalogProvider>
      ) : (
        <View
          style={{ flex: 1, backgroundColor: colors.background, justifyContent: 'center', padding: 32, gap: 20 }}
        >
          <Atmosphere />
          <Card style={{ alignItems: 'center', width: '100%', maxWidth: 420, alignSelf: 'center' }}>
            {error ? (
              <>
                <Icon name="alert-circle-outline" color={colors.warning} />
                <Label accessibilityRole="alert">{error}</Label>
                <Button title="Pokušaj ponovo" onPress={reload} />
              </>
            ) : (
              <>
                <ActivityIndicator color={colors.accent} />
                <Label style={{ textAlign: 'center' }}>Priprema tvog pregleda…</Label>
              </>
            )}
          </Card>
        </View>
      )}
    </ThemeProvider>
  );
}
export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <MotionProvider>
        <AppProvider>
          <AIProvider>
            <JournalSync><TrainingProvider><RootNavigator /></TrainingProvider></JournalSync>
          </AIProvider>
        </AppProvider>
      </MotionProvider>
    </SafeAreaProvider>
  );
}
