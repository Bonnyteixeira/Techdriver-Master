import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useTheme, useThemedStyles, ThemeColors, ThemeMode } from '@shared/theme';
import { ScreenBackground, ScreenHeader, LOGO_SAFE_TOP } from '@shared/components';
import { earningsService, EarningsPeriod, ResumoGanhos } from '@modules/driver/services/earnings.service';

const PERIOD_LABELS: Record<EarningsPeriod, string> = {
  today: 'Hoje', week: 'Esta semana', month: 'Este mês',
};

const fmt = (v: number) => Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

function BarChart({ bars }: { bars: { label: string; value: number }[] }) {
  const bc = useThemedStyles(createBcStyles);
  const maxVal = Math.max(...bars.map((b) => b.value), 1);
  const MAX_H = 90;

  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
      <View style={bc.container}>
        {bars.map((bar, i) => {
          const h = Math.max((bar.value / maxVal) * MAX_H, bar.value > 0 ? 6 : 0);
          return (
            <View key={i} style={bc.barCol}>
              {bar.value > 0 && (
                <Text style={bc.barValue}>
                  {bar.value >= 100 ? `R$${Math.round(bar.value)}` : `R$${bar.value.toFixed(0)}`}
                </Text>
              )}
              <View style={bc.barTrack}>
                <View style={[bc.barFill, { height: h }]} />
              </View>
              <Text style={bc.barLabel}>{bar.label}</Text>
            </View>
          );
        })}
      </View>
    </ScrollView>
  );
}

