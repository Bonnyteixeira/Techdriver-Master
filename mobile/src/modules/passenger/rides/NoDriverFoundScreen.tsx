import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, ActivityIndicator } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import { SearchX } from 'lucide-react-native';
import { ScreenBackground, ScreenHeader, LOGO_SAFE_TOP } from '@shared/components';
import { useTheme, ThemeColors } from '@shared/theme';
import { Routes } from '@navigation/routes';
import { rideRequestService, RideStatusDto } from '../services/ride-request.service';
import { prefillParaTentarDeNovo } from './rideCancelOutcome';

// P0-22 / TELA-21 — PASSENGER_NO_DRIVER_FOUND: a janela de despacho acabou
// sem aceite (CancelamentoMotivo.MOTORISTA_NAO_ENCONTRADO). O backend já
// reverteu o pagamento (reserva da carteira / pré-autorização do cartão);
// aqui o passageiro entende o que houve e tenta de novo com a mesma rota.
// Aberta pela RideTrackingScreen (WS/polling) e pelo toque no push
// NO_DRIVER_FOUND.
export default function NoDriverFoundScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const corridaId = route.params?.corridaId as string | undefined;
  const { colors } = useTheme();
  const s = useMemo(() => createStyles(colors), [colors]);
  const [corrida, setCorrida] = useState<RideStatusDto | null>(null);
  const [carregando, setCarregando] = useState(!!corridaId);

  useEffect(() => {
    if (!corridaId) return;
    rideRequestService.getCorrida(corridaId)
      .then(setCorrida)
      .catch(() => setCorrida(null))
      .finally(() => setCarregando(false));
  }, [corridaId]);

  const prefill = prefillParaTentarDeNovo(corrida);
  const houveCobranca = corrida?.pagamentoMetodo != null && corrida.pagamentoMetodo !== 'DINHEIRO';

  const irParaHome = () => navigation.reset({ index: 0, routes: [{ name: Routes.PASSENGER_HOME }] });
  const tentarDeNovo = () => {
    if (prefill) navigation.replace(Routes.PASSENGER_RIDE_REQUEST, prefill);
    else navigation.replace(Routes.PASSENGER_RIDE_REQUEST);
  };

  return (
    <ScreenBackground>
      <ScrollView contentContainerStyle={s.scroll}>
        <ScreenHeader title="Nenhum motorista disponível" onBack={irParaHome} />
        <View style={s.card}>
          <View style={s.iconRing}><SearchX size={26} color={colors.warning} /></View>
          <Text style={s.title}>Não encontramos motorista agora</Text>
          <Text style={s.body}>Procuramos motoristas perto de você durante todo o tempo de busca, mas nenhum aceitou a corrida.</Text>
          {houveCobranca && (
            <Text style={s.body}>Nenhum valor foi cobrado: a reserva ou pré-autorização do pagamento foi revertida.</Text>
          )}
          {carregando ? (
            <ActivityIndicator color={colors.turquoise} style={s.loading} />
          ) : (
            <TouchableOpacity style={s.btn} onPress={tentarDeNovo} activeOpacity={0.85}>
              <Text style={s.btnText}>{prefill ? 'Tentar de novo' : 'Solicitar nova corrida'}</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity style={s.ghost} onPress={irParaHome}>
            <Text style={s.ghostText}>Voltar ao início</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </ScreenBackground>
  );
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    scroll: { flexGrow: 1, paddingHorizontal: 20, paddingTop: LOGO_SAFE_TOP + 28, paddingBottom: 32 },
    card: { backgroundColor: c.authSurface + 'D9', borderRadius: 20, borderWidth: 1, borderColor: c.authBorder, padding: 22 },
    iconRing: { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center', backgroundColor: c.warning + '1A', borderWidth: 1, borderColor: c.warning + '3D', marginBottom: 16 },
    title: { fontSize: 20, fontWeight: '800', color: c.authText, marginBottom: 8 },
    body: { fontSize: 13.5, color: c.authTextSecondary, lineHeight: 21, marginBottom: 10 },
    loading: { marginVertical: 16 },
    btn: { backgroundColor: c.turquoise, borderRadius: 14, paddingVertical: 15, alignItems: 'center', marginTop: 10 },
    btnText: { color: c.black, fontSize: 15, fontWeight: '800' },
    ghost: { paddingVertical: 12, alignItems: 'center', marginTop: 4 },
    ghostText: { fontSize: 13, fontWeight: '700', color: c.turquoise },
  });
}
