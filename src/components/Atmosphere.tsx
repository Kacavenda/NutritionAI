import React, { useId } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, RadialGradient, Stop, Rect } from 'react-native-svg';
import { useApp } from '../state/AppProvider';

// Two broad off-screen light sources, rendered once behind each scrolling surface.
export function Atmosphere() {
  const { colors } = useApp();
  const id = useId().replace(/[^a-z0-9]/gi, '');
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.background }]}>
      <Svg width="100%" height="100%" viewBox="0 0 400 900" preserveAspectRatio="none">
        <Defs>
          <RadialGradient id={id + 'sky'} cx="0%" cy="0%" r="100%" gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor={colors.sky} stopOpacity={0.6} />
            <Stop offset="1" stopColor={colors.sky} stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id={id + 'haze'} cx="110%" cy="45%" r="55%">
            <Stop offset="0" stopColor={colors.haze} stopOpacity={0.47} />
            <Stop offset="1" stopColor={colors.haze} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect width="400" height="900" fill={'url(#' + id + 'sky)'} />
        <Rect width="400" height="900" fill={'url(#' + id + 'haze)'} />
      </Svg>
    </View>
  );
}
