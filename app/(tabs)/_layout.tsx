import React, { useEffect } from 'react';
import { Platform, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { BlurView } from 'expo-blur';
import { Tabs, type BottomTabBarProps } from 'expo-router/js-tabs';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { feedback, useReducedMotion } from '../../src/theme/motion';
import { radius } from '../../src/theme/tokens';
import { useApp } from '../../src/state/AppProvider';
import { Icon, Label, type IconName } from '../../src/components/ui';

const tabs = [
  { name: 'index', title: 'Početna', icon: 'home-outline', labelWidth: 58 },
  { name: 'nutrition', title: 'Ishrana', icon: 'restaurant-outline', labelWidth: 55 },
  { name: 'training', title: 'Trening', icon: 'barbell-outline', labelWidth: 56 },
  { name: 'ai', title: 'AI', icon: 'chatbubble-ellipses-outline', labelWidth: 18 },
  { name: 'weight', title: 'Napredak', icon: 'trending-up-outline', labelWidth: 73 },
  { name: 'settings', title: 'Opcije', icon: 'settings-outline', labelWidth: 49 },
] as const satisfies readonly { name: string; title: string; icon: IconName; labelWidth: number }[];

type DockItemProps = {
  tab: (typeof tabs)[number];
  selected: boolean;
  width: number;
  onPress: () => void;
  onLongPress: () => void;
};

function DockItem({ tab, selected, width, onPress, onLongPress }: DockItemProps) {
  const { colors } = useApp();
  const reduced = useReducedMotion();
  const progress = useSharedValue(selected ? 1 : 0);
  useEffect(() => {
    const target = selected ? 1 : 0;
    progress.value = reduced
      ? target
      : withTiming(target, {
          duration: 260,
          easing: Easing.bezier(0.22, 0.72, 0.24, 1),
        });
  }, [progress, reduced, selected]);

  // Each inactive destination keeps at least 44 pt, including on a 320 pt screen.
  const compact = width < 340;
  const icon = compact ? 19 : 23;
  const gap = compact ? 4 : 7;
  const activeWidth = Math.min(
    width - 44 * (tabs.length - 1),
    tab.name === 'ai' ? 82 : tab.name === 'weight' ? 130 : 116,
  );
  const fontSize = compact ? (tab.name === 'weight' ? 11.5 : 13) : 16;
  const textWidth = Math.min(
    Math.ceil((tab.labelWidth * fontSize) / 16),
    activeWidth - icon - gap - (compact ? 7 : 19),
  );
  const extra = activeWidth - (width - activeWidth) / (tabs.length - 1);

  // Flex divides the remaining width evenly as the selection expands and collapses.
  const slot = useAnimatedStyle(() => ({ width: extra * progress.value }));
  const pill = useAnimatedStyle(() => ({ opacity: progress.value }));
  const caption = useAnimatedStyle(() => ({
    width: (textWidth + gap) * progress.value,
    opacity: Math.max(0, (progress.value - 0.55) / 0.45),
    transform: [{ translateX: (1 - progress.value) * -4 }],
  }));

  return (
    <Animated.View style={[styles.slot, slot]}>
      <Pressable
        role={Platform.OS === 'ios' ? 'button' : 'tab'}
        aria-selected={selected}
        accessibilityLabel={tab.name === 'settings' ? 'Podešavanja' : tab.title}
        testID={`tab-${tab.name}`}
        onPress={onPress}
        onLongPress={onLongPress}
        style={({ pressed }) => [styles.button, { opacity: pressed ? 0.76 : 1 }]}
      >
        <Animated.View pointerEvents="none" style={[styles.pill, { backgroundColor: colors.focus }, pill]} />
        <Icon name={tab.icon} size={icon} color={selected ? colors.accent : colors.muted} />
        <Animated.View style={[styles.caption, caption]} pointerEvents="none">
          <Label
            testID={`tab-label-${tab.name}`}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.8}
            maxFontSizeMultiplier={1}
            style={{
              position: 'absolute',
              left: gap,
              width: textWidth,
              color: colors.accent,
              fontWeight: '600',
              fontSize,
              letterSpacing: -0.25,
              lineHeight: 22,
            }}
          >
            {tab.title}
          </Label>
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}

function Dock({ state, emitter, navigateToTab, insets }: BottomTabBarProps) {
  const { colors, dark } = useApp();
  const { width } = useWindowDimensions();
  const available = width - insets.left - insets.right;
  const dockWidth = Math.min(
    508,
    Math.max(available * (available < 380 ? 0.95 : 0.935), Math.min(312, available - 8)),
  );
  const padding = dockWidth < 350 ? 4 : 8;
  return (
    <View style={{ paddingLeft: insets.left, paddingRight: insets.right }}>
      <View
        role="tablist"
        style={[
          styles.dock,
          {
            width: dockWidth,
            paddingHorizontal: padding,
            marginBottom: Math.max(insets.bottom, 10),
            boxShadow: colors.dockShadow,
          },
        ]}
      >
        <View pointerEvents="none" style={styles.background}>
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
        {state.routes.map((route, index) => {
          const tab = tabs.find((item) => item.name === route.name);
          if (!tab) return null;
          const selected = index === state.index;
          return (
            <DockItem
              key={tab.name}
              tab={tab}
              width={dockWidth - padding * 2}
              selected={selected}
              onPress={() => {
                const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                if (!selected && !event.defaultPrevented) navigateToTab(route.key);
              }}
              onLongPress={() => emitter.emit({ type: 'tabLongPress', target: route.key })}
            />
          );
        })}
      </View>
    </View>
  );
}

export default function TabsLayout() {
  const reduced = useReducedMotion();
  const { colors } = useApp();
  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <Tabs
        tabBar={(props) => <Dock {...props} />}
        screenListeners={{ tabPress: feedback }}
        screenOptions={{
          headerShown: false,
          animation: reduced ? 'none' : 'fade',
          sceneStyle: { backgroundColor: colors.background },
        }}
      >
        {tabs.map((tab) => (
          <Tabs.Screen key={tab.name} name={tab.name} options={{ title: tab.title, lazy: tab.name !== 'training' }} />
        ))}
      </Tabs>
    </View>
  );
}

const styles = StyleSheet.create({
  dock: {
    flexDirection: 'row',
    height: 68,
    alignSelf: 'center',
    alignItems: 'center',
    marginTop: 2,
    borderRadius: radius.dock,
  },
  background: { ...StyleSheet.absoluteFill, borderRadius: radius.dock, overflow: 'hidden' },
  slot: { flexGrow: 1, flexShrink: 0, height: 56 },
  button: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  pill: { position: 'absolute', left: 1, right: 1, top: 6, bottom: 6, borderRadius: 22 },
  caption: { overflow: 'hidden', height: 22 },
});
