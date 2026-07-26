import React from 'react';
import { View, ActivityIndicator, StyleSheet } from 'react-native';
import { useTheme, useThemedStyles, ThemeColors } from '@shared/theme';

interface LoaderProps {
  size?: 'small' | 'large';
  color?: string;
  overlay?: boolean;
}

export default function Loader({ size = 'large', color, overlay = false }: LoaderProps) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const indicatorColor = color ?? colors.primary;

  if (overlay) {
    return (
      <View style={styles.overlay}>
        <ActivityIndicator size={size} color={indicatorColor} />
      </View>
    );
  }
  return <ActivityIndicator size={size} color={indicatorColor} />;
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    overlay: {
      ...StyleSheet.absoluteFillObject,
      backgroundColor: colors.background + 'D9',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 999,
    },
  });
}
