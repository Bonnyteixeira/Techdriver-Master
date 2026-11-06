import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, StyleSheet, TouchableOpacity, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import MapView, { Marker, PROVIDER_GOOGLE } from 'react-native-maps';
import { useNavigation } from '@react-navigation/native';
import { Routes } from '@navigation/routes';
import { useTheme, spacing, ThemeColors } from '@shared/theme';
import { DARK_MAP_STYLE } from '@shared/theme/mapStyle';
import { SosButton } from '@shared/components';
import EnRouteCard from '../components/EnRouteCard';
import ArrivedCard from '../components/ArrivedCard';
import WaitingPassengerCard from '../components/WaitingPassengerCard';
import RideInProgressCard from '../components/RideInProgressCard';
import ParadaCard from '../components/ParadaCard';
import RideFinishCard from '../components/RideFinishCard';
import RideRatingScreen from '../components/RideRatingScreen';
import DriverCashCollectionScreen from '../components/DriverCashCollectionScreen';
import RideQuickActionsSheets from '../components/RideQuickActionsSheets';
import { RideAcceptedDto } from '../types/rideAccepted.types';
import {
  rideLifecycleService, CorridaRaw, montarPayloadFinalizar, precisaConfirmarDinheiro, finalizarJaConcluido, corridaDoResumo, ResumoMotorista,
} from '../services/rideLifecycle.service';
import { driverLocationService, DriverCoords } from '../services/driverLocation.service';
import { useDriverLocationTracking } from './useDriverLocationTracking';
import { useRideSocket, RideCancelledEvent } from './useRideSocket';
import { disconnectSocketIfIdle } from '@core/api/socket';
import { useRideQuickActions } from './useRideQuickActions';
import { useDriverStore } from '../store/driver.store';

const ARRIVED_CONFIRMATION_MS = 3000;

type Phase = 'en_route' | 'arrived' | 'waiting' | 'in_progress' | 'parada' | 'finish' | 'rating';

// Dinâmica de paradas — sub-estado de EM_ANDAMENTO (não um CorridaStatus
// novo, ver corrida.entity.ts): enquanto existir alguma parada não concluída,
// a corrida visita paradas em ordem antes de poder ir pra "in_progress"/
// "finish" — mesmo raciocínio de sequência já validado no backend
// (CorridasService.validarParadaIndex).
function phaseFromRide(ride: RideAcceptedDto, justArrived: boolean, finishTriggered: boolean): Phase {
  if (ride.status === 'MOTORISTA_A_CAMINHO') return 'en_route';
  if (ride.status === 'MOTORISTA_CHEGOU') return justArrived ? 'arrived' : 'waiting';
  if (ride.status === 'EM_ANDAMENTO') {
    if (ride.paradas.some((p) => !p.concluidaAt)) return 'parada';
    return (finishTriggered || ride.destinoReadyAt != null) ? 'finish' : 'in_progress';
  }
  return 'in_progress';
}

