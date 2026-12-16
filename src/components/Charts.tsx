import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { useApp } from '../state/AppProvider';
import { Icon, Label } from './ui';
import { number } from '../domain/summary';
import type { WeightEntry } from '../domain/models';

export function CalorieRing({ value, goal, size, incomplete = false }: { value: number; goal: number | null; size: number; incomplete?: boolean }) {
  const { colors } = useApp();
  const radius = 85; const circumference = 2 * Math.PI * radius;
  const valueSize = Math.min(34, size * 0.19);
  const progress = goal !== null && goal > 0 ? Math.max(0, Math.min(1, value / goal)) : 0;
  return <View testID="calorie-ring" accessible accessibilityLabel={`${number(value)}${goal === null ? '' : ` od ${number(goal)}`} kilokalorija${incomplete ? ', nepotpuni podaci' : ''}`} style={{ width: size, height: size, flexShrink: 0 }}>
    <Svg width={size} height={size} viewBox="0 0 200 200">
      <Defs><LinearGradient id="calories" x1="1" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#4776F5" /><Stop offset="1" stopColor="#9C77EF" /></LinearGradient></Defs>
      <Circle cx="100" cy="100" r={radius} stroke={colors.track} strokeWidth="12" fill="none" />
      <Circle cx="100" cy="100" r={radius} stroke="url(#calories)" strokeWidth="12" fill="none" strokeLinecap="round" strokeDasharray={`${circumference} ${circumference}`} strokeDashoffset={circumference * (1 - progress)} rotation="-90" origin="100, 100" />
    </Svg>
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center', gap: 2, paddingHorizontal: size * 0.14 }]}>
      <Icon name="flame" color="#F0A043" size={Math.min(22, size * 0.13)} />
      <Label numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} maxFontSizeMultiplier={1.2} style={{ fontSize: valueSize, lineHeight: valueSize * 1.2, letterSpacing: -0.8, fontWeight: '700', fontVariant: ['tabular-nums'] }}>{number(value)}</Label>
      <Label muted numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} maxFontSizeMultiplier={1.2} style={{ fontSize: Math.min(12, size * 0.075), lineHeight: 16 }}>{goal === null ? 'kcal upisano' : `od ${number(goal)} kcal`}</Label>
      {incomplete ? <Label muted maxFontSizeMultiplier={1.2} style={{ fontSize: 10, lineHeight: 14 }}>poznati zbir</Label> : null}
    </View>
  </View>;
}
export function Sparkline({ rows }: { rows: WeightEntry[] }) {
  const { colors } = useApp();
  if (rows.length < 2) return <View style={{ flex: 1, minWidth: 0 }}><Label muted style={{ fontSize: 12 }}>Nedovoljno jutarnjih merenja</Label></View>;
  const values = rows.map((r) => r.weight_kg);
  const min = Math.min(...values) - 0.15; const max = Math.max(...values) + 0.15;
  const from = Date.parse(`${rows[0].local_date}T12:00:00Z`);
  const span = Date.parse(`${rows.at(-1)!.local_date}T12:00:00Z`) - from;
  const points = rows.map((row) => [8 + ((Date.parse(`${row.local_date}T12:00:00Z`) - from) / span) * 164, 57 - ((row.weight_kg - min) / (max - min)) * 46]);
  const path = points.map(([x, y], i) => `${i ? 'L' : 'M'} ${x} ${y}`).join(' ');
  return <View accessible accessibilityLabel={`Jutarnji trend, ${rows.length} merenja`} style={{ flex: 1, minWidth: 0 }}>
    <Svg width="100%" height={58} viewBox="0 0 180 72">
      <Defs><LinearGradient id="weightFill" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={colors.purple} stopOpacity={0.25} /><Stop offset="1" stopColor={colors.purple} stopOpacity={0} /></LinearGradient></Defs>
      <Path d={`${path} L 172 70 L 8 70 Z`} fill="url(#weightFill)" />
      <Path d="M 8 60 L 172 60" stroke={colors.border} strokeWidth="1" />
      <Path d={path} stroke={colors.purple} strokeWidth="2.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      {points.map(([cx, cy], i) => <Circle key={i} cx={cx} cy={cy} r="3" fill={colors.surface} stroke={colors.purple} strokeWidth="2" />)}
    </Svg>
  </View>;
}
