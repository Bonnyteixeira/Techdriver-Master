import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Gauge } from 'lucide-react-native';
import { ThemeColors } from '@shared/theme';
import { MobilidadeAvaliacao } from '../city-center.service';

const NIVEL_LABEL: Record<string, string> = { LEVE: 'Leve', MODERADO: 'Moderado', INTENSO: 'Intenso' };

interface Props {
  avaliacoes: MobilidadeAvaliacao[];
  colors: ThemeColors;
}

// "Trânsito Atual" — nível dominante entre as rotas críticas monitoradas
// (nunca inventa "obras em andamento"/"fluxo previsto": sem dado real pra
// isso hoje, só o que a Directions API com trânsito ao vivo realmente dá).
export default function MobilidadeSection({ avaliacoes, colors }: Props) {
  const s = createStyles(colors);

  if (avaliacoes.length === 0) {
    return (
      <View style={s.card}>
        <View style={s.headerRow}><Gauge size={16} color={colors.turquoise} /><Text style={s.headerTitle}>Trânsito Atual</Text></View>
        <Text style={s.emptyText}>Nenhuma rota monitorada nesta cidade ainda.</Text>
      </View>
    );
  }

  const contagem = { LEVE: 0, MODERADO: 0, INTENSO: 0 } as Record<string, number>;
  avaliacoes.forEach((a) => { contagem[a.nivelCongestionamento] = (contagem[a.nivelCongestionamento] ?? 0) + 1; });
  const dominante = (['INTENSO', 'MODERADO', 'LEVE'] as const).find((n) => contagem[n] > 0) ?? 'LEVE';
  const nivelColor = dominante === 'LEVE' ? colors.success : dominante === 'MODERADO' ? colors.warning : colors.error;
  const tempoMedio = Math.round(avaliacoes.reduce((sum, a) => sum + a.duracaoComTransitoMinutos, 0) / avaliacoes.length);

  return (
    <View style={s.card}>
      <View style={s.headerRow}><Gauge size={16} color={colors.turquoise} /><Text style={s.headerTitle}>Trânsito Atual</Text></View>
      <View style={s.statsRow}>
        <View style={s.stat}>
          <Text style={[s.statValue, { color: nivelColor }]}>{NIVEL_LABEL[dominante]}</Text>
          <Text style={s.statLabel}>Fluxo predominante</Text>
        </View>
        <View style={s.divider} />
        <View style={s.stat}>
          <Text style={s.statValue}>{tempoMedio} min</Text>
          <Text style={s.statLabel}>Tempo médio</Text>
        </View>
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
    emptyText: { fontSize: 12.5, color: c.authTextSecondary },
    statsRow: { flexDirection: 'row', alignItems: 'center' },
    stat: { flex: 1, alignItems: 'center' },
    statValue: { fontSize: 17, fontWeight: '800', color: c.text },
    statLabel: { fontSize: 10.5, color: c.authTextSecondary, marginTop: 3 },
    divider: { width: 1, height: 32, backgroundColor: c.authBorder },
  });
}
