import { StyleSheet } from 'react-native';
import { spacing, radius, typography } from '@shared/theme';
import { ThemeColors } from '@shared/theme';

// Mesmas medidas do Input compartilhado (minHeight 46, radius.lg, border 1.5)
// para os dois se alternarem no mesmo formulário sem quebrar o alinhamento.
export function createDropdownStyles(c: ThemeColors) {
  return StyleSheet.create({
    container: { marginBottom: spacing.md },
    label: {
      fontSize: typography.fontSize.sm,
      fontWeight: typography.fontWeight.semiBold,
      color: c.text,
      marginBottom: spacing.xs,
    },
    labelDark: {
      fontSize: typography.fontSize.sm,
      fontWeight: typography.fontWeight.semiBold,
      color: c.authTextSecondary,
      marginBottom: spacing.xs,
    },
    trigger: {
      minHeight: 44,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      borderWidth: 1.5,
      borderColor: c.border,
      borderRadius: radius.lg,
      paddingHorizontal: spacing.md,
      backgroundColor: c.surface,
    },
    triggerDark: {
      minHeight: 44,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      borderWidth: 1.5,
      borderColor: c.authBorder,
      borderRadius: radius.lg,
      paddingHorizontal: spacing.md,
      backgroundColor: c.authSurface,
    },
    triggerError: { borderColor: c.error },
    triggerDisabled: { opacity: 0.5 },
    triggerText: { flex: 1, fontSize: typography.fontSize.md, color: c.text, marginRight: spacing.sm },
    triggerPlaceholder: { color: c.authPlaceholder },
    chevron: { fontSize: typography.fontSize.lg, color: c.turquoiseText, fontWeight: typography.fontWeight.bold },
    errorText: { fontSize: typography.fontSize.xs, color: c.error, marginTop: spacing.sm, fontWeight: typography.fontWeight.medium },

    overlay: { flex: 1, backgroundColor: c.overlay },
    sheet: {
      backgroundColor: c.authSurface,
      borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl,
      paddingTop: spacing.md, paddingBottom: spacing.xl,
      maxHeight: '70%',
      borderTopWidth: 1, borderColor: c.authBorder,
    },
    handle: {
      width: 40, height: 4, borderRadius: 2,
      backgroundColor: c.authBorder, alignSelf: 'center', marginBottom: spacing.md,
    },
    sheetTitle: { fontSize: typography.fontSize.lg, fontWeight: typography.fontWeight.bold, color: c.text, paddingHorizontal: spacing.lg, marginBottom: spacing.sm },
    searchWrap: { paddingHorizontal: spacing.lg, marginBottom: spacing.sm },
    searchInput: {
      minHeight: 40,
      borderWidth: 1.5, borderColor: c.authBorder, borderRadius: radius.md,
      paddingHorizontal: spacing.md, fontSize: typography.fontSize.md,
      color: c.text, backgroundColor: c.authBg,
    },
    list: { maxHeight: 360 },
    emptyText: { textAlign: 'center', color: c.authTextSecondary, paddingVertical: spacing.lg },
    item: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
      paddingVertical: spacing.md, paddingHorizontal: spacing.lg,
      borderBottomWidth: 1, borderBottomColor: c.authBorder,
    },
    itemActive: { backgroundColor: c.turquoise + '18' },
    itemText: { fontSize: typography.fontSize.md, color: c.authTextSecondary },
    itemTextActive: { color: c.turquoiseText, fontWeight: typography.fontWeight.semiBold },
    check: { color: c.turquoiseText, fontSize: typography.fontSize.md, fontWeight: typography.fontWeight.bold },
  });
}
