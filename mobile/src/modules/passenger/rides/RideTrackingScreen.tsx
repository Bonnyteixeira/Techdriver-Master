import React, { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Animated, Easing, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import { MapPin, Check } from 'lucide-react-native';
import { useTheme, ThemeColors, ThemeMode } from '@shared/theme';
import { ScreenBackground, LOGO_SAFE_TOP } from '@shared/components';
import { Routes } from '@navigation/routes';
import { getSocket, connectSocket } from '@core/api/socket';
import { rideRequestService, RideStatusDto } from '../services/ride-request.service';
import { passengerService } from '../services/passenger.service';
import { destinoAposCancelamento } from './rideCancelOutcome';

const POLL_INTERVAL_MS = 4000;

function fmtElapsed(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

type StepState = 'done' | 'active' | 'pending';

function Step({ label, state, styles: s }: { label: string; state: StepState; styles: ReturnType<typeof createStyles> }) {
  return (
    <View style={s.stepRow}>
      <View style={[s.stepIcon, state === 'done' && s.stepIconDone, state === 'active' && s.stepIconActive]}>
        {state === 'done' ? <Check size={12} color="#000" /> : state === 'active' ? <View style={s.stepDotPulse} /> : <View style={s.stepDot} />}
      </View>
      <Text style={[s.stepLabel, state !== 'pending' && s.stepLabelActive]}>{label}</Text>
    </View>
  );
}

export default function RideTrackingScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { colors, theme } = useTheme();
  const s = createStyles(colors, theme);
  const corridaId: string = route.params?.corridaId;

  const [corrida, setCorrida] = useState<RideStatusDto | null>(null);
  const [nearbyCount, setNearbyCount] = useState<number | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [cancelling, setCancelling] = useState(false);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const navigatedRef = useRef(false);

  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.loop(
      Animated.timing(pulse, { toValue: 1, duration: 1800, easing: Easing.out(Easing.ease), useNativeDriver: true }),
    ).start();
  }, [pulse]);

  useEffect(() => {
    const id = setInterval(() => setElapsed((e) => e + 1), 1000);
    return () => clearInterval(id);
  }, []);

  // P0-22 / EST-03 — antes todo cancelamento caía na Home sem explicação;
  // "sem motorista" agora abre PASSENGER_NO_DRIVER_FOUND e os demais motivos
  // (motorista/operação) mostram o porquê.
  const sairPorCancelamento = (motivo: string | null | undefined) => {
    if (navigatedRef.current) return;
    navigatedRef.current = true;
    if (pollRef.current) clearInterval(pollRef.current);
    const destino = destinoAposCancelamento(motivo);
    if (destino.tipo === 'SEM_MOTORISTA') {
      navigation.replace(Routes.PASSENGER_NO_DRIVER_FOUND, { corridaId });
      return;
    }
    navigation.replace(Routes.PASSENGER_HOME);
    if (destino.aviso) Alert.alert('Corrida cancelada', destino.aviso);
  };

  const irParaCorridaAceita = (id: string) => {
    if (navigatedRef.current) return;
    navigatedRef.current = true;
    if (pollRef.current) clearInterval(pollRef.current);
    navigation.replace(Routes.PASSENGER_RIDE_ACTIVE, { corridaId: id });
  };

  // Fonte de verdade continua sendo o polling (mesmo espírito já usado do
  // lado motorista) — o socket só acelera a transição quando chega a tempo.
  useEffect(() => {
    if (!corridaId) return undefined;
    let cancelled = false;

    const socket = getSocket();
    connectSocket();
    socket.emit('ride.join', { rideId: corridaId });
    const handleAccepted = (evt: { corridaId: string }) => {
      if (evt.corridaId === corridaId) irParaCorridaAceita(corridaId);
    };
    const handleCancelled = (evt: { corridaId: string; motivo?: string | null }) => {
      if (evt.corridaId === corridaId) sairPorCancelamento(evt.motivo);
    };
    socket.on('ride.accepted', handleAccepted);
    socket.on('ride.cancelled', handleCancelled);

    const poll = async () => {
      try {
        const data = await rideRequestService.getCorrida(corridaId);
        if (cancelled) return;
        setCorrida(data);
        if (data.status === 'MOTORISTA_ACEITO' || data.status === 'MOTORISTA_A_CAMINHO') {
          irParaCorridaAceita(corridaId);
        } else if (data.status === 'CANCELADA') {
          sairPorCancelamento(data.cancelamentoMotivo);
        }
      } catch {
        // rede instável — próximo tick tenta de novo, nunca derruba a tela
      }
    };
    poll();
    pollRef.current = setInterval(poll, POLL_INTERVAL_MS);

    return () => {
      cancelled = true;
      if (pollRef.current) clearInterval(pollRef.current);
      socket.emit('ride.leave', { rideId: corridaId });
      socket.off('ride.accepted', handleAccepted);
      socket.off('ride.cancelled', handleCancelled);
    };
  }, [corridaId]);

  // Motoristas próximos reais (mesmo endpoint da Home) — só pra dar a
  // sensação de "a plataforma está trabalhando" com um número real, nunca
  // inventado. Buscado uma vez com a origem da corrida.
  useEffect(() => {
    if (!corrida?.origemLat || !corrida?.origemLng) return;
    passengerService.getNearbyDrivers(corrida.origemLat, corrida.origemLng)
      .then((list) => setNearbyCount(list.length))
      .catch(() => {});
  }, [corrida?.origemLat, corrida?.origemLng]);

  const handleCancelar = async () => {
    if (!corridaId || cancelling) return;
    setCancelling(true);
    try {
      await rideRequestService.cancelarCorrida(corridaId, 'PASSAGEIRO_CANCELOU');
    } catch {
      // segue pra Home mesmo se a chamada falhar — não trava o passageiro
    } finally {
      navigatedRef.current = true;
      navigation.replace(Routes.PASSENGER_HOME);
    }
  };

  const convocados = corrida?.motoristasConvocados?.length ?? 0;
  // EST-07 — cartão em pré-autorização: o passo do pagamento ainda está ativo.
  const aguardandoPagamento = corrida?.status === 'AGUARDANDO_PAGAMENTO';
  const buscando = !corrida || corrida.status === 'SOLICITADA' || aguardandoPagamento || corrida.status === 'BUSCANDO_MOTORISTA';
  // Missão Enterprise Gold Final (achado M) — Regra Operacional
  // `exigirAprovacaoOperacional`: enquanto pendente, iniciarDespacho() nunca
  // roda o motor automático (ver CorridasService), então `motoristasConvocados`
  // fica vazio pra sempre até um MANAGER/TENANT_ADMIN aprovar pelo Painel
  // Master. Sem este estado dedicado, a tela mostraria "Nenhum motorista
  // encontrado" indefinidamente — mentindo sobre o motivo real da espera.
  const aguardandoAprovacaoOperacional = corrida?.aprovacaoOperacionalStatus === 'PENDENTE';
  const semMotoristaEncontrado = !aguardandoAprovacaoOperacional
    && !!corrida && corrida.status === 'BUSCANDO_MOTORISTA' && corrida.motoristasConvocados != null && convocados === 0;

  const scale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 2.2] });
  const opacity = pulse.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0.5, 0.15, 0] });

  return (
    <ScreenBackground>
      <SafeAreaView style={s.container}>
        <View style={s.header}>
          <Text style={s.title}>{aguardandoAprovacaoOperacional ? 'Aguardando aprovação' : 'Procurando seu motorista'}</Text>
          <Text style={s.subtitle}>
            {aguardandoAprovacaoOperacional
              ? 'Um dos serviços desta corrida precisa de aprovação da operação antes de buscarmos um motorista.'
              : 'Estamos localizando o melhor motorista para sua viagem.'}
          </Text>
        </View>

        <View style={s.radarWrap}>
          <Animated.View style={[s.radarRing, { transform: [{ scale }], opacity }]} />
          <View style={s.radarCenter}>
            <MapPin size={28} color={colors.turquoise} />
          </View>
        </View>

        <Text style={s.timer}>{fmtElapsed(elapsed)}</Text>

        {nearbyCount != null && (
          <View style={s.nearbyPill}>
            <Text style={s.nearbyText}>Motoristas disponíveis próximos: <Text style={s.nearbyCount}>{nearbyCount}</Text></Text>
          </View>
        )}

        <View style={s.stepsCard}>
          <Step label="Corrida criada" state="done" styles={s} />
          <Step label={aguardandoPagamento ? 'Validando pagamento' : 'Pagamento validado'} state={aguardandoPagamento ? 'active' : 'done'} styles={s} />
          <Step
            label={aguardandoAprovacaoOperacional ? 'Aprovação operacional' : 'Procurando motorista'}
            state={aguardandoPagamento ? 'pending' : aguardandoAprovacaoOperacional ? 'active' : buscando ? 'active' : 'done'}
            styles={s}
          />
          <Step label="Aguardando aceite" state={convocados > 0 ? 'active' : 'pending'} styles={s} />
        </View>

        {aguardandoAprovacaoOperacional && (
          <Text style={s.warnText}>A busca por motorista só começa depois que a operação aprovar esta corrida. Você pode cancelar quando quiser.</Text>
        )}
        {semMotoristaEncontrado && (
          <Text style={s.warnText}>Nenhum motorista encontrado por perto ainda. Continuamos tentando — você pode cancelar quando quiser.</Text>
        )}

        <View style={s.footer}>
          <TouchableOpacity style={s.cancelBtn} onPress={handleCancelar} disabled={cancelling} activeOpacity={0.8}>
            <Text style={s.cancelBtnText}>{cancelling ? 'Cancelando…' : 'Cancelar solicitação'}</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    </ScreenBackground>
  );
}

