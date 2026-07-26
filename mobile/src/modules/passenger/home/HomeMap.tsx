import React from 'react';
import { View, StyleSheet } from 'react-native';
import { useTheme, ThemeColors } from '@shared/theme';

export default function HomeMap() {
  const { colors } = useTheme();
  const styles = createStyles(colors);
  return <View style={styles.container} />;
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: c.mapBg },
  });
}
