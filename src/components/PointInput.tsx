import React, { createContext, useContext, useLayoutEffect, useRef, useState } from 'react';
import { Platform, Pressable, TextInput, View, type TextInputProps } from 'react-native';
import { useApp } from '../state/AppProvider';
import { Label } from './atoms';
import { insertPoint, point } from '../domain/decimalInput';

type PointTarget = { add: () => void; done: () => void };
type SetPointTarget = React.Dispatch<React.SetStateAction<PointTarget | null>>;
const PointContext = createContext<SetPointTarget | null>(null);

// Keep the keyboard controls in normal screen layout. An inline native accessory
// can draw its full screen width over the other fields in a set on iOS.
export function PointKeyboardScope({ children }: React.PropsWithChildren) {
  const [active, setActive] = useState<PointTarget | null>(null);
  const { colors } = useApp();
  return (
    <PointContext.Provider value={setActive}>
      {children}
      {active ? (
        <View
          testID="decimal-toolbar"
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingHorizontal: 12,
            paddingVertical: 4,
            backgroundColor: colors.surface,
          }}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Decimalna tačka"
            onPress={active.add}
            style={{
              backgroundColor: colors.elevated,
              borderRadius: 10,
              minWidth: 84,
              height: 44,
              justifyContent: 'center',
              alignItems: 'center',
            }}
          >
            <Label style={{ fontSize: 30, lineHeight: 31, fontWeight: '700', marginTop: -10 }}>.</Label>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Gotovo"
            onPress={active.done}
            style={{ paddingHorizontal: 12, minHeight: 44, justifyContent: 'center' }}
          >
            <Label style={{ color: colors.accent, fontWeight: '600' }}>Gotovo</Label>
          </Pressable>
        </View>
      ) : null}
    </PointContext.Provider>
  );
}

export function PointInput({ decimalPoint, ...props }: TextInputProps & { decimalPoint?: boolean }) {
  const setActive = useContext(PointContext);
  if (!decimalPoint) return <TextInput {...props} />;
  const value = point(props.value ?? '');
  const change = (s: string) => props.onChangeText?.(point(s));
  // The iOS decimal pad uses the device locale. Supply a literal point alongside the digits.
  if (Platform.OS === 'ios' && setActive)
    return <IOSPointInput {...props} value={value} onChangeText={change} setActive={setActive} />;
  return <TextInput {...props} keyboardType="decimal-pad" value={value} onChangeText={change} />;
}

function IOSPointInput({
  setActive,
  value = '',
  onChangeText,
  maxLength,
  editable,
  ...props
}: TextInputProps & { setActive: SetPointTarget }) {
  const input = useRef<React.ElementRef<typeof TextInput>>(null);
  const selection = useRef<{ start: number; end: number } | null>(null);
  const [focused, setFocused] = useState(false);
  const latest = useRef({ value, maxLength, onChangeText });

  useLayoutEffect(() => {
    latest.current = { value, maxLength, onChangeText };
  }, [value, maxLength, onChangeText]);

  useLayoutEffect(() => {
    if (!focused || editable === false) return;
    const target = {
      add() {
        if (!input.current?.isFocused()) return;
        const { value, maxLength, onChangeText } = latest.current;
        const { start, end } = selection.current ?? { start: value.length, end: value.length };
        const next = insertPoint(value, start, end, maxLength);
        if (!next) return;
        onChangeText?.(next.value);
        selection.current = { start: next.cursor, end: next.cursor };
        requestAnimationFrame(() => {
          if (input.current?.isFocused()) input.current.setSelection(next.cursor, next.cursor);
        });
      },
      done: () => input.current?.blur(),
    };
    setActive(target);
    // A second field may have taken focus before this one blurs or unmounts.
    return () => setActive((current) => (current === target ? null : current));
  }, [focused, editable, setActive]);

  return (
    <TextInput
      {...props}
      ref={input}
      value={value}
      maxLength={maxLength}
      editable={editable}
      onChangeText={onChangeText}
      keyboardType="number-pad"
      onFocus={(e) => {
        setFocused(true);
        props.onFocus?.(e);
      }}
      onBlur={(e) => {
        setFocused(false);
        selection.current = null;
        props.onBlur?.(e);
      }}
      onSelectionChange={(e) => {
        selection.current = e.nativeEvent.selection;
        props.onSelectionChange?.(e);
      }}
    />
  );
}
