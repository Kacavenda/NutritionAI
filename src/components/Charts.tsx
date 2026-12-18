import React, { useId, useState } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Stop, RadialGradient } from 'react-native-svg';
import { LinearGradient as Fill } from 'expo-linear-gradient';
import { useApp } from '../state/AppProvider';
import { Icon, Label } from './ui';
import { number } from '../domain/summary';
import { microNumber } from '../domain/nutrientNames';
import type { WeightEntry } from '../domain/models';
import { useMetric, useTransition } from '../theme/motion';
import { timing, typography } from '../theme/tokens';

function usePaintId() {
  return 'paint' + useId().replace(/[^a-z0-9]/gi, '');
}
export function Meter({
  amount,
  goal,
  tint,
  testID,
}: {
  amount: number;
  goal: number | null;
  tint?: string;
  testID?: string;
}) {
  const { colors } = useApp();
  const progress = useMetric(goal ? Math.min(1, Math.max(0, amount / goal)) : 0);
  return (
    <View
      testID={testID}
      style={{ height: 6, borderRadius: 4, overflow: 'hidden', backgroundColor: colors.track }}
    >
      <Fill
        colors={tint ? [tint, tint] : colors.ocean}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={{ height: 6, borderRadius: 4, width: `${progress * 100}%` }}
      />
    </View>
  );
}
export function CalorieRing({
  value,
  goal,
  size,
  incomplete = false,
  showPercentage = false,
}: {
  value: number;
  goal: number | null;
  size: number;
  incomplete?: boolean;
  showPercentage?: boolean;
}) {
  const { colors } = useApp();
  const id = usePaintId();
  const radius = 86;
  const circumference = 2 * Math.PI * radius;
  const progress = useMetric(goal && goal > 0 ? Math.max(0, Math.min(1, value / goal)) : 0, 0);
  const valueSize = Math.min(30, size * 0.18);
  return (
    <View
      testID="calorie-ring"
      accessible
      accessibilityLabel={`${number(value)}${goal === null ? '' : ` od ${number(goal)}`} kilokalorija${incomplete ? ', nepotpuni podaci' : ''}`}
      style={{ width: size, height: size, flexShrink: 0 }}
    >
      <Svg width={size} height={size} viewBox="0 0 200 200">
        <Defs>
          <LinearGradient id={id} x1="0%" y1="0%" x2="100%" y2="85%">
            {colors.ring.map((color, i) => (
              <Stop key={color} offset={i / 2} stopColor={color} />
            ))}
          </LinearGradient>
        </Defs>
        <Circle cx={100} cy={100} r={radius} stroke={colors.track} strokeWidth={13} fill="none" />
        {progress > 0 ? (
          <Circle
            cx={100}
            cy={100}
            r={radius}
            stroke={`url(#${id})`}
            strokeWidth={13}
            fill="none"
            strokeLinecap="round"
            strokeDasharray={[circumference, circumference]}
            strokeDashoffset={circumference * (1 - progress)}
            rotation={-90}
            origin="100, 100"
          />
        ) : null}
      </Svg>
      <View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          { alignItems: 'center', justifyContent: 'center', gap: 1, paddingHorizontal: size * 0.14 },
        ]}
      >
        <Icon name="flame-outline" color={colors.accent} size={Math.min(24, size * 0.145)} />
        <Label
          muted
          numberOfLines={1}
          maxFontSizeMultiplier={1.1}
          style={{ fontSize: size < 132 ? 10 : 12, lineHeight: 16 }}
        >
          {incomplete ? 'Poznati zbir' : showPercentage && goal ? 'Uneto · ' + number(value * 100 / goal) + '%' : 'Uneto'}
        </Label>
        <Label
          numberOfLines={1}
          adjustsFontSizeToFit
          maxFontSizeMultiplier={1.2}
          style={[typography.metric, { fontSize: valueSize, lineHeight: valueSize * 1.2 }]}
        >
          {number(value)}
        </Label>
        <Label
          muted
          numberOfLines={1}
          adjustsFontSizeToFit
          maxFontSizeMultiplier={1.15}
          style={{ fontSize: Math.min(12, size * 0.079), lineHeight: 16 }}
        >
          {goal === null ? 'kcal' : `od ${number(goal)} kcal`}
        </Label>
      </View>
    </View>
  );
}

