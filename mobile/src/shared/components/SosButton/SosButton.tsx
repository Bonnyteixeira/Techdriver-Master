import React, { useMemo } from 'react';
import {
  TouchableOpacity,
  Text,
  StyleProp,
  ViewStyle,
  StyleSheet,
} from 'react-native';
import { useTheme, typography } from '@shared/theme';

type Props = {
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
};

export default function SosButton({ style, onPress }: Props) {
  const { colors: c } = useTheme();

  const styles = useMemo(
    () =>
      StyleSheet.create({
        container: {
          width: 64,
          height: 64,
          borderRadius: 32,
          backgroundColor: c.sos,
          justifyContent: 'center',
          alignItems: 'center',
          elevation: 8,
        },
        text: {
          color: c.white,
          fontSize: typography.fontSize.md,
          fontWeight: typography.fontWeight.bold,
        },
      }),
    [c],
  );

  return (
    <TouchableOpacity
      activeOpacity={0.8}
      onPress={onPress}
      style={[styles.container, style]}
    >
      <Text style={styles.text}>SOS</Text>
    </TouchableOpacity>
  );
}
