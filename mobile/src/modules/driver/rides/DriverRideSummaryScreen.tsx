import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, ActivityIndicator, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import { spacing, typography, useTheme, ThemeColors } from '@shared/theme';
import { ScreenBackground, ScreenHeader, LOGO_SAFE_TOP } from '@shared/components';
import RideSummaryBreakdown from '../components/RideSummaryBreakdown';
import { rideLifecycleService, ResumoMotorista } from '../services/rideLifecycle.service';

// TELA-32 (DRIVER_RIDE_SUMMARY) — resumo reabrível da corrida finalizada:
// aberto pelo histórico ("Ver resumo da corrida") a qualquer momento depois
// do fechamento. Tudo vem de GET /corridas/:id/resumo-motorista (o que o
// fechamento gravou) — nada recalculado no aparelho.
const FONTE_LABEL: Record<string, string> = {
  TRILHA_GPS: 'trajeto real (GPS da viagem)', ROTA_REAL: 'rota real (mapa)', ESTIMATIVA_LINHA_RETA: 'estimativa (linha reta)',
};
const CRITERIO_LABEL: Record<string, string> = {
  COTACAO: 'preço cotado mantido', TRAJETO_REAL: 'recalculado pelo trajeto real', SEM_COTACAO: 'calculado pelo trajeto real',
};

export default function DriverRideSummaryScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const corridaId: string = route.params?.corridaId;
  const { colors } = useTheme();
  const s = useMemo(() => createStyles(colors), [colors]);
  const [resumo, setResumo] = useState<ResumoMotorista | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    setErro(null);
    try {
      setResumo(await rideLifecycleService.resumoMotorista(corridaId));
    } catch (err) {
      const message = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setErro(typeof message === 'string' ? message : 'Não foi possível carregar o resumo da corrida.');
    }
  }, [corridaId]);

  useEffect(() => { void carregar(); }, [carregar]);

  return (
    <ScreenBackground>
      <SafeAreaView style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
          <ScreenHeader title="Resumo da corrida" subtitle="Valores calculados no fechamento" onBack={() => navigation.goBack()} />
          {!resumo && !erro && <ActivityIndicator color={colors.primary} style={{ marginTop: spacing.xl }} />}
          {erro && (
            <View style={s.erroBox}>
              <Text style={s.erroText}>{erro}</Text>
              <TouchableOpacity onPress={() => void carregar()}><Text style={s.retry}>Tentar de novo</Text></TouchableOpacity>
            </View>
          )}
          {resumo && (
            <View style={{ gap: spacing.md }}>
              <RideSummaryBreakdown resumo={resumo} />
              <View style={s.metaBox}>
                {resumo.trajeto.distanciaKm != null && (
                  <Text style={s.meta}>
                    {String(resumo.trajeto.distanciaKm).replace('.', ',')} km · {resumo.trajeto.duracaoMinutos ?? 0} min
                    {resumo.trajeto.fonteDistancia ? ` — ${FONTE_LABEL[resumo.trajeto.fonteDistancia] ?? resumo.trajeto.fonteDistancia}` : ''}
                  </Text>
                )}
                {resumo.trajeto.criterioValorFinal && (
                  <Text style={s.meta}>Valor final: {CRITERIO_LABEL[resumo.trajeto.criterioValorFinal] ?? resumo.trajeto.criterioValorFinal}</Text>
                )}
              </View>
            </View>
          )}
        </ScrollView>
      </SafeAreaView>
    </ScreenBackground>
  );
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    scroll: { paddingHorizontal: 20, paddingTop: LOGO_SAFE_TOP + 28, paddingBottom: spacing.xl, gap: spacing.md },
    metaBox: { gap: 4, paddingHorizontal: spacing.xs },
    meta: { fontSize: 12, color: c.textSecondary },
    erroBox: { alignItems: 'center', gap: spacing.sm, marginTop: spacing.xl },
    erroText: { fontSize: typography.fontSize.sm, color: c.error, textAlign: 'center' },
    retry: { fontSize: typography.fontSize.sm, color: c.primary, fontWeight: typography.fontWeight.bold },
  });
}
