import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Hexagon } from 'lucide-react-native';
import { ThemeColors } from '@shared/theme';
import { ZonaComMovimento } from '../city-center.service';

const NIVEL_LABEL: Record<string, string> = { baixa: 'Baixo movimento', media: 'Movimento moderado', alta: 'Alto movimento' };

// Nível de demanda é relativo entre as zonas cadastradas (calculado no
// servidor a partir da mesma amostra real do Mapa de Calor) — nunca um
// número fabricado por zona.
export default function RegioesSection({ zonas, colors }: { zonas: ZonaComMovimento[]; colors: ThemeColors }) {
  const s = createStyles(colors);

  const nivelColor = (nivel: string) => (nivel === 'baixa' ? colors.authTextSecondary : nivel === 'media' ? colors.warning : colors.error);

  return (
    <View style={s.card}>
      <View style={s.headerRow}><Hexagon size={16} color={colors.turquoise} /><Text style={s.headerTitle}>Regiões da Cidade</Text></View>

      {zonas.length === 0 ? (
        <Text style={s.emptyText}>Nenhuma região urbana cadastrada para esta cidade ainda.</Text>
      ) : (
        zonas.map((z, i) => (
          <View key={z.id} style={[s.row, i < zonas.length - 1 && s.rowBorder]}>
            <View style={[s.colorDot, { backgroundColor: z.cor }]} />
            <Text style={s.name}>{z.nome}</Text>
            <Text style={[s.nivel, { color: nivelColor(z.nivelDemanda) }]}>{NIVEL_LABEL[z.nivelDemanda]}</Text>
          </View>
        ))
      )}
    </View>
  );
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    card: {
      backgroundColor: c.authSurface + 'CC', borderRadius: 20, borderWidth: 1, borderColor: c.authBorder,
      padding: 16, marginBottom: 16,
    },
    headerRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
    headerTitle: { fontSize: 12, fontWeight: '700', color: c.text, textTransform: 'uppercase', letterSpacing: 0.6 },
    emptyText: { fontSize: 12.5, color: c.authTextSecondary, marginTop: 8 },
    row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 11 },
    rowBorder: { borderBottomWidth: 1, borderBottomColor: c.authBorder },
    colorDot: { width: 10, height: 10, borderRadius: 5 },
    name: { flex: 1, fontSize: 13.5, fontWeight: '600', color: c.text },
    nivel: { fontSize: 11, fontWeight: '700' },
  });
}
