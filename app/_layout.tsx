import React from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Stack } from 'expo-router/stack';
import { DarkTheme, DefaultTheme, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppProvider, useApp } from '../src/state/AppProvider';
import { Button, Label } from '../src/components/ui';
function RootNavigator() {
  const { colors, dark, ready, error, reload } = useApp();
  return <ThemeProvider value={{ ...(dark ? DarkTheme : DefaultTheme), colors: { ...(dark ? DarkTheme : DefaultTheme).colors, background: colors.background, card: colors.surface, text: colors.text, border: colors.border, primary: colors.accent } }}>
    <StatusBar style={dark ? 'light' : 'dark'} />
    {ready ? <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
      <Stack.Screen name="(tabs)" /><Stack.Screen name="hydration" options={{ presentation: 'card' }} />
    </Stack> : <View style={{ flex: 1, backgroundColor: colors.background, justifyContent: 'center', padding: 32, gap: 20 }}>
      {error ? <><Label>{error}</Label><Button title="Pokušaj ponovo" onPress={reload} /></> : <><ActivityIndicator color={colors.accent} /><Label style={{ textAlign: 'center' }}>Priprema tvog pregleda…</Label></>}
    </View>}
  </ThemeProvider>;
}
export default function RootLayout() {
  return <SafeAreaProvider><AppProvider><RootNavigator /></AppProvider></SafeAreaProvider>;
}
