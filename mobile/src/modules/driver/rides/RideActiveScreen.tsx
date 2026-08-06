import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator, StyleSheet } from 'react-native';
import { useTheme, spacing, radius, typography } from '@shared/theme';
import RideAcceptedContainer from './RideAcceptedContainer';
import RideLifecycleContainer from './RideLifecycleContainer';
import { rideAcceptedService } from '../services/rideAccepted.service';
import { RideAcceptedDto } from '../types/rideAccepted.types';

// Decide, a partir do status REAL da corrida aceita (GET /corridas/aceita-atual),
// entre o Card 02 (MOTORISTA_ACEITO — ou nenhuma corrida ainda, tratado pelo
// próprio RideAcceptedContainer) e o ciclo operacional completo, Estados
// 03–10 (MOTORISTA_A_CAMINHO/CHEGOU/EM_ANDAMENTO — RideLifecycleContainer).
// Nenhum estado aqui é mockado: toda a árvore abaixo fala com o backend real.
export default function RideActiveScreen() {
  const { colors } = useTheme();
  const [ride, setRide] = useState<RideAcceptedDto | null | undefined>(undefined);
  // Distingue "sem corrida ativa mesmo" (fetchFailed=false, ride=null) de
  // "a busca falhou" (fetchFailed=true) — antes as duas caíam no mesmo
  // `.catch(() => null)` silencioso, e uma falha de rede bem no instante do
  // aceite (relato real: motorista aceita e não vê mais nenhuma tela do
  // fluxo) ficava indistinguível de "realmente não há corrida", sem nenhum
  // jeito visível de tentar de novo.
  const [fetchFailed, setFetchFailed] = useState(false);

  const load = useCallback(async () => {
    setFetchFailed(false);
    try {
      const data = await rideAcceptedService.getAtual();
      setRide(data);
    } catch {
      setFetchFailed(true);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (ride === undefined && !fetchFailed) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background }}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (fetchFailed) {
    return (
      <View style={[styles.centerWrap, { backgroundColor: colors.background }]}>
        <Text style={[styles.errorTitle, { color: colors.text }]}>Não foi possível carregar a corrida</Text>
        <Text style={[styles.errorSubtitle, { color: colors.textSecondary }]}>Verifique sua conexão e tente novamente.</Text>
        <TouchableOpacity
          style={[styles.retryBtn, { backgroundColor: colors.turquoise }]}
          onPress={() => void load()}
          activeOpacity={0.85}
        >
          <Text style={[styles.retryBtnText, { color: colors.textInverse }]}>Tentar novamente</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (ride && ride.status !== 'MOTORISTA_ACEITO') {
    return <RideLifecycleContainer initialRide={ride} />;
  }

  return <RideAcceptedContainer initialRide={ride} onEnRoute={setRide} />;
}

const styles = StyleSheet.create({
  centerWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.xl, gap: spacing.sm },
  errorTitle: { fontSize: typography.fontSize.md, fontWeight: typography.fontWeight.bold, textAlign: 'center' },
  errorSubtitle: { fontSize: typography.fontSize.sm, textAlign: 'center' },
  retryBtn: { marginTop: spacing.sm, borderRadius: radius.full, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
  retryBtnText: { fontSize: typography.fontSize.sm, fontWeight: typography.fontWeight.bold },
});
