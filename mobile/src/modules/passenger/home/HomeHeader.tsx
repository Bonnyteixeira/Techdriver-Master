import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useThemedStyles, ThemeColors } from '@shared/theme';

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    container: { paddingHorizontal: 16, paddingVertical: 12, backgroundColor: c.authBg },
    greeting: { fontSize: 18, fontWeight: '600', color: c.text },
  });
}

export default function HomeHeader() {
  const s = useThemedStyles(createStyles);
  return (
    <View style={s.container}>
      <Text style={s.greeting}>Olá, Passageiro</Text>
    </View>
  );
}
