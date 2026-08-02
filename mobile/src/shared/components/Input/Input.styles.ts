import { StyleSheet } from 'react-native';
import { spacing, radius, typography } from '@shared/theme';
import { ThemeColors } from '@shared/theme';

export function createInputStyles(c: ThemeColors) {
  return StyleSheet.create({
    container: { marginBottom: spacing.md },
    label: {
      fontSize: typography.fontSize.sm,
      fontWeight: typography.fontWeight.semiBold,
      color: c.text,
      marginBottom: spacing.xs,
    },
    input: {
      minHeight: 44,
      borderWidth: 1.5,
      borderColor: c.border,
      borderRadius: radius.lg,
      paddingHorizontal: spacing.md,
      fontSize: typography.fontSize.md,
      color: c.text,
      backgroundColor: c.surface,
      shadowColor: c.primaryDark,
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.06,
      shadowRadius: 10,
      elevation: 1,
    },
    inputFocused: { borderColor: c.primary, backgroundColor: c.authSurface },
    inputError: { borderColor: c.error },
    errorText: { fontSize: typography.fontSize.xs, color: c.error, marginTop: spacing.sm, fontWeight: typography.fontWeight.medium },

    labelDark: {
      fontSize: typography.fontSize.sm,
      fontWeight: typography.fontWeight.semiBold,
      color: c.authTextSecondary,
      marginBottom: spacing.xs,
    },
    inputDark: {
      minHeight: 44,
      borderWidth: 1.5,
      borderColor: c.authBorder,
      borderRadius: radius.lg,
      paddingHorizontal: spacing.md,
      fontSize: typography.fontSize.md,
      color: c.authText,
      backgroundColor: c.authSurface,
      shadowColor: c.primaryDark,
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.08,
      shadowRadius: 10,
      elevation: 1,
    },
    // Achado real: no foco, o fundo trocava pro `surface` GERAL do tema (não
    // o `authSurface`) — no tema Gold isso significava virar de creme claro
    // pra quase-preto só de focar o campo, já que o resto do app é escuro no
    // Gold mas a superfície de auth é clara. Mantém `authSurface` no foco.
    inputDarkFocused: { borderColor: c.turquoise, backgroundColor: c.authSurface },
    inputDarkError: { borderColor: c.error },
  });
}
