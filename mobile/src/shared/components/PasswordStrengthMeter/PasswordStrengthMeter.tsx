import React, { useMemo } from 'react';
import { View, Text } from 'react-native';
import { useThemedStyles, useTheme } from '@shared/theme';
import { createPasswordStrengthStyles } from './PasswordStrengthMeter.styles';

interface PasswordStrengthMeterProps {
  password: string;
  dark?: boolean;
}

const CRITERIA = [
  { key: 'length', label: 'Mín. 12 caracteres', test: (p: string) => p.length >= 12 },
  { key: 'upper', label: 'Letra maiúscula', test: (p: string) => /[A-Z]/.test(p) },
  { key: 'lower', label: 'Letra minúscula', test: (p: string) => /[a-z]/.test(p) },
  { key: 'number', label: 'Número', test: (p: string) => /\d/.test(p) },
  { key: 'symbol', label: 'Símbolo (@$!%*?&)', test: (p: string) => /[@$!%*?&]/.test(p) },
];

const LEVELS = [
  { min: 0, label: '', color: 'authBorder' as const },
  { min: 1, label: 'Muito fraca', color: 'error' as const },
  { min: 2, label: 'Fraca', color: 'error' as const },
  { min: 3, label: 'Razoável', color: 'warning' as const },
  { min: 4, label: 'Forte', color: 'turquoiseText' as const },
  { min: 5, label: 'Muito forte', color: 'turquoiseText' as const },
];

// Etapa 06 do wizard de motorista — "Mostrar indicador visual de força da
// senha" (barra segmentada) + checklist dos critérios reais exigidos pelo
// backend (doc/SECURITY.md §6 — a mesma régua de CreateUserDto, sem "tier"
// mais fraco pra motorista: 12 caracteres, maiúscula, minúscula, número, símbolo).
export default function PasswordStrengthMeter({ password, dark = false }: PasswordStrengthMeterProps) {
  const { colors } = useTheme();
  const s = useThemedStyles(createPasswordStrengthStyles);

  const met = useMemo(() => CRITERIA.map((c) => ({ ...c, ok: c.test(password) })), [password]);
  const score = met.filter((c) => c.ok).length;
  const level = LEVELS[score];
  const barColor = password.length === 0 ? colors.authBorder : (colors[level.color] as string);

  return (
    <View style={s.container}>
      <View style={s.barRow}>
        {CRITERIA.map((_, i) => (
          <View key={i} style={[s.segment, i < score && { backgroundColor: barColor }]} />
        ))}
      </View>
      {password.length > 0 && <Text style={[s.levelLabel, { color: barColor }]}>{level.label}</Text>}
      <View style={s.reqRow}>
        {met.map((c) => (
          <View key={c.key} style={s.reqItem}>
            <View style={[s.dot, c.ok && (dark ? s.dotMetDark : s.dotMet)]} />
            <Text style={[s.reqLabel, c.ok && (dark ? s.reqLabelMetDark : s.reqLabelMet)]}>{c.label}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}
