import React from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View, type StyleProp, type ViewProps, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { useApp } from '../state/AppProvider';

import { Icon, Label, type IconName } from './atoms';
export { Icon, Label, type IconName } from './atoms';
export function Card({ style, ...props }: ViewProps) {
  const { colors, dark } = useApp();
  return <View {...props} style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border, boxShadow: dark ? undefined : '0 4px 22px rgba(40,60,110,0.035)' }, style]} />;
}
export function Screen({ children, footer, contentStyle, standalone = false, keyboard = false }: React.PropsWithChildren<{ footer?: React.ReactNode; contentStyle?: StyleProp<ViewStyle>; standalone?: boolean; keyboard?: boolean }>) {
  const { colors, error } = useApp();
  return <SafeAreaView edges={standalone ? ['top', 'left', 'right', 'bottom'] : ['top', 'left', 'right']} style={{ flex: 1, backgroundColor: colors.background }}>
    <KeyboardAvoidingView style={{ flex: 1 }} enabled={keyboard} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <ScrollView testID="screen-scroll" keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" style={{ flex: 1, minHeight: 0 }} contentContainerStyle={[styles.page, contentStyle]} contentInsetAdjustmentBehavior="never" automaticallyAdjustContentInsets={false} showsVerticalScrollIndicator={false}>
      {error ? <View accessibilityRole="alert" style={{ padding: 14, backgroundColor: colors.subtle, borderRadius: 16 }}><Label>{error}</Label></View> : null}
      {children}
    </ScrollView>
    {/* The tab bar owns the bottom safe inset. This sibling reserves its own height,
        so the scroll viewport ends above the action instead of beneath an overlay. */}
    <View testID="screen-footer" style={{ flexShrink: 0, width: '100%', maxWidth: 540, alignSelf: 'center', paddingHorizontal: 20, paddingVertical: 6, backgroundColor: colors.background, flexDirection: 'row', alignItems: 'center', gap: 10 }}><View style={{ flex: 1, minWidth: 0 }}>{footer}</View></View>
    </KeyboardAvoidingView>
  </SafeAreaView>;
}
export function PageHeading({ eyebrow, title, subtitle }: { eyebrow: string; title: string; subtitle: string }) {
  return <View style={{ gap: 7, marginBottom: 10 }}>
    <Label muted style={styles.eyebrow}>{eyebrow}</Label>
    <Label accessibilityRole="header" style={styles.heading}>{title}</Label>
    <Label muted>{subtitle}</Label>
  </View>;
}
export function Button({ title, icon, onPress, secondary, disabled, compact }: { title: string; icon?: IconName; onPress: () => void; secondary?: boolean; disabled?: boolean; compact?: boolean }) {
  const { colors } = useApp();
  return <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityState={{ disabled }} onPress={onPress} disabled={disabled} style={({ pressed }) => ({ opacity: disabled ? 0.5 : pressed ? 0.8 : 1 })}>
    <LinearGradient colors={secondary ? [colors.subtle, colors.subtle] : ['#3F63DB', '#7955D2']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.button, compact && { minHeight: 46, paddingVertical: 10, borderRadius: 16 }]}>
      {icon ? <Icon name={icon} color={secondary ? colors.accent : '#FFFFFF'} size={21} /> : null}
      <Label maxFontSizeMultiplier={compact ? 1.3 : undefined} style={{ color: secondary ? colors.text : '#FFFFFF', fontWeight: '600', fontSize: compact ? 15 : 16 }}>{title}</Label>
    </LinearGradient>
  </Pressable>;
}
export function IconButton({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  const { colors } = useApp();
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => ({ width: 46, height: 46, borderRadius: 23, backgroundColor: colors.subtle, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}><Icon name={icon} /></Pressable>;
}
export function DemoNote() {
  const { colors } = useApp();
  return <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
    <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.purple }} />
    <Label muted style={{ fontSize: 11, lineHeight: 16 }}>DEMO PRIKAZ · izmišljeni podaci i ciljevi</Label>
  </View>;
}
export const styles = StyleSheet.create({
  page: { width: '100%', maxWidth: 540, alignSelf: 'center', paddingHorizontal: 20, paddingTop: 18, paddingBottom: 24, gap: 16 },
  card: { borderWidth: 1, borderRadius: 26, padding: 20, gap: 16 },
  heading: { fontSize: 31, lineHeight: 38, fontWeight: '700', letterSpacing: -1 },
  eyebrow: { fontSize: 11, lineHeight: 18, fontWeight: '700', letterSpacing: 2 },
  button: { minHeight: 54, paddingVertical: 14, paddingHorizontal: 18, borderRadius: 19, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 9 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { fontWeight: '600', fontSize: 16, lineHeight: 23 },
});