type Sample = { day: string; value: number };
export function Sparkline({ rows, expanded = false }: { rows: WeightEntry[]; expanded?: boolean }) {
  return (
    <Trend
      samples={rows.map((r) => ({ day: r.local_date, value: r.weight_kg }))}
      unit="kg"
      title="Jutarnji trend"
      expanded={expanded}
    />
  );
}
export function Trend({
  samples,
  unit,
  title,
  expanded = true,
  onPoint,
  hint,
}: {
  onPoint?: (day: string) => void;
  hint?: string;
  samples: Sample[];
  unit: string;
  title: string;
  expanded?: boolean;
}) {
  const { colors } = useApp();
  const id = usePaintId();
  const [selection, select] = useState<string>();
  const [width, setWidth] = useState(0);
  const reveal = useTransition(1, timing.data, 0);
  const height = expanded ? 124 : 74;
  const w = width || (expanded ? 300 : 160);
  if (samples.length < 2)
    return (
      <View style={{ flexGrow: 1, minWidth: 0, justifyContent: 'center' }}>
        <Label muted style={{ fontSize: 12, lineHeight: 17 }}>
          {unit === 'kg'
            ? 'Nedovoljno jutarnjih merenja'
            : 'Za trend su potrebna bar dva dana sa potpunim unosima.'}
        </Label>
      </View>
    );
  const values = samples.map((row) => row.value);
  const low = Math.min(...values);
  const high = Math.max(...values);
  const start = Date.parse(samples[0].day);
  const span = Date.parse(samples.at(-1)!.day) - start;
  const points = samples.map(({ day, value }) => ({
    day,
    value,
    x: 8 + ((Date.parse(day) - start) / (span || 1)) * (w - 16),
    y: high === low ? height / 2 : 12 + ((high - value) / (high - low)) * (height - 30),
  }));
  // Horizontal tangents stay within the measured interval even on sparse days.
  const path = points
    .map(({ x, y }, i) => {
      if (!i) return `M ${x} ${y}`;
      const prev = points[i - 1];
      const bend = (x - prev.x) * 0.38;
      return `C ${prev.x + bend} ${prev.y}, ${x - bend} ${y}, ${x} ${y}`;
    })
    .join(' ');
  const focus = points.find((p) => p.day === selection) ?? points.at(-1)!;
  const showYear = samples[0].day.slice(0, 4) !== samples.at(-1)!.day.slice(0, 4);
  const date = (day: string) =>
    day.slice(5).split('-').reverse().join('.') + '.' + (showYear ? day.slice(2, 4) + '.' : '');
  return (
    <Animated.View
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={{ minWidth: 0, opacity: reveal.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] }) }}
    >
      {expanded ? (
        <View
          style={{
            alignSelf: 'flex-start',
            marginLeft: Math.max(0, Math.min(w - 120, focus.x - 60)),
            paddingVertical: 5,
            paddingHorizontal: 10,
            backgroundColor: colors.elevated,
            boxShadow: colors.smallShadow,
            borderRadius: 14,
          }}
        >
          <Label style={[typography.caption, { color: colors.accent }]}>
            {date(focus.day)} ·{' '}
            {unit === 'mg' || unit === 'µg'
              ? microNumber(focus.value)
              : number(focus.value, unit === 'ml' ? 0 : 1)}{' '}
            {unit}
          </Label>
        </View>
      ) : null}
      <Pressable
        accessibilityLabel={`${title}, ${samples.length} merenja`}
        accessibilityHint={hint}
        disabled={!expanded}
        accessibilityRole={expanded ? 'button' : 'image'}
        onPress={(event) => {
          // RN Web delivers a MouseEvent on click, native uses locationX.
          const touch = event.nativeEvent;
          const x = 'offsetX' in touch && typeof touch.offsetX === 'number' ? touch.offsetX : touch.locationX;
          const nearest = Number.isFinite(x)
            ? points.reduce((a, b) => (Math.abs(x - a.x) < Math.abs(x - b.x) ? a : b))
            : points[(points.indexOf(focus) + 1) % points.length];
          select(nearest.day);
          onPoint?.(nearest.day);
        }}
      >
        <View pointerEvents="none">
          <Svg width="100%" height={height} viewBox={`0 0 ${w} ${height}`}>
            <Defs>
              <LinearGradient id={id} x1="0%" y1="0%" x2="0%" y2="100%">
                <Stop offset="0" stopColor={colors.blue} stopOpacity={0.32} />
                <Stop offset="1" stopColor={colors.purple} stopOpacity={0.01} />
              </LinearGradient>
              <LinearGradient id={id + 'line'} x1="0%" y1="0%" x2="100%" y2="0%">
                <Stop offset="0" stopColor={colors.blue} />
                <Stop offset="1" stopColor={colors.purple} />
              </LinearGradient>
            </Defs>
            {expanded &&
              [12, height / 2, height - 18].map((y) => (
                <Path key={y} d={`M8 ${y} H${w - 8}`} stroke={colors.border} strokeDasharray="3 6" />
              ))}
            <Path d={`${path} L ${w - 8} ${height} L 8 ${height} Z`} fill={`url(#${id})`} />
            <Path
              d={path}
              stroke={high === low ? colors.blue : `url(#${id}line)`}
              strokeWidth={2.7}
              fill="none"
              strokeLinecap="round"
            />
            {points.map((p) => (
              <Circle
                key={p.day}
                cx={p.x}
                cy={p.y}
                r={p === focus ? 4.5 : 2.5}
                fill={p === focus ? colors.purple : colors.surface}
                stroke={p === focus ? colors.elevated : colors.blue}
                strokeWidth={1.6}
              />
            ))}
          </Svg>
        </View>
      </Pressable>
      {expanded ? (
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Label muted style={typography.caption}>
            {date(samples[0].day)}
          </Label>
          <Label muted style={typography.caption}>
            {date(samples.at(-1)!.day)}
          </Label>
        </View>
      ) : null}
    </Animated.View>
  );
}