// Estados 03–10 do ciclo operacional da corrida — sucessor real de
// LegacyRideLifecycleScreen. Todas as transições chamam
// backend/src/corridas/corridas.controller.ts de verdade (nada é simulado
// localmente); WebSocket (useRideSocket) e polling do próprio backend
// (TrackingService) mantêm arrivedAt/waitingStartedAt/destinoReadyAt em dia.
export default function RideLifecycleContainer({ initialRide }: { initialRide: RideAcceptedDto }) {
  const navigation = useNavigation<any>();
  const { colors, theme } = useTheme();
  const isDarkStyle = theme === 'dark' || theme === 'gold';
  const s = createStyles(colors);
  const setAcceptedRide = useDriverStore((st) => st.setAcceptedRide);

  const [ride, setRide] = useState<RideAcceptedDto>(initialRide);
  const [justArrived, setJustArrived] = useState(false);
  const [finishTriggered, setFinishTriggered] = useState(false);
  const [driverPos, setDriverPos] = useState<DriverCoords | null>(null);
  const [finalizedCorrida, setFinalizedCorrida] = useState<CorridaRaw | null>(null);
  // RN-064 / TELA-31 — confirmação do recebimento em dinheiro.
  const [registrandoDinheiro, setRegistrandoDinheiro] = useState(false);
  const [resumo, setResumo] = useState<ResumoMotorista | null>(null);
  const [dinheiroErro, setDinheiroErro] = useState<string | null>(null);
  const [confirmandoChegada, setConfirmandoChegada] = useState(false);
  const [confirmandoParada, setConfirmandoParada] = useState(false);
  const [iniciando, setIniciando] = useState(false);
  // Missão Enterprise Gold Final (achado M) — antes, um 400 em iniciar()
  // (ex.: exigirConfirmacaoPassageiro pendente) era engolido em silêncio: o
  // botão só "resetava" sem explicar nada ao motorista.
  const [iniciarError, setIniciarError] = useState<string | null>(null);
  const [cancelando, setCancelando] = useState(false);
  const [finalizando, setFinalizando] = useState(false);
  const [finalizarError, setFinalizarError] = useState<string | null>(null);
  const [avaliando, setAvaliando] = useState(false);
  const mapRef = useRef<MapView>(null);

  const qa = useRideQuickActions(ride);
  const phase = phaseFromRide(ride, justArrived, finishTriggered);

  useEffect(() => { setAcceptedRide(ride); }, [ride, setAcceptedRide]);

  // Estado 04→05 — o card "Você chegou!" fica alguns segundos e dá lugar ao
  // contador de espera, que é quem realmente persiste na tela.
  useEffect(() => {
    if (phase !== 'arrived') return undefined;
    const timer = setTimeout(() => setJustArrived(false), ARRIVED_CONFIRMATION_MS);
    return () => clearTimeout(timer);
  }, [phase]);

  const handleCancelled = useCallback((_evt: RideCancelledEvent) => {
    setAcceptedRide(null);
    disconnectSocketIfIdle();
    navigation.reset({ index: 0, routes: [{ name: Routes.DRIVER_HOME }] });
  }, [navigation, setAcceptedRide]);

  const { nearPickup, rideFinishing, nearStopIndex } = useRideSocket(ride.corridaId, handleCancelled);
  useEffect(() => { if (rideFinishing) setFinishTriggered(true); }, [rideFinishing]);

  useDriverLocationTracking({
    ativo: phase !== 'rating',
    driverId: ride.motoristaId,
    tenantId: ride.tenantId,
    rideId: ride.corridaId,
    onPosition: setDriverPos,
  });

  const finish = useCallback(() => {
    setAcceptedRide(null);
    disconnectSocketIfIdle();
    navigation.reset({ index: 0, routes: [{ name: Routes.DRIVER_HOME }] });
  }, [navigation, setAcceptedRide]);

  const handleChegar = async () => {
    setConfirmandoChegada(true);
    try {
      const coords = await driverLocationService.getCurrentPositionSafe();
      await rideLifecycleService.chegar(ride.corridaId, coords?.latitude, coords?.longitude);
      setRide((r) => ({
        ...r, status: 'MOTORISTA_CHEGOU',
        arrivedAt: new Date().toISOString(), waitingStartedAt: new Date().toISOString(),
      }));
      setJustArrived(true);
    } catch {
      // Falha isolada de rede — o motorista pode tentar de novo, sem travar a tela.
    } finally {
      setConfirmandoChegada(false);
    }
  };

  const handleIniciar = async () => {
    setIniciando(true);
    setIniciarError(null);
    try {
      await rideLifecycleService.iniciar(ride.corridaId);
      setRide((r) => ({ ...r, status: 'EM_ANDAMENTO' }));
    } catch (err) {
      // Missão Enterprise Gold Final (achado M) — mensagem real do backend
      // (ex.: "...exige confirmação do passageiro...") em vez de engolir o
      // erro em silêncio; sem travar a tela, o motorista pode tentar de novo.
      setIniciarError((err as { response?: { data?: { message?: string } } })?.response?.data?.message ?? 'Não foi possível iniciar a corrida agora. Tente novamente.');
    } finally {
      setIniciando(false);
    }
  };

  const handleChegarNaParada = async (index: number) => {
    setConfirmandoParada(true);
    try {
      await rideLifecycleService.chegarNaParada(ride.corridaId, index);
      setRide((r) => {
        const paradas = [...r.paradas];
        paradas[index] = { ...paradas[index], chegadaAt: new Date().toISOString() };
        return { ...r, paradas };
      });
    } catch {
      // Falha isolada de rede — o motorista pode tentar de novo, sem travar a tela.
    } finally {
      setConfirmandoParada(false);
    }
  };

  const handleConcluirParada = async (index: number) => {
    setConfirmandoParada(true);
    try {
      await rideLifecycleService.concluirParada(ride.corridaId, index);
      setRide((r) => {
        const paradas = [...r.paradas];
        paradas[index] = { ...paradas[index], concluidaAt: new Date().toISOString() };
        return { ...r, paradas };
      });
    } catch {
      // idem — sem travar a tela.
    } finally {
      setConfirmandoParada(false);
    }
  };

  const handleCancelarAusencia = async () => {
    setCancelando(true);
    try {
      await rideLifecycleService.cancelarPorAusencia(ride.corridaId);
      finish();
    } catch {
      setCancelando(false);
    }
  };

  const handleFinalizar = async (pedagios: number) => {
    setFinalizando(true);
    setFinalizarError(null);
    try {
      // P0-10 / F6-03 — antes ia a ESTIMATIVA do aceite (metricas) como
      // distância/duração reais; agora o servidor mede o trajeto.
      const corrida = await rideLifecycleService.finalizar(ride.corridaId, montarPayloadFinalizar(pedagios));
      setFinalizedCorrida(corrida);
      void carregarResumo();
    } catch (err) {
      // F6-01 — 409 "já finalizada" no retry (a 1ª resposta se perdeu) é
      // SUCESSO: reabre o resumo do servidor em vez de mostrar erro.
      if (finalizarJaConcluido(err)) {
        const r = await carregarResumo();
        if (r) {
          setFinalizedCorrida(corridaDoResumo(r, ride));
          return;
        }
      }
      // Achado real em teste de dispositivo real (2026-09) — `valorTotal` era
      // enviado aqui mas o DTO real (FinalizarCorridaDto, C-09) o proíbe
      // explicitamente (`class-validator` com whitelist) desde que o backend
      // passou a sempre recalcular o valor pelo PricingEngine; todo tentativa
      // real de "Finalizar Corrida" vinha recebendo 400 e o catch vazio
      // escondia isso do motorista — o botão parecia simplesmente não
      // responder. Removido o campo, e agora (mesmo padrão do achado M em
      // handleIniciar acima) qualquer outra falha real fica visível.
      const message = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setFinalizarError(typeof message === 'string' ? message : 'Não foi possível finalizar a corrida. Tente novamente.');
    } finally {
      setFinalizando(false);
    }
  };

  // TELA-32 — resumo montado pelo servidor (linhas que somam o total).
  const carregarResumo = async (): Promise<ResumoMotorista | null> => {
    try {
      const r = await rideLifecycleService.resumoMotorista(ride.corridaId);
      setResumo(r);
      return r;
    } catch {
      return null; // a tela cai nos totais gravados (corrida), nunca na estimativa
    }
  };

  const handleConfirmarDinheiro = async (payload: { recebido: boolean; valorRecebido?: number }) => {
    if (!finalizedCorrida) return;
    setRegistrandoDinheiro(true);
    setDinheiroErro(null);
    try {
      const atualizada = await rideLifecycleService.confirmarDinheiro(ride.corridaId, payload);
      setFinalizedCorrida((c) => ({ ...(c as CorridaRaw), ...atualizada }));
      void carregarResumo();
    } catch (err) {
      const message = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setDinheiroErro(typeof message === 'string' ? message : 'Não foi possível registrar o recebimento. Tente novamente.');
    } finally {
      setRegistrandoDinheiro(false);
    }
  };

  const handleAvaliar = async (score: number, comentario?: string, tags?: string[]) => {
    setAvaliando(true);
    try {
      await rideLifecycleService.avaliar(ride.corridaId, score, comentario, tags);
      finish();
    } catch {
      setAvaliando(false);
    }
  };

  const destCoords = ride.destinoLat != null && ride.destinoLng != null
    ? { latitude: Number(ride.destinoLat), longitude: Number(ride.destinoLng) } : null;
  const origemCoords = ride.origemLat != null && ride.origemLng != null
    ? { latitude: Number(ride.origemLat), longitude: Number(ride.origemLng) } : null;
  const paradaAtualIndex = ride.paradas.findIndex((p) => !p.concluidaAt);
  const paradaAtual = paradaAtualIndex !== -1 ? ride.paradas[paradaAtualIndex] : null;
  const paradaCoords = paradaAtual && paradaAtual.lat != null && paradaAtual.lng != null
    ? { latitude: Number(paradaAtual.lat), longitude: Number(paradaAtual.lng) } : null;
  const focusCoords = phase === 'parada'
    ? (paradaCoords ?? destCoords)
    : (phase === 'in_progress' || phase === 'finish' ? destCoords : origemCoords);

  if (precisaConfirmarDinheiro(finalizedCorrida)) {
    return (
      <DriverCashCollectionScreen corrida={finalizedCorrida!} enviando={registrandoDinheiro} erro={dinheiroErro} onConfirmar={handleConfirmarDinheiro} />
    );
  }

  if (phase === 'rating' || finalizedCorrida) {
    return (
      <RideRatingScreen ride={ride} corrida={finalizedCorrida!} resumo={resumo} enviando={avaliando} onAvaliar={handleAvaliar} onPular={finish} />
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <MapView
        ref={mapRef}
        provider={PROVIDER_GOOGLE}
        style={StyleSheet.absoluteFill}
        initialRegion={focusCoords ? { ...focusCoords, latitudeDelta: 0.02, longitudeDelta: 0.02 } : undefined}
        customMapStyle={isDarkStyle ? DARK_MAP_STYLE : []}
        showsUserLocation
        showsMyLocationButton={false}
        toolbarEnabled={false}
      >
        {origemCoords && (phase === 'en_route' || phase === 'arrived' || phase === 'waiting') && (
          <Marker coordinate={origemCoords} title="Embarque" description={ride.origemEndereco} />
        )}
        {destCoords && (phase === 'in_progress' || phase === 'finish') && (
          <Marker coordinate={destCoords} title="Destino" description={ride.destinoEndereco} pinColor={colors.turquoise} />
        )}
        {paradaCoords && phase === 'parada' && (
          <Marker coordinate={paradaCoords} title={`Parada ${paradaAtualIndex + 1}`} description={paradaAtual?.endereco} pinColor={colors.warning} />
        )}
        {driverPos && (
          <Marker coordinate={{ latitude: driverPos.latitude, longitude: driverPos.longitude }} title="Você" pinColor={colors.primary} />
        )}
      </MapView>

      <SafeAreaView style={s.floatingSafe} pointerEvents="box-none">
        <View style={s.floatingCol}>
          <FloatingButton icon="💬" onPress={() => qa.setSheet('mensagens')} colors={colors} />
          <FloatingButton icon="📞" onPress={qa.handleLigar} disabled={!ride.passageiro.phone} colors={colors} />
          <SosButton onPress={() => navigation.navigate(Routes.DRIVER_SOS)} />
          <FloatingButton icon="🧭" onPress={() => qa.setSheet('navegar')} colors={colors} />
        </View>
      </SafeAreaView>

      <View style={s.cardWrap} pointerEvents="box-none">
        {phase === 'en_route' && (
          <EnRouteCard ride={ride} confirmando={confirmandoChegada} pertoDoEmbarque={nearPickup} onChegar={handleChegar} />
        )}
        {phase === 'arrived' && <ArrivedCard ride={ride} />}
        {phase === 'waiting' && (
          <WaitingPassengerCard
            ride={ride} iniciando={iniciando} cancelando={cancelando} iniciarError={iniciarError}
            onIniciar={handleIniciar} onCancelarAusencia={handleCancelarAusencia}
          />
        )}
        {phase === 'parada' && paradaAtual && (
          <ParadaCard
            parada={paradaAtual} index={paradaAtualIndex} total={ride.paradas.length}
            pertoDaParada={nearStopIndex === paradaAtualIndex} confirmando={confirmandoParada}
            onChegar={() => handleChegarNaParada(paradaAtualIndex)}
            onConcluir={() => handleConcluirParada(paradaAtualIndex)}
          />
        )}
        {phase === 'in_progress' && (
          <RideInProgressCard ride={ride} onFinalizarAgora={() => setFinishTriggered(true)} />
        )}
        {phase === 'finish' && (
          <RideFinishCard ride={ride} finalizando={finalizando} finalizarError={finalizarError} onFinalizar={handleFinalizar} />
        )}
      </View>

      <RideQuickActionsSheets qa={qa} />
    </View>
  );
}

function FloatingButton({ icon, onPress, disabled, colors }: { icon: string; onPress: () => void; disabled?: boolean; colors: ThemeColors }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled}
      activeOpacity={0.8}
      style={[floatingBtnStyle.btn, { backgroundColor: colors.card, borderColor: colors.cardBorder, opacity: disabled ? 0.4 : 1 }]}
    >
      <Text style={{ fontSize: 22 }}>{icon}</Text>
    </TouchableOpacity>
  );
}

const floatingBtnStyle = StyleSheet.create({
  btn: { width: 52, height: 52, borderRadius: 26, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    cardWrap: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: spacing.md, paddingBottom: spacing.lg },
    floatingSafe: { position: 'absolute', top: 0, right: 0, bottom: 0, alignItems: 'flex-end' },
    floatingCol: { gap: spacing.sm, marginTop: spacing.xl, marginRight: spacing.md },
  });
}
