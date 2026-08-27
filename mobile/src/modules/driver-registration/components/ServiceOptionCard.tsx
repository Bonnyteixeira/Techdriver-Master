import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useThemedStyles, ThemeColors, useTheme } from '@shared/theme';
import { ServiceIcon } from '@shared/components';
import { ServiceOptionDto } from '../types/driverRegistration.types';

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    card: {
      flexDirection: 'row', alignItems: 'flex-start', gap: 12,
      borderWidth: 1.5, borderColor: c.authBorder, borderRadius: 14,
      backgroundColor: c.authSurface, padding: 16, marginBottom: 12,
    },
    cardActive: { borderColor: c.turquoise, backgroundColor: c.turquoise + '10' },
    avatar: {
      width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center',
      backgroundColor: c.turquoise + '20',
    },
    body: { flex: 1 },
    headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    name: { fontSize: 16, fontWeight: '700', color: c.text, flexShrink: 1, marginRight: 8 },
    description: { fontSize: 13, color: c.authTextSecondary, marginTop: 4, lineHeight: 18 },
    value: { fontSize: 13, fontWeight: '600', color: c.turquoiseText, marginTop: 6 },
    checkbox: {
      width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, borderColor: c.authBorder,
      alignItems: 'center', justifyContent: 'center',
    },
    checkboxActive: { borderColor: c.turquoise, backgroundColor: c.turquoise },
    checkMark: { color: c.black, fontSize: 14, fontWeight: '700' },
  });
}

function formatValue(option: ServiceOptionDto): string | null {
  if (option.additionalValue == null || !option.pricingType) return null;
  return option.pricingType === 'PERCENTUAL'
    ? `+ ${option.additionalValue}%`
    : `+ R$ ${option.additionalValue.toFixed(2).replace('.', ',')}`;
}

export default function ServiceOptionCard({
  option, selected, onToggle,
}: {
  option: ServiceOptionDto;
  selected: boolean;
  onToggle: () => void;
}) {
  const s = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const valueText = formatValue(option);

  return (
    <TouchableOpacity style={[s.card, selected && s.cardActive]} onPress={onToggle} activeOpacity={0.8}>
      <View style={s.avatar}>
        <ServiceIcon name={option.icon} size={18} color={colors.turquoise} />
      </View>
      <View style={s.body}>
        <View style={s.headerRow}>
          <Text style={s.name}>{option.name}</Text>
          <View style={[s.checkbox, selected && s.checkboxActive]}>
            {selected && <Text style={s.checkMark}>{'✓'}</Text>}
          </View>
        </View>
        {option.description && <Text style={s.description}>{option.description}</Text>}
        {valueText && <Text style={s.value}>{valueText}</Text>}
      </View>
    </TouchableOpacity>
  );
}
