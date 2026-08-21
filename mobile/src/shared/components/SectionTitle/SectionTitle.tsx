import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useTheme } from '@shared/theme';

interface Props {
  icon: React.ComponentType<{ size: number; color: string }>;
  label: string;
}

// Cabeçalho de seção com ícone — só tipografia + um ícone pequeno, sem
// badge com fundo/borda. Extraído da Central de Aparência (primeira tela a
// abandonar o padrão de "Card") pra ser o mesmo em toda tela cardless daqui
// pra frente — não recriar isto por tela.
export default function SectionTitle({ icon: Icon, label }: Props) {
  const { colors } = useTheme();
  return (
    <View style={styles.row}>
      <Icon size={13} color={colors.turquoise} />
      <Text style={[styles.label, { color: colors.authTextSecondary }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 14 },
  label: { fontSize: 11, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.9 },
});
