import React from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../state/AppProvider';
import { Label, IconButton, styles } from './ui';
import { split } from './JournalUI';

export function DiarySheet({
  title,
  close,
  children,
  embedded,
}: React.PropsWithChildren<{ title: string; close: () => void; embedded?: boolean }>) {
  const { colors } = useApp();
  const insets = useSafeAreaInsets();
  // Multi-step flows keep the same native modal mounted while the form changes.
  if (embedded) return <>{children}</>;
  return (
    <Modal visible transparent animationType="slide" onRequestClose={close}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(5,10,28,0.45)' }}
      >
        <Pressable onPress={close} accessible={false} style={{ flex: 1 }} />
        <View
          accessibilityViewIsModal
          style={{
            maxHeight: '90%',
            backgroundColor: colors.surface,
            borderTopLeftRadius: 26,
            borderTopRightRadius: 26,
            paddingBottom: Math.max(insets.bottom, 18),
          }}
        >
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 16, gap: 14 }}
          >
            <View style={split}>
              <Label style={[styles.title, { flex: 1, fontSize: 20 }]}>{title}</Label>
              <IconButton label="Zatvori" icon="close" onPress={close} />
            </View>
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
