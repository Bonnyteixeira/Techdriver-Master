import { StyleSheet } from 'react-native';
import { ThemeColors, spacing, radius, typography } from '@shared/theme';

export function createButtonStyles(c: ThemeColors) {
  return StyleSheet.create({
    base: {
      minHeight: 52,
      paddingVertical: spacing.sm,
      paddingHorizontal: spacing.lg,
      borderRadius: radius.lg,
      alignItems: 'center',
      justifyContent: 'center',
      flexDirection: 'row',
      borderWidth: 1,
      borderColor: c.primary,
      shadowColor: c.primaryDark,
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.16,
      shadowRadius: 14,
      elevation: 3,
    },
    primary: { backgroundColor: c.primary },
    secondary: { backgroundColor: c.surfaceSecondary, borderColor: c.border },
    outline: { backgroundColor: c.authSurface, borderWidth: 1.5, borderColor: c.primary },
    ghost: { backgroundColor: c.authSurface, borderColor: c.authBorder, elevation: 0, shadowOpacity: 0 },
    disabled: { opacity: 0.5 },
    label: {
      fontSize: typography.fontSize.md,
      fontWeight: typography.fontWeight.bold,
      color: c.black,
    },
    labelOutline: {
      fontSize: typography.fontSize.md,
      fontWeight: typography.fontWeight.bold,
      color: c.primary,
    },
    labelGhost: {
      fontSize: typography.fontSize.md,
      fontWeight: typography.fontWeight.bold,
      color: c.primary,
    },
    full: { width: '100%' },
  });
}
