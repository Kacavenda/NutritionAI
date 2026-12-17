import React from 'react';
import { Pressable, View, StyleSheet, type ViewStyle, type StyleProp } from 'react-native';
import { router, type Href } from 'expo-router';
import { useApp } from '../state/AppProvider';
import { BackLink, Button, Card, Icon, Label, PageHeading, Screen, styles, type IconName } from './ui';
import { PointInput } from './PointInput';
import { Choice } from './JournalControls';
import { localDate } from '../domain/summary';
import { validDay } from '../domain/journal';

export const fmt = (value: number, decimals = 1) =>
  new Intl.NumberFormat('sr-Latn-RS', { maximumFractionDigits: decimals }).format(value);
export function dateText(day: string, weekday = false) {
  const label = new Intl.DateTimeFormat('sr-Latn-RS', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'long',
    weekday: weekday ? 'long' : undefined,
  }).format(new Date(day + 'T12:00:00Z'));
  return label[0].toUpperCase() + label.slice(1);
}
export const dayOrToday = (day?: string) => (day && validDay(day) ? day : localDate());
export const open = (route: string, params: Record<string, string> = {}) =>
  router.push({ pathname: route, params } as Href);
export const back = (route = '/') => (router.canGoBack() ? router.back() : router.replace(route as Href));
export const split: ViewStyle = {
  flexDirection: 'row',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 8,
  flexWrap: 'wrap',
};
export const dense: ViewStyle = { paddingHorizontal: 18, paddingVertical: 14, gap: 10 };
export function Hint({ children }: React.PropsWithChildren) {
  return (
    <Label muted style={{ fontSize: 13, lineHeight: 19 }}>
      {children}
    </Label>
  );
}
export function Head({
  title,
  tag,
  sub,
  right,
}: {
  title: string;
  tag: string;
  sub?: string;
  right?: React.ReactNode;
}) {
  return (
    <View style={styles.row}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <PageHeading title={title} eyebrow={tag.toLocaleUpperCase('sr-Latn-RS')} subtitle={sub ?? ''} />
      </View>
      {right}
    </View>
  );
}
export function Title({
  icon,
  children,
  end,
}: {
  icon: IconName;
  children: React.ReactNode;
  end?: React.ReactNode;
}) {
  return (
    <View style={[styles.row, { gap: 8 }]}>
      <Icon name={icon} size={20} />
      <Label style={[styles.title, { flex: 1 }]}>{children}</Label>
      {end}
    </View>
  );
}
export function Avatar({ icon }: { icon: IconName }) {
  const { colors } = useApp();
  return (
    <View style={[ui.avatar, { backgroundColor: colors.subtle }]}>
      <Icon name={icon} size={21} />
    </View>
  );
}
export function Badge({
  children,
  good = false,
  icon,
  singleLine = false,
}: React.PropsWithChildren<{ good?: boolean; icon?: IconName; singleLine?: boolean }>) {
  const { colors } = useApp();
  const color = good ? colors.positive : colors.accent;
  return (
    <View
      style={{
        flexDirection: 'row',
        gap: 4,
        alignItems: 'center',
        backgroundColor: color + '18',
        paddingVertical: 6,
        paddingHorizontal: 10,
        borderRadius: 24,
        maxWidth: singleLine ? undefined : '60%',
        flexShrink: singleLine ? 0 : undefined,
      }}
    >
      {icon ? <Icon size={14} name={icon} color={color} /> : null}
      <Label
        numberOfLines={singleLine ? 1 : undefined}
        style={{ color, fontSize: 12, lineHeight: 16, fontWeight: '600', flexShrink: singleLine ? 0 : 1 }}
      >
        {children}
      </Label>
    </View>
  );
}
type Tap = { onPress?: () => void; to?: string; label?: string };
export function Link({
  children,
  icon,
  onPress,
  to,
  label,
}: React.PropsWithChildren<Tap & { icon?: IconName }>) {
  const { colors } = useApp();
  return (
    <Pressable
      style={({ pressed }) => [
        styles.row,
        { minHeight: 44, gap: 6, opacity: pressed ? 0.6 : 1, flexShrink: 1 },
      ]}
      accessibilityRole="button"
      accessibilityLabel={label ?? (typeof children === 'string' ? children : undefined)}
      onPress={onPress ?? (() => open(to!))}
    >
      {icon ? <Icon name={icon} size={18} /> : null}
      <Label style={{ color: colors.accent, fontWeight: '600', fontSize: 14, lineHeight: 19, flexShrink: 1 }}>
        {children}
      </Label>
    </Pressable>
  );
}
export function Row({
  name,
  detail,
  icon,
  value,
  onPress,
  to,
  label,
  first = false,
  style,
  tail,
}: Tap & {
  name: string;
  detail?: string;
  icon?: IconName;
  value?: string;
  first?: boolean;
  style?: StyleProp<ViewStyle>;
  tail?: React.ReactNode;
}) {
  const { colors } = useApp();
  const press = onPress ?? (to ? () => open(to) : undefined);
  const content = (
    <View
      style={[
        styles.row,
        {
          gap: 10,
          paddingVertical: 10,
          minHeight: 48,
          borderTopWidth: first ? 0 : StyleSheet.hairlineWidth,
          borderColor: colors.border,
        },
        style,
      ]}
    >
      {icon ? <Avatar icon={icon} /> : null}
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Label style={{ fontWeight: '600', fontSize: 15, lineHeight: 20 }}>{name}</Label>
        {detail ? <Hint>{detail}</Hint> : null}
      </View>
      {value ? (
        <Label style={{ fontWeight: '600', fontSize: 14, maxWidth: '44%', textAlign: 'right' }}>
          {value}
        </Label>
      ) : null}
      {tail ?? (press ? <Icon name="chevron-forward" size={16} /> : null)}
    </View>
  );
  return press ? (
    <Pressable
      accessibilityLabel={label ?? name}
      accessibilityRole="button"
      style={({ pressed }) => ({ opacity: pressed ? 0.55 : 1 })}
      onPress={press}
    >
      {content}
    </Pressable>
  ) : (
    content
  );
}
export function Panel({
  children,
  hero = false,
  style,
}: React.PropsWithChildren<{ hero?: boolean; style?: ViewStyle }>) {
  return (
    <Card hero={hero} style={[dense, { gap: 0, paddingVertical: 6 }, style]}>
      {children}
    </Card>
  );
}
export function Metric({
  children,
  unit,
  testID,
}: React.PropsWithChildren<{ unit?: string; testID?: string }>) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6, flexShrink: 1, flexWrap: 'wrap' }}>
      <Label testID={testID} style={styles.metric}>
        {children}
      </Label>
      {unit ? (
        <Label muted style={{ fontSize: 16, fontWeight: '500' }}>
          {unit}
        </Label>
      ) : null}
    </View>
  );
}
export function Segments({
  options,
  index,
  choose,
}: {
  options: string[];
  index: number;
  choose: (n: number) => void;
}) {
  return (
    <Choice
      value={String(index)}
      options={options.map((label, i) => ({ label, value: String(i) }))}
      onChange={(v) => choose(Number(v))}
    />
  );
}
export function Amount({
  label,
  value,
  change,
  step = 1,
  decimalPoint = false,
  min = 0,
  max = 99999,
}: {
  label: string;
  value: string;
  change: (v: string) => void;
  step?: number;
  decimalPoint?: boolean;
  min?: number;
  max?: number;
}) {
  const { colors } = useApp();
  const btn = (inc: number) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={(inc > 0 ? 'Povećaj' : 'Smanji') + ' · ' + label}
      style={({ pressed }) => [ui.step, { backgroundColor: colors.elevated, opacity: pressed ? 0.65 : 1 }]}
      onPress={() => {
        const old = Number(value.replace(',', '.'));
        change(
          String(
            Math.min(
              max,
              Math.max(min, Math.round(((Number.isFinite(old) ? old : 0) + inc * step) * 100) / 100),
            ),
          ).replace('.', decimalPoint ? '.' : ','),
        );
      }}
    >
      <Icon name={inc > 0 ? 'add' : 'remove'} />
    </Pressable>
  );
  return (
    <View style={[styles.row, { borderRadius: 19, backgroundColor: colors.subtle, padding: 5 }]}>
      {btn(-1)}
      <PointInput
        decimalPoint={decimalPoint}
        accessibilityLabel={label}
        selectTextOnFocus
        maxLength={10}
        value={value}
        onChangeText={change}
        keyboardType="decimal-pad"
        placeholder="0"
        placeholderTextColor={colors.muted}
        style={{
          flex: 1,
          minWidth: 0,
          textAlign: 'center',
          color: colors.text,
          fontSize: 23,
          fontWeight: '600',
          minHeight: 44,
        }}
      />
      {btn(1)}
    </View>
  );
}
export function Page({
  children,
  title,
  tag,
  sub,
  right,
  footer,
  fallback,
  backTitle,
  keyboard = false,
}: React.PropsWithChildren<{
  title: string;
  tag: string;
  sub?: string;
  right?: React.ReactNode;
  footer?: React.ReactNode;
  fallback?: string;
  backTitle?: string;
  keyboard?: boolean;
}>) {
  return (
    <Screen standalone keyboard={keyboard} footer={footer}>
      <BackLink title={backTitle ?? 'Nazad'} onPress={() => back(fallback)} />
      <Head title={title} tag={tag} sub={sub} right={right} />
      {children}
    </Screen>
  );
}
export function Cta({
  title,
  icon,
  to,
  onPress,
  disabled,
}: { title: string; icon?: IconName; disabled?: boolean } & Tap) {
  return (
    <Button compact title={title} icon={icon} disabled={disabled} onPress={onPress ?? (() => open(to!))} />
  );
}
const ui = StyleSheet.create({
  avatar: { width: 40, height: 40, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  step: { width: 45, height: 45, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
});
