import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useThemedStyles, ThemeColors } from '@shared/theme';
import { BillingModalitiesDto } from '../types/driverRegistration.types';

const BILLING_TYPE_LABEL: Record<string, string> = {
  MONTHLY_SUBSCRIPTION: 'Mensalidade',
  HYBRID: 'Híbrido',
  COMMISSION: 'Porcentagem',
  DAILY_FEE: 'Diária',
};

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    card: {
      borderWidth: 1.5, borderColor: c.authBorder, borderRadius: 14,
      backgroundColor: c.authSurface, padding: 16, marginBottom: 12,
    },
    cardActive: { borderColor: c.turquoise, backgroundColor: c.turquoise + '10' },
    headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    name: { fontSize: 16, fontWeight: '700', color: c.text },
    radio: {
      width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, borderColor: c.authBorder,
      alignItems: 'center', justifyContent: 'center',
    },
    radioActive: { borderColor: c.turquoise },
    radioDot: { width: 12, height: 12, borderRadius: 6, backgroundColor: c.turquoise },
    value: { fontSize: 13, color: c.authTextSecondary, marginTop: 6 },
  });
}

export default function ModalityCard({
  plan, selected, onSelect,
}: {
  plan: BillingModalitiesDto['plans'][number];
  selected: boolean;
  onSelect: () => void;
}) {
  const s = useThemedStyles(createStyles);
  const label = BILLING_TYPE_LABEL[plan.billingType] ?? plan.name;

  const valueText = plan.billingType === 'COMMISSION'
    ? `${plan.value}% por corrida`
    : plan.billingType === 'HYBRID'
      ? `R$ ${plan.value} + ${plan.secondaryValue}%`
      : `R$ ${plan.value}`;

  return (
    <TouchableOpacity style={[s.card, selected && s.cardActive]} onPress={onSelect} activeOpacity={0.8}>
      <View style={s.headerRow}>
        <Text style={s.name}>{label}</Text>
        <View style={[s.radio, selected && s.radioActive]}>
          {selected && <View style={s.radioDot} />}
        </View>
      </View>
      <Text style={s.value}>{plan.name} — {valueText}</Text>
    </TouchableOpacity>
  );
}
