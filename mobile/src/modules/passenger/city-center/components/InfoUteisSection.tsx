import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Linking } from 'react-native';
import { Phone, Shield, Flame, HeartPulse } from 'lucide-react-native';
import { ThemeColors } from '@shared/theme';

// Números fixos e nacionais (Polícia/Bombeiros/SAMU) — dado de referência
// real, não configurável por franquia, mesmo espírito de não inventar uma
// central de atendimento que não existe. Hospitais/Prefeitura já aparecem em
// "Pontos Estratégicos" (quando cadastrados), sem duplicar aqui um número
// fixo que não existe pra eles.
const CONTATOS = [
  { label: 'Polícia', numero: '190', Icon: Shield },
  { label: 'Bombeiros', numero: '193', Icon: Flame },
  { label: 'SAMU', numero: '192', Icon: HeartPulse },
] as const;

export default function InfoUteisSection({ colors }: { colors: ThemeColors }) {
  const s = createStyles(colors);

  return (
    <View style={s.card}>
      <View style={s.headerRow}><Phone size={16} color={colors.turquoise} /><Text style={s.headerTitle}>Informações Úteis</Text></View>
      <View style={s.row}>
        {CONTATOS.map(({ label, numero, Icon }) => (
          <TouchableOpacity
            key={numero}
            style={s.item}
            activeOpacity={0.8}
            onPress={() => Linking.openURL(`tel:${numero}`).catch(() => {})}
          >
            <View style={s.itemIcon}><Icon size={18} color={colors.error} /></View>
            <Text style={s.itemLabel}>{label}</Text>
            <Text style={s.itemNumero}>{numero}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    card: {
      backgroundColor: c.authSurface + 'CC', borderRadius: 20, borderWidth: 1, borderColor: c.authBorder,
      padding: 16, marginBottom: 16,
    },
    headerRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
    headerTitle: { fontSize: 12, fontWeight: '700', color: c.text, textTransform: 'uppercase', letterSpacing: 0.6 },
    row: { flexDirection: 'row', gap: 10 },
    item: { flex: 1, alignItems: 'center', backgroundColor: c.authBg, borderRadius: 14, borderWidth: 1, borderColor: c.authBorder, paddingVertical: 12 },
    itemIcon: { width: 34, height: 34, borderRadius: 17, backgroundColor: c.error + '18', alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
    itemLabel: { fontSize: 11.5, fontWeight: '700', color: c.text },
    itemNumero: { fontSize: 10.5, color: c.authTextSecondary, marginTop: 2 },
  });
}