// Reescrita visual — sem Card/caixa com borda (mesmo padrão do Histórico/
// Carteira). Todos os dados continuam reais, vindos de earningsService
// (GET /corridas/minhas/ganhos), nada mudou na lógica.
export default function EarningsScreen() {
  const navigation = useNavigation<any>();
  const { colors, theme } = useTheme();
  const s = useMemo(() => createStyles(colors, theme), [colors, theme]);
  const [period, setPeriod] = useState<EarningsPeriod>('week');
  const [resumo, setResumo] = useState<ResumoGanhos | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    earningsService.getResumo(period)
      .then(setResumo)
      .catch(() => setResumo(null))
      .finally(() => setLoading(false));
  }, [period]);

  const CAT_COLORS = [colors.turquoise, colors.avatarPurple, colors.starGold, colors.pinOrigin, colors.warning];

  const variacaoSemana = resumo && resumo.comparativoSemana.anterior > 0
    ? ((resumo.comparativoSemana.atual - resumo.comparativoSemana.anterior) / resumo.comparativoSemana.anterior) * 100
    : null;

  return (
    <ScreenBackground>
    <SafeAreaView style={s.container}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={s.scroll}>
        <ScreenHeader title="Ganhos" subtitle="Seu desempenho financeiro" onBack={() => navigation.goBack()} />

        <View style={s.periodRow}>
          {(['today', 'week', 'month'] as EarningsPeriod[]).map((p) => (
            <TouchableOpacity
              key={p}
              style={[s.periodBtn, period === p && { backgroundColor: colors.turquoise }]}
              onPress={() => setPeriod(p)}
              activeOpacity={0.8}
            >
              <Text style={[s.periodText, period === p && s.periodTextActive]}>
                {PERIOD_LABELS[p]}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {loading && !resumo ? (
          <View style={s.loadingWrap}><ActivityIndicator color={colors.turquoise} /></View>
        ) : !resumo ? (
          <View style={s.loadingWrap}><Text style={{ color: colors.authTextSecondary }}>Não foi possível carregar os ganhos.</Text></View>
        ) : (
        <>
        <View style={s.heroWrap}>
          <Text style={s.heroLabel}>{PERIOD_LABELS[period]}</Text>
          <Text style={s.heroValue}>{fmt(resumo.total)}</Text>
          <View style={s.statsGrid}>
            <View style={s.statItem}>
              <Text style={s.statValue}>{resumo.corridas}</Text>
              <Text style={s.statLabel}>Corridas</Text>
            </View>
            <View style={s.statItem}>
              <Text style={s.statValue}>{fmt(resumo.ticketMedio)}</Text>
              <Text style={s.statLabel}>Ticket médio</Text>
            </View>
            <View style={s.statItem}>
              <Text style={s.statValue}>{resumo.km.toFixed(1)} km</Text>
              <Text style={s.statLabel}>Rodados</Text>
            </View>
          </View>
        </View>

        <Text style={s.sectionTitle}>Ganhos por período</Text>
        <View style={{ marginBottom: 28 }}>
          <BarChart bars={resumo.series} />
        </View>

        <Text style={s.sectionTitle}>Semana atual vs. anterior</Text>
        <View style={{ marginBottom: 28 }}>
          <View style={s.compareRow}>
            <Text style={s.compareLabel}>Semana atual</Text>
            <Text style={s.compareValue}>{fmt(resumo.comparativoSemana.atual)}</Text>
          </View>
          <View style={s.compareRow}>
            <Text style={s.compareLabel}>Semana anterior</Text>
            <Text style={s.compareValueSecondary}>{fmt(resumo.comparativoSemana.anterior)}</Text>
          </View>
          {variacaoSemana != null && (
            <Text style={[s.variacaoText, { color: variacaoSemana >= 0 ? colors.success : colors.error }]}>
              {variacaoSemana >= 0 ? '▲' : '▼'} {Math.abs(variacaoSemana).toFixed(1)}% em relação à semana anterior
            </Text>
          )}
        </View>

        <Text style={s.sectionTitle}>Taxa de cancelamento</Text>
        <View style={{ marginBottom: 28 }}>
          <Text style={s.cancelValue}>{resumo.taxaCancelamento.toFixed(1)}%</Text>
          <Text style={s.cancelSub}>das corridas aceitas neste período foram canceladas por você.</Text>
        </View>

        {resumo.porCategoria.length > 0 && (
          <>
            <Text style={s.sectionTitle}>Por categoria</Text>
            <View style={{ marginBottom: 28 }}>
              {resumo.porCategoria.map((cat, i) => (
                <View key={cat.categoriaId} style={s.catRow}>
                  <View style={[s.catDot, { backgroundColor: CAT_COLORS[i % CAT_COLORS.length] }]} />
                  <Text style={s.catName} numberOfLines={1}>{cat.nome}</Text>
                  <View style={s.catBarWrap}>
                    <View style={[s.catBarFill, { width: `${cat.pct}%` as any, backgroundColor: CAT_COLORS[i % CAT_COLORS.length] }]} />
                  </View>
                  <Text style={s.catPct}>{cat.pct}%</Text>
                  <Text style={s.catAmount}>{fmt(cat.total)}</Text>
                </View>
              ))}
            </View>
          </>
        )}

        {resumo.porServico.length > 0 && (
          <>
            <Text style={s.sectionTitle}>Serviços personalizados</Text>
            <View style={{ marginBottom: 20 }}>
              {resumo.porServico.map((serv) => (
                <View key={serv.servicoId} style={s.catRow}>
                  <Text style={s.catName} numberOfLines={1}>{serv.nome}</Text>
                  <Text style={s.svcCorridas}>{serv.corridas} corrida(s)</Text>
                  <Text style={s.catAmount}>{fmt(serv.total)}</Text>
                </View>
              ))}
            </View>
          </>
        )}
        </>
        )}

      </ScrollView>
    </SafeAreaView>
    </ScreenBackground>
  );
}

function createBcStyles(c: ThemeColors) {
  return StyleSheet.create({
    container: { flexDirection: 'row', alignItems: 'flex-end', gap: 6, paddingTop: 8 },
    barCol: { width: 34, alignItems: 'center' },
    barValue: { fontSize: 8, color: c.turquoiseText, fontWeight: '700', marginBottom: 3, textAlign: 'center' },
    barTrack: { width: '100%', height: 90, justifyContent: 'flex-end', backgroundColor: c.authBg + 'A0', borderRadius: 6, overflow: 'hidden' },
    barFill: { width: '100%', backgroundColor: c.turquoise, borderRadius: 6, opacity: 0.85 },
    barLabel: { fontSize: 9, color: c.authPlaceholder, marginTop: 5, textAlign: 'center' },
  });
}

function createStyles(c: ThemeColors, theme: ThemeMode) {
  const textColor = theme === 'gold' ? c.authText : c.text;
  return StyleSheet.create({
    container: { flex: 1 },
    scroll: { paddingHorizontal: 20, paddingTop: LOGO_SAFE_TOP + 28, paddingBottom: 40 },
    loadingWrap: { alignItems: 'center', paddingVertical: 60 },

    periodRow: { flexDirection: 'row', gap: 10, marginTop: 22, marginBottom: 28 },
    periodBtn: {
      flex: 1, paddingVertical: 9, borderRadius: 999,
      backgroundColor: c.authSurface + 'A8', alignItems: 'center',
    },
    periodText: { fontSize: 12, color: c.authTextSecondary, fontWeight: '500' },
    periodTextActive: { color: c.white, fontWeight: '700' },

    heroWrap: { marginBottom: 30 },
    heroLabel: { fontSize: 13, color: c.authTextSecondary, marginBottom: 6 },
    heroValue: { fontSize: 38, fontWeight: '800', color: textColor, letterSpacing: -1, marginBottom: 20 },
    statsGrid: { flexDirection: 'row', alignItems: 'center' },
    statItem: { flex: 1, alignItems: 'center' },
    statValue: { fontSize: 14, fontWeight: '700', color: textColor, marginBottom: 3 },
    statLabel: { fontSize: 10, color: c.authPlaceholder },

    sectionTitle: { fontSize: 13, fontWeight: '700', color: c.authTextSecondary, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 14 },

    compareRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
    compareLabel: { fontSize: 13, color: c.authTextSecondary },
    compareValue: { fontSize: 16, fontWeight: '700', color: textColor },
    compareValueSecondary: { fontSize: 14, fontWeight: '600', color: c.authTextSecondary },
    variacaoText: { fontSize: 12, fontWeight: '600', marginTop: 6 },

    cancelValue: { fontSize: 28, fontWeight: '800', color: textColor, marginBottom: 4 },
    cancelSub: { fontSize: 12, color: c.authTextSecondary },

    catRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, gap: 10 },
    catDot: { width: 8, height: 8, borderRadius: 4, flexShrink: 0 },
    catName: { fontSize: 13, color: textColor, fontWeight: '500', width: 90 },
    catBarWrap: { flex: 1, height: 6, backgroundColor: c.authBg + 'A0', borderRadius: 3, overflow: 'hidden' },
    catBarFill: { height: '100%', borderRadius: 3 },
    catPct: { fontSize: 12, color: c.authTextSecondary, width: 32, textAlign: 'right' },
    catAmount: { fontSize: 13, fontWeight: '700', color: textColor, width: 80, textAlign: 'right' },
    svcCorridas: { flex: 1, fontSize: 12, color: c.authPlaceholder, textAlign: 'right', marginRight: 8 },
  });
}
