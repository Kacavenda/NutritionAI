import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { BlurView } from 'expo-blur';
import { useReducedMotion, feedback } from '../../src/theme/motion';
import { radius } from '../../src/theme/tokens';
import React from 'react';

import { Tabs } from 'expo-router/js-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../../src/state/AppProvider';
import { Icon, Label, type IconName } from '../../src/components/ui';
export default function TabsLayout() {
  const reduced = useReducedMotion();
  const { colors, dark } = useApp();
  const insets = useSafeAreaInsets();
  const { width, fontScale } = useWindowDimensions();
  const small = width < 380;
  const labelFontSize = Math.min(11, ((width - insets.left - insets.right - 24) / 5 - 3) / 5.9);
  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <Tabs
        screenListeners={{ tabPress: feedback }}
        screenOptions={{
          headerShown: false,
          animation: reduced ? 'none' : 'fade',
          tabBarActiveTintColor: colors.accent,
          tabBarInactiveTintColor: colors.muted,
          tabBarBackground: () => (
            <View style={[StyleSheet.absoluteFill, { borderRadius: radius.dock, overflow: 'hidden' }]}>
              <BlurView intensity={26} tint={dark ? 'dark' : 'light'} style={StyleSheet.absoluteFill} />
              <View
                style={[
                  StyleSheet.absoluteFill,
                  {
                    backgroundColor: colors.glass,
                    borderRadius: radius.dock,
                    borderColor: colors.rim,
                    borderWidth: 1,
                  },
                ]}
              />
            </View>
          ),
          tabBarStyle: {
            borderTopWidth: 0,
            borderRadius: radius.dock,
            marginHorizontal: 0,
            marginBottom: Math.max(insets.bottom, 10),
            marginTop: 2,
            alignSelf: 'center',
            width: small ? '95%' : '93.5%',
            maxWidth: 508,
            boxShadow: colors.dockShadow,
            height: 68,
            paddingBottom: 7,
            paddingTop: 7,
          },
          tabBarLabelPosition: 'below-icon',
          tabBarItemStyle: { minWidth: 0, paddingHorizontal: 0, paddingVertical: 0 },
          tabBarIconStyle: { width: 24, height: 24, flexShrink: 0 },
          sceneStyle: { backgroundColor: colors.background },
        }}
      >
        {(
          [
            { name: 'index', title: 'Početna', icon: 'home-outline' },
            { name: 'nutrition', title: 'Ishrana', icon: 'restaurant-outline' },
            { name: 'ai', title: 'AI', icon: 'chatbubble-ellipses-outline' },
            { name: 'weight', title: 'Kilaža', icon: 'analytics-outline' },
            { name: 'settings', title: 'Podešavanja', icon: 'settings-outline' },
          ] as { name: string; title: string; icon: IconName }[]
        ).map((tab) => (
          <Tabs.Screen
            key={tab.name}
            name={tab.name}
            options={{
              title: tab.title,
              tabBarAccessibilityLabel: tab.title,
              tabBarLabel: ({ color, focused }) => (
                <Label
                  testID={`tab-label-${tab.name}`}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.8}
                  maxFontSizeMultiplier={1.2}
                  style={{
                    color,
                    fontSize: labelFontSize,
                    lineHeight: 14,
                    fontWeight: focused ? '600' : '500',
                    marginTop: 3,
                    textAlign: 'center',
                    maxWidth: '100%',
                    flexShrink: 0,
                  }}
                >
                  {tab.name === 'settings' && (small || fontScale > 1.05) ? 'Opcije' : tab.title}
                </Label>
              ),
              tabBarIcon: ({ color, focused }) => (
                <View
                  style={{
                    width: 44,
                    height: 29,
                    borderRadius: 15,
                    backgroundColor: focused ? colors.focus : 'transparent',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Icon name={tab.icon} color={color} size={21} />
                </View>
              ),
            }}
          />
        ))}
      </Tabs>
    </View>
  );
}
