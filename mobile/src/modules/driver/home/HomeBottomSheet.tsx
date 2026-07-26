import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useThemedStyles, ThemeColors } from '@shared/theme';

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    container: {
      position: 'absolute', bottom: 0, left: 0, right: 0,
      backgroundColor: c.authBg,
      borderTopLeftRadius: 20, borderTopRightRadius: 20,
      borderTopWidth: 1, borderColor: c.authBorder,
      padding: 20, minHeight: 200,
    },
    label: { fontSize: 16, color: c.authTextSecondary },
  });
}

export default function HomeBottomSheet() {
  const s = useThemedStyles(createStyles);
  return (
    <View style={s.container}>
      <Text style={s.label}>Aguardando corridas...</Text>
    </View>
  );
}
