import React from 'react';
import { View, StyleSheet } from 'react-native';
import { useThemedStyles, ThemeColors } from '@shared/theme';

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: c.mapBg },
  });
}

export default function HomeMap() {
  const styles = useThemedStyles(createStyles);
  return <View style={styles.container} />;
}
