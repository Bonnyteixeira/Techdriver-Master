import React, { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Animated, Easing, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import { MapPin, Check } from 'lucide-react-native';
import { useTheme, ThemeColors, ThemeMode } from '@shared/theme';
import { ScreenBackground, LOGO_SAFE_TOP, Modal } from '@shared/components';
import { Routes } from '@navigation/routes';
import { getSocket, entrarNaSalaDaCorrida } from '@core/api/socket';
import { rotaDaCorridaPassageiro } from './rotaDaCorrida';
import { rideRequestService, RideStatusDto } from '../services/ride-request.service';
import { passengerService } from '../services/passenger.service';
import { destinoAposCancelamento } from './rideCancelOutcome';
import { MOTIVOS_CANCELAMENTO_BUSCA, interpretarErroCancelamento } from './cancelamentoBusca';
import { ridePaymentService, PagamentoCorridaDto, etapaPagamento } from '../payments/ridePayment.service';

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
  // F3-16 — status REAL do pagamento (antes a etapa era fixa em "validado").
  const [pagamento, setPagamento] = useState<PagamentoCorridaDto | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [cancelling, setCancelling] = useState(false);
  // F4-01 — confirmação com motivo antes de cancelar.
  const [confirmarCancelamento, setConfirmarCancelamento] = useState(false);
  const [motivoCancelamento, setMotivoCancelamento] = useState<string | null>(null);
  const pollAgoraRef = useRef<(() => void) | null>(null);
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
    const sairDaSala = entrarNaSalaDaCorrida(corridaId);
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
        // P0-19 / EST-06 — qualquer status depois da busca tira o
        // passageiro daqui (antes só ACEITO/A_CAMINHO: CHEGOU, EM_ANDAMENTO e
        // FINALIZADA o deixavam preso na tela de busca).
        const rota = rotaDaCorridaPassageiro(data.status);
        if (rota === Routes.PASSENGER_RIDE_ACTIVE) {
          irParaCorridaAceita(corridaId);
          return;
        } else if (data.status === 'CANCELADA') {
          sairPorCancelamento(data.cancelamentoMotivo);
          return;
        } else if (rota === Routes.PASSENGER_RIDE_COMPLETED && !navigatedRef.current) {
          navigatedRef.current = true;
          if (pollRef.current) clearInterval(pollRef.current);
          navigation.replace(rota, { corridaId });
          return;
        }
        const p = await ridePaymentService.getPagamento(corridaId).catch(() => null);
        if (cancelled || !p) return;
        setPagamento(p);
        // P0-04 — recusa confirmada depois (conciliação/webhook): tela de falha
        // com nova tentativa na mesma corrida (TELA-20).
        if (p.podeTentarNovamente && !navigatedRef.current) {
          navigatedRef.current = true;
          if (pollRef.current) clearInterval(pollRef.current);
          navigation.replace(Routes.PASSENGER_PAYMENT_FAILED, { corridaId, metodo: p.metodo, motivo: p.motivoRecusa });
        }
      } catch {
        // rede instável — próximo tick tenta de novo, nunca derruba a tela
      }
    };
    poll();
    pollAgoraRef.current = () => { void poll(); };
    pollRef.current = setInterval(poll, POLL_INTERVAL_MS);

    return () => {
      cancelled = true;
      if (pollRef.current) clearInterval(pollRef.current);
      sairDaSala();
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

  // F4-01 — antes cancelava no primeiro toque e engolia o erro (Home com a
  // corrida ainda viva no servidor). Agora: confirmação com motivo; só sai
  // da tela quando o servidor confirmou; 409/400 (motorista aceitou ou já
  // encerrada) deixa o polling levar à tela certa.
  const abrirConfirmacaoCancelamento = () => {
    if (!corridaId || cancelling) return;
    setMotivoCancelamento(null);
    setConfirmarCancelamento(true);
  };

  const handleCancelar = async () => {
    if (!corridaId || cancelling || !motivoCancelamento) return;
    setConfirmarCancelamento(false);
    setCancelling(true);
    try {
      await rideRequestService.cancelarCorrida(corridaId, 'PASSAGEIRO_CANCELOU', motivoCancelamento);
      navigatedRef.current = true;
      if (pollRef.current) clearInterval(pollRef.current);
      navigation.replace(Routes.PASSENGER_HOME);
    } catch (err) {
      const erro = interpretarErroCancelamento(err);
      setCancelling(false);
      Alert.alert(erro.tipo === 'ESTADO_MUDOU' ? 'Corrida atualizada' : 'Não foi possível cancelar', erro.mensagem);
      if (erro.tipo === 'ESTADO_MUDOU') pollAgoraRef.current?.();
    }
  };

  const convocados = corrida?.motoristasConvocados?.length ?? 0;
  const etapa = etapaPagamento(pagamento?.metodo ?? (corrida?.pagamentoMetodo as any) ?? null, pagamento?.status ?? null);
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
          <Step label={etapa.label} state={etapa.concluida ? 'done' : 'active'} styles={s} />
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
          <TouchableOpacity style={s.cancelBtn} onPress={abrirConfirmacaoCancelamento} disabled={cancelling} activeOpacity={0.8}>
            <Text style={s.cancelBtnText}>{cancelling ? 'Cancelando…' : 'Cancelar solicitação'}</Text>
          </TouchableOpacity>
        </View>

        <Modal
          visible={confirmarCancelamento}
          title="Cancelar a solicitação?"
          message="A busca por motorista será encerrada. Conte pra gente o motivo:"
          onClose={() => setConfirmarCancelamento(false)}
          onConfirm={motivoCancelamento ? handleCancelar : undefined}
          confirmLabel="Cancelar corrida"
          cancelLabel="Continuar buscando"
        >
          {MOTIVOS_CANCELAMENTO_BUSCA.map((motivo) => (
            <TouchableOpacity
              key={motivo}
              style={[s.motivoOpcao, motivoCancelamento === motivo && s.motivoOpcaoSel]}
              onPress={() => setMotivoCancelamento(motivo)}
              activeOpacity={0.8}
              accessibilityRole="radio"
              accessibilityState={{ selected: motivoCancelamento === motivo }}
            >
              <Text style={[s.motivoTexto, motivoCancelamento === motivo && s.motivoTextoSel]}>{motivo}</Text>
            </TouchableOpacity>
          ))}
        </Modal>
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

    motivoOpcao: { borderWidth: 1, borderColor: c.authBorder, borderRadius: 12, paddingVertical: 11, paddingHorizontal: 14, marginBottom: 8 },
    motivoOpcaoSel: { borderColor: c.turquoise, backgroundColor: c.turquoise + '1A' },
    motivoTexto: { fontSize: 13.5, color: c.authTextSecondary },
    motivoTextoSel: { color: textColor, fontWeight: '700' },
  });
}
