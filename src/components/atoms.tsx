import { typography } from '../theme/tokens';
import React from 'react';
import { Text, type TextProps } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useApp } from '../state/AppProvider';
export type IconName = React.ComponentProps<typeof Ionicons>['name'];
export function Label({ muted, style, ...props }: TextProps & { muted?: boolean }) {
  const { colors } = useApp();
  return <Text {...props} style={[{ ...typography.body, color: muted ? colors.muted : colors.text }, style]} />;
}
export function Icon({ name, color, size = 22 }: { name: IconName; color?: React.ComponentProps<typeof Ionicons>['color']; size?: number }) {
  const { colors } = useApp();
  return <Ionicons name={name} size={size} color={color ?? colors.accent} accessible={false} aria-hidden />;
}
