import { feedback, useTransition } from '../theme/motion';
import { radius, typography } from '../theme/tokens';

import React, { useState } from 'react';
import { Animated, Pressable, View, type TextInputProps } from 'react-native';
import { PointInput } from './PointInput';
import { router } from 'expo-router';
import { useApp } from '../state/AppProvider';
import { type IconName, Button, Card, Icon, DemoNote, IconButton, Label, styles } from './ui';
import { localDate, shiftDay } from '../domain/summary';
import { validCalendarDay, validDay } from '../domain/journal';

export function Field({
  label,
  suffix,
  caption,
  ...props
}: TextInputProps & { label: string; suffix?: string; caption?: string; decimalPoint?: boolean }) {
  const { colors, busy } = useApp();
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: 7, flexGrow: 1, minWidth: 0 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
        <Label style={[typography.caption, { flexShrink: 1, color: focused ? colors.accent : colors.text }]}>
          {label}
        </Label>
        {caption ? (
          <Label style={typography.caption} muted>
            {caption}
          </Label>
        ) : null}
      </View>
      <View>
        <PointInput
          {...props}
          editable={!busy && props.editable !== false}
          accessibilityLabel={label}
          onFocus={(e) => {
            setFocused(true);
            props.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            props.onBlur?.(e);
          }}
          placeholderTextColor={colors.muted}
          selectionColor={colors.accent}
          style={[
            {
              minHeight: props.multiline ? 84 : 49,
              borderWidth: 1.25,
              borderColor: focused ? colors.accent : 'transparent',
              borderRadius: radius.control,
              backgroundColor: focused ? colors.focus : colors.subtle,
              color: colors.text,
              padding: 14,
              paddingRight: suffix ? 42 : 14,
              fontSize: 16,
              outlineWidth: 0,
              textAlignVertical: props.multiline ? 'top' : 'center',
            },
            props.style,
          ]}
        />
        {suffix ? (
          <View
            pointerEvents="none"
            style={{ position: 'absolute', top: 0, right: 15, bottom: 0, justifyContent: 'center' }}
          >
            <Label muted>{suffix}</Label>
          </View>
        ) : null}
      </View>
    </View>
  );
}
export function Choice<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: string; icon?: IconName }[];
  onChange: (value: T) => void;
}) {
  const { colors, busy } = useApp();
  const [width, setWidth] = useState(0);
  const index = options.findIndex((option) => value === option.value);
  const cell = Math.max(0, width - 8) / options.length;
  const left = useTransition(index * cell);
  return (
    <View
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      style={{
        flexDirection: 'row',
        padding: 4,
        overflow: 'hidden',
        borderRadius: radius.inset,
        backgroundColor: colors.subtle,
      }}
    >
      {index >= 0 && width > 8 ? (
        <Animated.View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: 4,
            bottom: 4,
            left: 4,
            width: cell,
            borderRadius: radius.control,
            backgroundColor: colors.elevated,
            boxShadow: colors.smallShadow,
            transform: [{ translateX: left }],
          }}
        />
      ) : null}
      {options.map((option) => (
        <Pressable
          key={option.value}
          accessibilityRole="button"
          accessibilityLabel={option.label}
          aria-pressed={value === option.value}
          accessibilityState={{ selected: value === option.value, disabled: busy }}
          disabled={busy}
          onPress={() => {
            feedback();
            onChange(option.value);
          }}
          style={{
            flex: 1,
            minHeight: 44,
            justifyContent: 'center',
            alignItems: 'center',
            gap: 5,
            paddingVertical: 8,
            paddingHorizontal: 3,
          }}
        >
          {option.icon ? (
            <Icon
              name={option.icon}
              color={value === option.value ? colors.accent : colors.muted}
              size={21}
            />
          ) : null}
          <Label
            style={[
              typography.caption,
              {
                textAlign: 'center',
                color: value === option.value ? colors.accent : colors.muted,
                fontWeight: value === option.value ? '600' : '400',
              },
            ]}
          >
            {option.label}
          </Label>
        </Pressable>
      ))}
    </View>
  );
}
export function DayPicker({
  day,
  onChange,
  future = false,
}: {
  day: string;
  future?: boolean;
  onChange: (day: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [input, setInput] = useState(day);
  const [error, setError] = useState('');
  return (
    <View style={{ gap: 10 }}>
      <View style={[styles.row, { justifyContent: 'space-between' }]}>
        <IconButton
          icon="chevron-back"
          label="Prethodni dan"
          onPress={() => {
            if (day > '1900-01-01') onChange(shiftDay(day, -1));
          }}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Izaberi datum, ${day}`}
          onPress={() => {
            setInput(day);
            setError('');
            setEditing(!editing);
          }}
          style={{ flex: 1, minHeight: 44, justifyContent: 'center' }}
        >
          <Label style={{ textAlign: 'center', fontWeight: '600' }}>
            {day === localDate() ? 'Danas' : day.split('-').reverse().join('.')} ·{' '}
            {day === localDate() ? day.split('-').reverse().join('.') : future ? 'Plan' : 'Dnevnik'}
          </Label>
        </Pressable>
        <IconButton
          icon="chevron-forward"
          label="Sledeći dan"
          onPress={() => {
            if (day < (future ? '9998-12-31' : localDate())) onChange(shiftDay(day, 1));
          }}
        />
      </View>
      {editing ? (
        <Card>
          <Field
            label="Datum (GGGG-MM-DD)"
            value={input}
            onChangeText={setInput}
            maxLength={10}
            autoCapitalize="none"
          />
          {error ? <Label accessibilityRole="alert">{error}</Label> : null}
          <Button
            compact
            title="Prikaži dan"
            onPress={() => {
              if (future ? validCalendarDay(input) && input <= '9998-12-31' : validDay(input)) {
                onChange(input);
                setEditing(false);
              } else setError(future ? 'Unesi važeći datum.' : 'Unesi važeći datum do danas.');
            }}
          />
        </Card>
      ) : null}
    </View>
  );
}
export function ModeNotice() {
  const { mode, setMode, busy } = useApp();
  const [error, setError] = useState('');
  return mode === 'demo' ? (
    <Card>
      <DemoNote />
      <Label muted style={typography.caption}>
        Tvoji unosi se čuvaju odvojeno od primera.
      </Label>
      {error ? <Label accessibilityRole="alert">{error}</Label> : null}
      <Button
        compact
        title="Otvori moj dnevnik"
        disabled={busy}
        onPress={() => {
          void setMode('personal').catch(() => setError('Dnevnik nije otvoren. Pokušaj ponovo.'));
        }}
      />
    </Card>
  ) : (
    <Label muted style={{ fontSize: 12 }}>
      MOJI PODACI · sačuvano na ovom uređaju
    </Label>
  );
}
export function goBack() {
  if (router.canGoBack()) router.back();
  else router.replace('/nutrition');
}
