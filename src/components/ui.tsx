import { Atmosphere } from './Atmosphere';
import { radius, space, timing, typography } from '../theme/tokens';
import { usePress, useTransition, feedback } from '../theme/motion';
import React from 'react';
import {
  Animated,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewProps,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { useApp } from '../state/AppProvider';
import { AIOrb } from './AIOrb';
import { PointKeyboardScope } from './PointInput';

import { Icon, Label, type IconName } from './atoms';
export { Icon, Label, type IconName } from './atoms';
export function Card({ style, children, hero, ...props }: ViewProps & { hero?: boolean }) {
  const { colors } = useApp();
  return (
    <View {...props} style={[styles.card, { backgroundColor: colors.surface, boxShadow: colors.shadow }, style]}>
      <LinearGradient
        pointerEvents="none"
        colors={hero ? colors.hero : colors.sheen}
        start={{ x: 0, y: 0 }}
        end={{ x: 0.86, y: 1 }}
        style={[
          StyleSheet.absoluteFill,
          {
            borderRadius: StyleSheet.flatten(style)?.borderRadius ?? radius.card,
            borderWidth: 1,
            borderColor: colors.rim,
          },
        ]}
      />
      {children}
    </View>
  );
}
export function Notice({ children, success = false }: React.PropsWithChildren<{ success?: boolean }>) {
  const { colors } = useApp();
  return (
    <View style={[styles.row, { padding: 12, borderRadius: radius.control, backgroundColor: colors.surface }]}>
      <Icon
        name={success ? 'checkmark-circle-outline' : 'alert-circle-outline'}
        color={success ? colors.positive : colors.warning}
      />
      <Label
        accessibilityRole="alert"
        style={{ flex: 1, fontSize: 13, lineHeight: 18, color: success ? colors.positive : colors.warning }}
      >
        {children}
      </Label>
    </View>
  );
}
export function Screen({
  children,
  footer,
  contentStyle,
  standalone = false,
  keyboard = false,
}: React.PropsWithChildren<{
  footer?: React.ReactNode;
  contentStyle?: StyleProp<ViewStyle>;
  standalone?: boolean;
  keyboard?: boolean;
}>) {
  const { error } = useApp();
  const entry = useTransition(1, timing.appear, 0);
  return (
    <SafeAreaView
      edges={standalone ? ['top', 'left', 'right', 'bottom'] : ['top', 'left', 'right']}
      style={{ flex: 1 }}
    >
      <Atmosphere />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        enabled={keyboard}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <PointKeyboardScope>
          <Animated.ScrollView
            testID="screen-scroll"
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            style={{
              flex: 1,
              minHeight: 0,
              opacity: entry.interpolate({ inputRange: [0, 1], outputRange: [0.75, 1] }),
              transform: [{ translateY: entry.interpolate({ inputRange: [0, 1], outputRange: [6, 0] }) }],
            }}
            contentContainerStyle={[styles.page, contentStyle]}
            contentInsetAdjustmentBehavior="never"
            automaticallyAdjustContentInsets={false}
            showsVerticalScrollIndicator={false}
          >
            {error ? <Notice>{error}</Notice> : null}
            {children}
          </Animated.ScrollView>
          {/* The tab bar owns the bottom safe inset. This sibling reserves its own height,
          so the scroll viewport ends above the action instead of beneath an overlay. */}
          <View
            testID="screen-footer"
            style={{
              flexShrink: 0,
              width: '100%',
              maxWidth: 540,
              alignSelf: 'center',
              paddingHorizontal: 20,
              paddingTop: 6,
              paddingBottom: 10,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 10,
            }}
          >
            <View style={{ flex: 1, minWidth: 0 }}>{footer}</View>
            <AIOrb />
          </View>
        </PointKeyboardScope>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
export function PageHeading({ eyebrow, title, subtitle }: { eyebrow: string; title: string; subtitle: string }) {
  const {colors}=useApp();
  return (
    <View style={{ gap: 5 }}>
      <Label style={[styles.eyebrow,{color:colors.accent}]}>
        {eyebrow}
      </Label>
      <Label accessibilityRole="header" style={styles.heading}>
        {title}
      </Label>
      {subtitle ? <Label muted style={typography.caption}>{subtitle}</Label> : null}
    </View>
  );
}
export function Button({
  title,
  icon,
  onPress,
  secondary,
  disabled,
  compact,
}: {
  title: string;
  icon?: IconName;
  onPress: () => void;
  secondary?: boolean;
  disabled?: boolean;
  compact?: boolean;
}) {
  const { colors } = useApp();
  const press = usePress();
  return (
    <Pressable
      {...press.events}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled }}
      onPress={() => {
        if (!secondary) feedback();
        onPress();
      }}
      disabled={disabled}
    >
      <Animated.View
        style={[
          press.style,
          {
            borderRadius: radius.control,
            boxShadow: disabled ? undefined : secondary ? colors.smallShadow : colors.actionShadow,
            opacity: disabled ? 0.55 : 1,
          },
        ]}
      >
        <LinearGradient
          colors={secondary ? colors.sheen : colors.primary}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0.6 }}
          style={[styles.button, compact && { minHeight: 48, paddingVertical: 10, paddingHorizontal: 12 }]}
        >
          {icon ? <Icon name={icon} color={secondary ? colors.accent : colors.white} size={20} /> : null}
          <Label
            style={[
              typography.title,
              {
                color: secondary ? colors.text : colors.white,
                fontSize: compact ? 15 : 16,
                flexShrink: 1,
                textAlign: 'center',
              },
            ]}
          >
            {title}
          </Label>
        </LinearGradient>
      </Animated.View>
    </Pressable>
  );
}
export function IconButton({
  icon,
  label,
  onPress,
  disabled = false,
  filled = false,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  filled?: boolean;
}) {
  const { colors } = useApp();
  const press = usePress();
  return (
    <Pressable
      {...press.events}
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      accessibilityState={{ disabled }}
      onPress={onPress}
    >
      <Animated.View
        style={[press.style, { borderRadius: 23, boxShadow: colors.smallShadow, opacity: disabled ? 0.5 : 1 }]}
      >
        <LinearGradient
          colors={filled ? colors.primary : [colors.elevated, colors.surface]}
          style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' }}
        >
          <Icon name={icon} color={filled ? colors.white : colors.accent} />
        </LinearGradient>
      </Animated.View>
    </Pressable>
  );
}
export function BackLink({
  title,
  onPress,
  disabled,
}: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  const { colors } = useApp();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        { minHeight: 44, alignSelf: 'flex-start', gap: 4, opacity: pressed || disabled ? 0.6 : 1 },
      ]}
    >
      <Icon name="chevron-back" size={20} />
      <Label style={{ color: colors.accent, fontWeight: '500' }}>{title}</Label>
    </Pressable>
  );
}
export function DemoNote() {
  const { colors } = useApp();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
      <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.purple }} />
      <Label muted style={{ fontSize: 11, lineHeight: 16 }}>
        DEMO PRIKAZ · izmišljeni podaci i ciljevi
      </Label>
    </View>
  );
}
export const styles = StyleSheet.create({
  page: {
    width: '100%',
    maxWidth: 540,
    alignSelf: 'center',
    paddingHorizontal: space.page,
    paddingTop: space.gutter,
    paddingBottom: space.lg,
    gap: space.gutter,
  },
  card: { borderRadius: radius.card, padding: space.page, gap: space.gutter },
  heading: typography.heading,
  eyebrow: typography.eyebrow,
  button: {
    minHeight: 52,
    paddingVertical: 14,
    paddingHorizontal: 18,
    borderRadius: radius.control,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 9,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: typography.title,
  section: typography.section,
  metric: typography.metric,
});
