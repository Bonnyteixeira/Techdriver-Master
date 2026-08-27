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
    // `dark` aqui é uma variante explícita de "este medidor está sobre uma
    // superfície escura" (prop local do componente), independente do tema
    // do app — nunca usar `turquoiseText` (pensado pro contrário: texto que
    // normalmente é dourado só fica escuro no Gold). `turquoise` sempre tem
    // bom contraste sobre uma superfície escura, em qualquer tema.
    reqLabelMetDark: { color: c.turquoise },
  });
}
