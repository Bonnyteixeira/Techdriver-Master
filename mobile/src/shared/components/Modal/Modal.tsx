import React from 'react';
import { Modal as RNModal, View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useThemedStyles, spacing, radius, typography, ThemeColors } from '@shared/theme';
import { useHideStatusBarOnVisible } from '@shared/hooks/useHideStatusBarOnVisible';

interface ModalProps {
  visible: boolean;
  title?: string;
  message?: string;
  onClose: () => void;
  onConfirm?: () => void;
  confirmLabel?: string;
  cancelLabel?: string;
  children?: React.ReactNode;
}

export default function Modal({
  visible,
  title,
  message,
  onClose,
  onConfirm,
  confirmLabel = 'Confirmar',
  cancelLabel = 'Cancelar',
  children,
}: ModalProps) {
  const styles = useThemedStyles(createStyles);
  useHideStatusBarOnVisible(visible);

  return (
    <RNModal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.container}>
          {title && <Text style={styles.title}>{title}</Text>}
          {message && <Text style={styles.message}>{message}</Text>}
          {children}
          <View style={styles.actions}>
            <TouchableOpacity style={styles.cancelBtn} onPress={onClose} activeOpacity={0.72} accessibilityRole="button">
              <Text style={styles.cancelLabel}>{cancelLabel}</Text>
            </TouchableOpacity>
            {onConfirm && (
              <TouchableOpacity style={styles.confirmBtn} onPress={onConfirm} activeOpacity={0.72} accessibilityRole="button">
                <Text style={styles.confirmLabel}>{confirmLabel}</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      </View>
    </RNModal>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    overlay: { flex: 1, backgroundColor: colors.overlay, alignItems: 'center', justifyContent: 'center', padding: spacing.lg },
    container: {
      width: '100%',
      maxWidth: 420,
      backgroundColor: colors.authSurface,
      borderRadius: radius.xl,
      borderWidth: 1,
      borderColor: colors.authBorder,
      padding: spacing.lg,
      shadowColor: colors.primaryDark,
      shadowOffset: { width: 0, height: 14 },
      shadowOpacity: 0.18,
      shadowRadius: 24,
      elevation: 10,
    },
    title: { fontSize: typography.fontSize.xl, fontWeight: typography.fontWeight.extraBold, color: colors.text, marginBottom: spacing.sm },
    message: { fontSize: typography.fontSize.md, color: colors.textSecondary, lineHeight: typography.lineHeight.md, marginBottom: spacing.lg },
    actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: spacing.sm, marginTop: spacing.md },
    cancelBtn: {
      minHeight: 46,
      paddingVertical: spacing.sm,
      paddingHorizontal: spacing.md,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.authBorder,
      justifyContent: 'center',
    },
    cancelLabel: { fontSize: typography.fontSize.md, color: colors.textSecondary, fontWeight: typography.fontWeight.semiBold },
    confirmBtn: {
      minHeight: 46,
      paddingVertical: spacing.sm,
      paddingHorizontal: spacing.lg,
      backgroundColor: colors.primary,
      borderRadius: radius.md,
      justifyContent: 'center',
      shadowColor: colors.primaryDark,
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.18,
      shadowRadius: 10,
      elevation: 3,
    },
    confirmLabel: { fontSize: typography.fontSize.md, color: colors.black, fontWeight: typography.fontWeight.bold },
  });
}
