import React from 'react';
import { View } from 'react-native';
import { useIsFocused } from 'expo-router';
import { Plan } from '../../src/screens/training/Plan';

export default function TrainingTab() {
  // Prepare the plan for a smooth first switch, but expose its controls only when selected.
  const focused = useIsFocused();
  return (
    <View style={{ flex: 1 }} aria-hidden={!focused} pointerEvents={focused ? 'auto' : 'none'}>
      <Plan />
    </View>
  );
}
