import { useReducedMotion, feedback } from '../theme/motion';
import React, { useEffect, useState } from 'react';
import { Animated, Platform, Pressable, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useIsFocused, usePathname } from 'expo-router';
import { useApp } from '../state/AppProvider';
import { useAI } from '../ai/AIProvider';
import { Icon, Label } from './atoms';

export function AIOrb() {
  const { colors, personal, applyAI } = useApp();
  const { processing } = useAI();
  const path = usePathname();
  const focused = useIsFocused();
  const [phase] = useState(() => new Animated.Value(0));
  const reduced = useReducedMotion();
  const [bubbleId, setBubbleId] = useState<string | null>(null);
  const insight = personal.mode==='personal'?[...personal.ai.insights].reverse().find((row) => row.status === 'unread'):undefined;
  const hidden = !focused || path === '/ai' || path === '/ai-modal';

  useEffect(() => {
    if (reduced || hidden) {
      phase.setValue(0);
      return;
    }
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(phase, { toValue: 1, duration: 2200, useNativeDriver: Platform.OS !== 'web' }),
        Animated.timing(phase, { toValue: 0, duration: 2200, useNativeDriver: Platform.OS !== 'web' }),
      ]),
    );
    animation.start();
    return () => animation.stop();
  }, [phase, reduced, hidden]);
  useEffect(() => {
    if (
      hidden ||
      !insight ||
      insight.priority !== 'high' ||
      insight.bubbleShown ||
      Date.now() - Date.parse(insight.createdAt) > 86_400_000
    )
      return;
    const timer = setTimeout(() => {
      setBubbleId(insight.id);
      void applyAI({ type: 'insight', id: insight.id, bubbleShown: true }).catch(() => {});
    }, 0);
    return () => clearTimeout(timer);
  }, [insight, hidden, applyAI]);
  useEffect(() => {
    if (!bubbleId) return;
    const timer = setTimeout(() => setBubbleId(null), 12_000);
    return () => clearTimeout(timer);
  }, [bubbleId]);
  if (hidden) return null;
  const open = () => {
    feedback();
    if (insight) void applyAI({ type: 'insight', id: insight.id, status: 'read' }).catch(() => {});
    setBubbleId(null);
    router.push({ pathname: '/ai-modal', params: insight ? { insight: insight.id } : {} });
  };
  return (
    <View testID="ai-orb-slot" style={{ width: 52, height: 52, justifyContent: 'center', alignItems: 'center' }}>
      {bubbleId && insight?.id === bubbleId && insight.status === 'unread' ? (
        <View
          testID="ai-insight-bubble"
          style={{
            position: 'absolute',
            right: 0,
            bottom: 62,
            width: 260,
            backgroundColor: colors.surface,
            borderColor: colors.border,
            borderWidth: 1,
            borderRadius: 20,
            padding: 12,
            boxShadow: colors.dockShadow,
            gap: 4,
          }}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Otvori AI uvid"
            onPress={open}
            style={{ minHeight: 44 }}
          >
            <Label numberOfLines={3} style={{ fontSize: 13 }}>
              {insight.text}
            </Label>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Sakrij AI uvid"
            onPress={() => {
              setBubbleId(null);
              void applyAI({ type: 'insight', id: insight.id, status: 'dismissed' }).catch(() => {});
            }}
            style={{ minHeight: 44, justifyContent: 'center', alignItems: 'flex-end' }}
          >
            <Label muted style={{ fontSize: 12 }}>
              Sakrij
            </Label>
          </Pressable>
        </View>
      ) : null}
      <Animated.View
        style={{
          transform: [
            { translateY: phase.interpolate({ inputRange: [0, 1], outputRange: [0, -3] }) },
            { scale: phase.interpolate({ inputRange: [0, 1], outputRange: [1, 1.035] }) },
          ],
        }}
      >
        <Pressable
          testID="ai-orb"
          accessibilityRole="button"
          accessibilityLabel={
            processing
              ? 'AI obrađuje poruku. Otvori razgovor'
              : insight
                ? 'Otvori AI, novi uvid'
                : 'Otvori AI asistenta'
          }
          onPress={open}
        >
          <OrbMark processing={processing} />
          {insight ? (
            <View
              testID="ai-unread-dot"
              style={{
                position: 'absolute',
                right: 0,
                top: 1,
                width: 10,
                height: 10,
                borderRadius: 5,
                borderWidth: 2,
                borderColor: colors.background,
                backgroundColor: colors.orange,
              }}
            />
          ) : null}
        </Pressable>
      </Animated.View>
    </View>
  );
}

export function OrbMark({ processing = false, size = 50 }: { processing?: boolean; size?: number }) {
  const { colors } = useApp();
  return (
    <View style={{ borderRadius: size / 2, boxShadow: colors.actionShadow }}>
      <LinearGradient
        colors={colors.orb}
        start={{ x: 0.22, y: 0 }}
        end={{ x: 0.8, y: 1 }}
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          justifyContent: 'center',
          alignItems: 'center',
          borderWidth: 1,
          borderColor: colors.rim,
        }}
      >
        <LinearGradient
          colors={['#FFFFFF77', '#FFFFFF00']}
          style={{ position: 'absolute', top: 2, width: size * 0.64, height: size * 0.38, borderRadius: size / 2 }}
        />
        <Icon
          name={processing ? 'ellipsis-horizontal' : 'pulse-outline'}
          color={colors.white}
          size={size * 0.55}
        />
      </LinearGradient>
    </View>
  );
}
