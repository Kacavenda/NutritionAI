import React, { createContext, useContext, useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform } from 'react-native';
import { selectionAsync } from 'expo-haptics';
import { timing } from './tokens';

const Reduced = createContext(true);
export function MotionProvider({ children }: React.PropsWithChildren) {
  const [reduced, setReduced] = useState(true);
  useEffect(() => {
    let active = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((value) => {
      if (active) setReduced(value);
    });
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);
  return <Reduced.Provider value={reduced}>{children}</Reduced.Provider>;
}
export const useReducedMotion = () => useContext(Reduced);
export const native = Platform.OS !== 'web';
export function feedback() {
  if (Platform.OS === 'ios') void selectionAsync().catch(() => {});
}
export function useTransition(target: number, duration = timing.switch, initial = target) {
  const reduced = useReducedMotion();
  const [value] = useState(() => new Animated.Value(initial));
  useEffect(() => {
    if (reduced) {
      value.setValue(target);
      return;
    }
    const anim = Animated.timing(value, {
      toValue: target,
      duration,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: native,
    });
    anim.start();
    return () => anim.stop();
  }, [target, value, duration, reduced]);
  return value;
}
export function usePress() {
  const [pressed, setPressed] = useState(false);
  const scale = useTransition(pressed ? 0.967 : 1, timing.press);
  return {
    style: { transform: [{ scale }] },
    events: { onPressIn: () => setPressed(true), onPressOut: () => setPressed(false) },
  };
}

// Animate only the leaf displaying the scalar. SVG attributes cannot use the RN native driver.
export function useMetric(target: number, initial = target) {
  const reduced = useReducedMotion();
  const [value] = useState(() => new Animated.Value(initial));
  const [display, setDisplay] = useState(initial);
  useEffect(() => {
    if (reduced) {
      value.setValue(target);
      return;
    }
    const listener = value.addListener(({ value }) => setDisplay(value));
    const anim = Animated.timing(value, {
      toValue: target,
      duration: timing.data,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    });
    anim.start();
    return () => {
      anim.stop();
      value.removeListener(listener);
    };
  }, [target, reduced, value]);
  return reduced ? target : display;
}
