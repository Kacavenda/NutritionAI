import React from 'react';
import { useWindowDimensions } from 'react-native';
import { Tabs } from 'expo-router/js-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../../src/state/AppProvider';
import { Icon, Label, type IconName } from '../../src/components/ui';
export default function TabsLayout() {
  const { colors } = useApp(); const insets = useSafeAreaInsets();
  const { width, fontScale } = useWindowDimensions();
  const bottomPadding = Math.max(insets.bottom, 8);
  const labelScale = Math.min(fontScale, 1.2);
  const labelFontSize = Math.min(10, ((width - insets.left - insets.right) / 5 - 10) / 5.8);
  return <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: colors.accent, tabBarInactiveTintColor: colors.muted,
    tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border, height: 48 + 14 * labelScale + bottomPadding, paddingBottom: bottomPadding, paddingTop: 5 },
    tabBarLabelPosition: 'below-icon', tabBarItemStyle: { minWidth: 0, paddingHorizontal: 0, paddingVertical: 0 },
    tabBarIconStyle: { width: 24, height: 24, flexShrink: 0 },
    sceneStyle: { backgroundColor: colors.background } }}>
    {([{ name: 'index', title: 'Početna', icon: 'home-outline' }, { name: 'nutrition', title: 'Ishrana', icon: 'restaurant-outline' }, { name: 'ai', title: 'AI', icon: 'chatbubble-ellipses-outline' }, { name: 'weight', title: 'Kilaža', icon: 'analytics-outline' }, { name: 'settings', title: 'Podešavanja', icon: 'settings-outline' }] as { name: string; title: string; icon: IconName }[]).map((tab) =>
      <Tabs.Screen key={tab.name} name={tab.name} options={{ title: tab.title, tabBarAccessibilityLabel: tab.title,
        tabBarLabel: ({ color }) => <Label testID={`tab-label-${tab.name}`} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} maxFontSizeMultiplier={1.2} style={{ color, fontSize: labelFontSize, lineHeight: 14, fontWeight: '500', marginTop: 2, textAlign: 'center', maxWidth: '100%', flexShrink: 0 }}>{tab.title}</Label>,
        tabBarIcon: ({ color }) => <Icon name={tab.icon} color={color} size={22} /> }} />)}
  </Tabs>;
}
