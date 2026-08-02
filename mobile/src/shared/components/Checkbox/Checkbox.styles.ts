import { StyleSheet } from 'react-native';
import { spacing, typography } from '@shared/theme';
import { ThemeColors } from '@shared/theme';

export function createCheckboxStyles(c: ThemeColors) {
  return StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'flex-start' },
    box: {
      width: 22, height: 22, borderRadius: 6,
      borderWidth: 1.5, borderColor: c.authBorder,
      backgroundColor: c.authSurface,
      alignItems: 'center', justifyContent: 'center',
      marginRight: spacing.sm + 4, marginTop: 1, flexShrink: 0,
    },
    boxChecked: { backgroundColor: c.turquoise, borderColor: c.turquoise },
    boxError: { borderColor: c.error },
    check: { fontSize: typography.fontSize.xs, color: c.black, fontWeight: typography.fontWeight.bold },
    label: { flex: 1, fontSize: typography.fontSize.md, color: c.text, lineHeight: typography.lineHeight.md },
    labelDark: { flex: 1, fontSize: typography.fontSize.md, color: c.authTextSecondary, lineHeight: typography.lineHeight.md },
    errorText: { fontSize: typography.fontSize.xs, color: c.error, marginTop: spacing.sm, fontWeight: typography.fontWeight.medium },
  });
}
