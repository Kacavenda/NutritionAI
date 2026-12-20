import React from 'react';
import { View, Pressable } from 'react-native';
import { useApp } from '../../state/AppProvider';
import { Label } from '../../components/ui';
import { blockOrder } from '../../training/blocks';
import { shortBlock } from '../../training/comparison';
import type { Block } from '../../training/model';

export default function BlockGrid({
  blocks,
  selected,
  choose,
  unavailable = [],
  withResults,
}: {
  blocks: Block[];
  selected: string[];
  choose: (ids: string[]) => void;
  unavailable?: string[];
  withResults?: string[];
}) {
  const { colors } = useApp();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -3 }}>
      {[...blocks].sort(withResults ? (a, b) => blockOrder(b, a) : blockOrder).map((b) => {
        const on = selected.includes(b.id);
        const locked = unavailable.includes(b.id);
        const missing = withResults && !withResults.includes(b.id);
        const name = shortBlock(b);
        const numbered = /^\d+$/.test(name);
        return (
          <View key={b.id} style={{ width: numbered ? '20%' : '100%', padding: 3 }}>
            <Pressable
              accessibilityRole="checkbox"
              accessibilityLabel={b.source.name}
              accessibilityHint={missing ? 'Bez rezultata za ovaj izbor' : undefined}
              accessibilityState={{ checked: on, disabled: locked }}
              disabled={locked}
              onPress={() => choose(on ? selected.filter((id) => id !== b.id) : [...selected, b.id])}
              style={({ pressed }) => ({
                minHeight: 45,
                justifyContent: 'center',
                alignItems: 'center',
                borderRadius: 13,
                padding: 3,
                backgroundColor: missing
                  ? on
                    ? colors.elevated
                    : colors.subtle
                  : on
                    ? colors.primary[0]
                    : colors.surface,
                borderWidth: 1,
                borderColor: on ? colors.accent : colors.border,
                opacity: locked ? 0.44 : pressed ? 0.75 : 1,
              })}
            >
              <Label
                style={{
                  color: missing ? colors.muted : on ? '#fff' : colors.text,
                  fontWeight: '600',
                  fontSize: 15,
                  textAlign: 'center',
                }}
              >
                {on ? '✓ ' : ''}
                {numbered ? name.padStart(2, '0') : name}
              </Label>
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}
