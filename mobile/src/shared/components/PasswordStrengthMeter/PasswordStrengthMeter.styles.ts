import { StyleSheet } from 'react-native';
import { spacing, typography } from '@shared/theme';
import { ThemeColors } from '@shared/theme';

export function createPasswordStrengthStyles(c: ThemeColors) {
  return StyleSheet.create({
    container: { marginTop: -spacing.sm, marginBottom: spacing.md },
    barRow: { flexDirection: 'row', gap: 4, marginBottom: spacing.xs },
    segment: { flex: 1, height: 4, borderRadius: 2, backgroundColor: c.authBorder },
    levelLabel: { fontSize: typography.fontSize.xs, fontWeight: typography.fontWeight.semiBold, marginBottom: spacing.sm },
    reqRow: { flexDirection: 'row', flexWrap: 'wrap' },
    reqItem: { flexDirection: 'row', alignItems: 'center', marginRight: spacing.md, marginBottom: spacing.xs },
    dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: c.authBorder, marginRight: 6 },
    dotMet: { backgroundColor: c.primary },
    dotMetDark: { backgroundColor: c.turquoise },
    reqLabel: { fontSize: typography.fontSize.xs, color: c.textDisabled },
    reqLabelMet: { color: c.primary },
    reqLabelMetDark: { color: c.turquoise },
  });
}
