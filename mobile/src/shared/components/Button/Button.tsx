import React, { useMemo } from 'react';
import { TouchableOpacity, Text, ActivityIndicator, ViewStyle } from 'react-native';
import { useTheme } from '@shared/theme';
import { createButtonStyles } from './Button.styles';

interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost';
  disabled?: boolean;
  loading?: boolean;
  fullWidth?: boolean;
  style?: ViewStyle;
}

export default function Button({
  label,
  onPress,
  variant = 'primary',
  disabled = false,
  loading = false,
  fullWidth = false,
  style,
}: ButtonProps) {
  const { colors: c } = useTheme();
  const s = useMemo(() => createButtonStyles(c), [c]);

  const labelStyle =
    variant === 'outline' ? s.labelOutline
    : variant === 'ghost' ? s.labelGhost
    : s.label;

  return (
    <TouchableOpacity
      style={[
        s.base,
        s[variant],
        disabled && s.disabled,
        fullWidth && s.full,
        style,
      ]}
      onPress={onPress}
      disabled={disabled || loading}
      activeOpacity={0.72}
      accessibilityRole="button"
      accessibilityState={{ disabled: disabled || loading, busy: loading }}
    >
      {loading ? (
        <ActivityIndicator size="small" color={variant === 'primary' ? c.white : c.primary} />
      ) : (
        <Text style={labelStyle}>{label}</Text>
      )}
    </TouchableOpacity>
  );
}