/** A single molded drop for the dedicated hydration summary. */
export function WaterDrop() {
  const { colors } = useApp();
  const id = usePaintId();
  return (
    <View pointerEvents="none" style={{ width: 52, height: 60 }}>
      <Svg width={52} height={60} viewBox="0 0 56 66">
        <Defs>
          <RadialGradient id={id} cx="32%" cy="29%" r="80%">
            <Stop offset={0} stopColor="#D9F3FF" />
            <Stop offset={0.54} stopColor={colors.ocean[1]} />
            <Stop offset={0.88} stopColor={colors.ocean[0]} />
            <Stop offset={1} stopColor={colors.purple} />
          </RadialGradient>
        </Defs>
        <Path d="M28 3 C25 11 6 28 6 41 A22 22 0 1 0 50 41 C50 28 31 11 28 3Z" fill={`url(#${id})`} />
        <Path
          d="M15 40 Q15 35 21 27"
          stroke={colors.white}
          strokeOpacity={0.78}
          strokeWidth={4}
          fill="none"
          strokeLinecap="round"
        />
        <Path
          d="M27 57 Q38 57 43 46"
          stroke={colors.white}
          strokeOpacity={0.38}
          strokeWidth={2}
          fill="none"
          strokeLinecap="round"
        />
      </Svg>
    </View>
  );
}