function createStyles(c: ThemeColors, theme: ThemeMode) {
  const textColor = theme === 'gold' ? c.authText : c.text;
  const accentText = theme === 'gold' ? c.authText : c.turquoiseText;
  return StyleSheet.create({
    container: { flex: 1, alignItems: 'center' },
    header: { paddingHorizontal: 24, paddingTop: LOGO_SAFE_TOP + 24, alignItems: 'center', marginBottom: 8 },
    title: { fontSize: 20, fontWeight: '700', color: textColor, textAlign: 'center' },
    subtitle: { fontSize: 13, color: c.authTextSecondary, marginTop: 6, textAlign: 'center' },

    radarWrap: { width: 140, height: 140, alignItems: 'center', justifyContent: 'center', marginTop: 32, marginBottom: 12 },
    radarRing: {
      position: 'absolute', width: 64, height: 64, borderRadius: 32,
      backgroundColor: c.turquoise,
    },
    radarCenter: {
      width: 64, height: 64, borderRadius: 32, backgroundColor: c.authSurface,
      borderWidth: 1.5, borderColor: c.turquoise, alignItems: 'center', justifyContent: 'center',
      shadowColor: c.turquoise, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.4, shadowRadius: 10, elevation: 6,
    },

    timer: { fontSize: 15, fontWeight: '700', color: c.authTextSecondary, letterSpacing: 1, marginBottom: 18 },

    nearbyPill: {
      backgroundColor: c.authSurface, borderWidth: 1, borderColor: c.authBorder,
      borderRadius: 999, paddingHorizontal: 16, paddingVertical: 9, marginBottom: 24,
    },
    nearbyText: { fontSize: 12.5, color: c.authTextSecondary },
    nearbyCount: { color: accentText, fontWeight: '700' },

    stepsCard: {
      width: '86%', backgroundColor: c.authSurface, borderRadius: 16, borderWidth: 1, borderColor: c.authBorder,
      paddingVertical: 14, paddingHorizontal: 18, gap: 14,
    },
    stepRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    stepIcon: {
      width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, borderColor: c.authBorder,
      alignItems: 'center', justifyContent: 'center',
    },
    stepIconDone: { backgroundColor: c.turquoise, borderColor: c.turquoise },
    stepIconActive: { borderColor: c.turquoise },
    stepDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: c.authBorder },
    stepDotPulse: { width: 6, height: 6, borderRadius: 3, backgroundColor: c.turquoise },
    stepLabel: { fontSize: 13.5, color: c.authTextSecondary },
    stepLabelActive: { color: textColor, fontWeight: '600' },

    warnText: { fontSize: 12.5, color: c.warning, textAlign: 'center', marginTop: 18, marginHorizontal: 30 },

    footer: { position: 'absolute', bottom: 32, left: 24, right: 24 },
    cancelBtn: {
      backgroundColor: c.authSurface, borderRadius: 14, paddingVertical: 15, alignItems: 'center',
      borderWidth: 1, borderColor: c.error,
    },
    cancelBtnText: { fontSize: 14, fontWeight: '700', color: c.error },
  });
}
