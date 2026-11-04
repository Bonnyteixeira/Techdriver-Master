import React, { useCallback, useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, ActivityIndicator, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { useTheme, ThemeColors, ThemeMode } from '@shared/theme';
import { ScreenBackground, ScreenHeader, LOGO_SAFE_TOP } from '@shared/components';
import { performanceService, DesempenhoMotorista, formatarTaxa, formatarNota } from './performance.service';

// RN-074 / TELA-39 — DRIVER_PERFORMANCE: nota, taxa de aceitação e taxa de
// cancelamento dos últimos 30 dias, com a fórmula escrita na tela (o motorista
// precisa saber como o número é calculado). Erro e "sem dados" são estados
// diferentes — erro nunca aparece como taxa zerada.
export default function PerformanceScreen() {
  const navigation = useNavigation<any>();
  const { colors, theme } = useTheme();
  const s = useMemo(() => createStyles(colors, theme), [colors, theme]);

  const [dados, setDados] = useState<DesempenhoMotorista | null>(null);
  const [loading, setLoading] = useState(true);
  const [erro, setErro] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      setDados(await performanceService.obter());
      setErro(false);
    } catch {
      setErro(true);
    }
  }, []);

  useFocusEffect(useCallback(() => { load().finally(() => setLoading(false)); }, [load]));

  return (
    <ScreenBackground>
      <SafeAreaView style={s.container}>
        <ScrollView
          contentContainerStyle={s.scroll}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} tintColor={colors.turquoise} />}
        >
          <ScreenHeader title="Meu desempenho" subtitle={`Últimos ${dados?.periodoDias ?? 30} dias`} onBack={() => navigation.goBack()} />

          {loading ? (
            <ActivityIndicator color={colors.turquoise} style={{ marginTop: 40 }} />
          ) : erro || !dados ? (
            <View style={s.empty}>
              <Text style={s.emptyText}>Não foi possível carregar seu desempenho.</Text>
              <TouchableOpacity style={s.primaryBtn} onPress={() => { setLoading(true); load().finally(() => setLoading(false)); }}>
                <Text style={s.primaryBtnText}>Tentar novamente</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <>
              <View style={s.grid}>
                <View style={s.card}>
                  <Text style={s.cardLabel}>Nota média</Text>
                  <Text style={s.cardValue}>{dados.notaMedia != null ? `★ ${formatarNota(dados.notaMedia)}` : '—'}</Text>
                  <Text style={s.cardHint}>{dados.totalAvaliacoes} avaliação(ões)</Text>
                </View>
                <View style={s.card}>
                  <Text style={s.cardLabel}>Aceitação</Text>
                  <Text style={s.cardValue}>{formatarTaxa(dados.taxaAceitacao)}</Text>
                  <Text style={s.cardHint}>{dados.aceitas} de {dados.ofertasRespondidas} ofertas</Text>
                </View>
                <View style={s.card}>
                  <Text style={s.cardLabel}>Cancelamento</Text>
                  <Text style={s.cardValue}>{formatarTaxa(dados.taxaCancelamento)}</Text>
                  <Text style={s.cardHint}>{dados.canceladasPeloMotorista} de {dados.aceitas} aceitas</Text>
                </View>
                <View style={s.card}>
                  <Text style={s.cardLabel}>Finalizadas</Text>
                  <Text style={s.cardValue}>{dados.finalizadas}</Text>
                  <Text style={s.cardHint}>corridas concluídas</Text>
                </View>
              </View>

              <View style={s.info}>
                <Text style={s.infoTitle}>Como calculamos</Text>
                <Text style={s.infoText}>• Aceitação: corridas aceitas ÷ (aceitas + recusadas). Ofertas que expiraram ou foram aceitas por outro motorista não contam.</Text>
                <Text style={s.infoText}>• Cancelamento: corridas que você cancelou depois de aceitar ÷ corridas aceitas.</Text>
                <Text style={s.infoText}>• Nota: média das avaliações dos passageiros.</Text>
                {dados.ofertasRespondidas === 0 && <Text style={s.infoText}>Ainda não há ofertas respondidas no período.</Text>}
              </View>
            </>
          )}
        </ScrollView>
      </SafeAreaView>
    </ScreenBackground>
  );
}

function createStyles(c: ThemeColors, theme: ThemeMode) {
  const textColor = theme === 'gold' ? c.authText : c.text;
  return StyleSheet.create({
    container: { flex: 1 },
    scroll: { paddingHorizontal: 20, paddingTop: LOGO_SAFE_TOP + 28, paddingBottom: 40 },
    empty: { alignItems: 'center', paddingVertical: 48, gap: 16 },
    emptyText: { fontSize: 14, color: c.authTextSecondary, textAlign: 'center' },
    grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12 },
    card: {
      width: '48%', backgroundColor: c.authSurface + 'CC', borderRadius: 16, borderWidth: 1, borderColor: c.authBorder,
      padding: 16,
    },
    cardLabel: { fontSize: 12, color: c.authTextSecondary, marginBottom: 6 },
    cardValue: { fontSize: 24, fontWeight: '800', color: textColor },
    cardHint: { fontSize: 11.5, color: c.authTextSecondary, marginTop: 4 },
    info: {
      marginTop: 16, backgroundColor: c.authSurface + 'CC', borderRadius: 16, borderWidth: 1, borderColor: c.authBorder,
      padding: 16, gap: 6,
    },
    infoTitle: { fontSize: 14, fontWeight: '700', color: textColor, marginBottom: 4 },
    infoText: { fontSize: 12.5, color: c.authTextSecondary, lineHeight: 18 },
    primaryBtn: { backgroundColor: c.turquoise, borderRadius: 12, paddingVertical: 12, paddingHorizontal: 20, alignItems: 'center' },
    primaryBtnText: { fontSize: 14, fontWeight: '700', color: c.black },
  });
}
