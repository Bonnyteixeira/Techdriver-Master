import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, StyleSheet, TouchableOpacity, Text, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import MapView, { Marker, Polyline, PROVIDER_GOOGLE } from 'react-native-maps';
import { useNavigation } from '@react-navigation/native';
import { Routes } from '@navigation/routes';
import { useTheme, spacing, ThemeColors } from '@shared/theme';
import { DARK_MAP_STYLE } from '@shared/theme/mapStyle';
import { SosButton, LOGO_SAFE_TOP } from '@shared/components';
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
import { EntradaEmbarque, corpoIniciar } from './embarque';
import CancelarCorridaModal from '@modules/shared/ride-cancel/CancelarCorridaModal';
import { rideAcceptedService } from '../services/rideAccepted.service';
import { decodificarPolyline } from './navegacao';
import { mensagemDoServidor } from '@shared/utils/falhaDeCarga';
import { useFilaOffline } from '../offline/useFilaOffline';
import { AcaoPendente, classificarFalha, ehFalhaDeRede } from '../offline/filaAcoesCorrida';
import { ETA_INTERVALO_MS, EtaCorrida, textoEta } from '@modules/passenger/rides/etaCorrida';
import { recolhidoAposMudanca, tituloDaFase } from './cardRecolhivel';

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
  const [chegarError, setChegarError] = useState<string | null>(null);
  const [confirmandoParada, setConfirmandoParada] = useState(false);
  const [iniciando, setIniciando] = useState(false);
  // Missão Enterprise Gold Final (achado M) — antes, um 400 em iniciar()
  // (ex.: exigirConfirmacaoPassageiro pendente) era engolido em silêncio: o
  // botão só "resetava" sem explicar nada ao motorista.
  const [iniciarError, setIniciarError] = useState<string | null>(null);
  const [cancelando, setCancelando] = useState(false);
  const [folhaCancelar, setFolhaCancelar] = useState(false);
  // F5-02 / F5-08 — ETA e rota real até o alvo da fase.
  const [eta, setEta] = useState<EtaCorrida | null>(null);
  const [finalizando, setFinalizando] = useState(false);
  const [finalizarError, setFinalizarError] = useState<string | null>(null);
  const [avaliando, setAvaliando] = useState(false);
  const mapRef = useRef<MapView>(null);

  const qa = useRideQuickActions(ride);
  const phase = phaseFromRide(ride, justArrived, finishTriggered);

  // F5-09 / PRD mobile §14.3 — o card da etapa pode ser recolhido numa barra
  // fina para o mapa em tela cheia ficar livre; fase nova reabre o card.
  const [cardRecolhido, setCardRecolhido] = useState(false);
  const faseAnteriorRef = useRef<string | null>(null);
  useEffect(() => {
    setCardRecolhido((atual) => recolhidoAposMudanca(faseAnteriorRef.current, phase, atual));
    faseAnteriorRef.current = phase;
  }, [phase]);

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

  const comEta = ride.status === 'MOTORISTA_ACEITO' || ride.status === 'MOTORISTA_A_CAMINHO' || ride.status === 'EM_ANDAMENTO';
  const paradasPendentes = ride.paradas.filter((p) => !p.concluidaAt).length;
  useEffect(() => {
    if (!comEta) { setEta(null); return undefined; }
    let vivo = true;
    const buscar = () => rideAcceptedService.getEta(ride.corridaId).then((e) => vivo && setEta(e)).catch(() => {});
    void buscar();
    const t = setInterval(buscar, ETA_INTERVALO_MS);
    return () => { vivo = false; clearInterval(t); };
  }, [ride.corridaId, comEta, ride.status, paradasPendentes]);
  const rotaNoMapa = useMemo(() => decodificarPolyline(eta?.polyline), [eta?.polyline]);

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

  // T-03 / P1-17 — fila offline: a ação feita sem rede é guardada e
  // reenviada ao reconectar (409 = já aplicada). O card segue em frente.
  const executarPendente = useCallback(async (acao: AcaoPendente) => {
    const p = acao.payload as any;
    if (acao.tipo === 'CHEGAR') return rideLifecycleService.chegar(acao.corridaId, p.lat, p.lng);
    if (acao.tipo === 'INICIAR') return rideLifecycleService.iniciar(acao.corridaId, p);
    const corrida = await rideLifecycleService.finalizar(acao.corridaId, p);
    if (acao.corridaId === ride.corridaId) setFinalizedCorrida(corrida);
    return corrida;
  }, [ride.corridaId]);
  const fila = useFilaOffline(executarPendente, (r) => {
    if (r.enviadas.some((a) => a.tipo === 'FINALIZAR' && a.corridaId === ride.corridaId) && !finalizedCorrida) finish();
    if (r.recusadas.length) {
      Alert.alert('Ação não aceita pelo servidor', mensagemDoServidor(r.recusadas[0].erro, 'Uma ação feita sem conexão foi recusada. Confira o status da corrida.'));
    }
  });
  const pendenteDaCorrida = fila.pendentes.filter((a) => a.corridaId === ride.corridaId);

  const handleChegar = async () => {
    setConfirmandoChegada(true);
    setChegarError(null);
    const marcarChegada = () => {
      setRide((r) => ({
        ...r, status: 'MOTORISTA_CHEGOU',
        arrivedAt: new Date().toISOString(), waitingStartedAt: new Date().toISOString(),
      }));
      setJustArrived(true);
    };
    let coords: DriverCoords | null = null;
    try {
      coords = await driverLocationService.getCurrentPositionSafe();
      await rideLifecycleService.chegar(ride.corridaId, coords?.latitude, coords?.longitude);
      marcarChegada();
    } catch (err) {
      if (ehFalhaDeRede(err)) {
        await fila.guardar(ride.corridaId, 'CHEGAR', { lat: coords?.latitude ?? null, lng: coords?.longitude ?? null });
        marcarChegada();
        return;
      }
      // RN-059 — recusa do servidor (longe do embarque / sem GPS) visível; o
      // motorista pode tentar de novo, sem travar a tela.
      const message = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setChegarError(typeof message === 'string' ? message : 'Não foi possível confirmar a chegada agora. Tente novamente.');
    } finally {
      setConfirmandoChegada(false);
    }
  };

  const handleIniciar = async (entrada: EntradaEmbarque) => {
    setIniciando(true);
    setIniciarError(null);
    const corpo = corpoIniciar(ride.embarque, entrada);
    try {
      const corrida = await rideLifecycleService.iniciar(ride.corridaId, corpo);
      // RN-058 — a taxa de espera fechada pelo servidor no embarque.
      setRide((r) => ({
        ...r, status: 'EM_ANDAMENTO',
        espera: r.espera ? { ...r.espera, taxaEspera: corrida?.taxaEspera ?? null } : r.espera,
      }));
    } catch (err) {
      if (ehFalhaDeRede(err)) {
        await fila.guardar(ride.corridaId, 'INICIAR', corpo as Record<string, unknown>);
        setRide((r) => ({ ...r, status: 'EM_ANDAMENTO' }));
        return;
      }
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
    } catch (err) {
      // T-02 — antes engolido: o botão parecia não responder.
      Alert.alert('Parada', mensagemDoServidor(err, 'Não foi possível marcar a chegada na parada. Tente novamente.'));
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
    } catch (err) {
      Alert.alert('Parada', mensagemDoServidor(err, 'Não foi possível concluir a parada. Tente novamente.'));
    } finally {
      setConfirmandoParada(false);
    }
  };

  // RN-057 — o servidor valida status e tolerância; a recusa (ex.: relógio
  // do aparelho adiantado) aparece no card em vez de sumir em silêncio.
  const handleCancelarAusencia = async () => {
    setCancelando(true);
    setIniciarError(null);
    try {
      await rideLifecycleService.cancelarPorAusencia(ride.corridaId);
      finish();
    } catch (err) {
      setCancelando(false);
      const message = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setIniciarError(typeof message === 'string' ? message : 'Não foi possível registrar a ausência agora. Tente novamente.');
    }
  };

  // TELA-24 — antes o motorista não tinha como desistir da corrida pelo app
  // (só o no-show na espera). Confirmação com motivo; a corrida volta à busca.
  const confirmarCancelamento = async (motivo: string) => {
    await rideLifecycleService.cancelarComoMotorista(ride.corridaId, motivo);
    setFolhaCancelar(false);
    finish();
  };

  const handleFinalizar = async (pedagios: number) => {
    setFinalizando(true);
    setFinalizarError(null);
    // P0-10 / F6-03 — antes ia a ESTIMATIVA do aceite (metricas) como
    // distância/duração reais; agora o servidor mede o trajeto e o app só
    // declara o pedágio (inclusive no que fica na fila offline).
    const payload = montarPayloadFinalizar(pedagios);
    try {
      const corrida = await rideLifecycleService.finalizar(ride.corridaId, payload);
      setFinalizedCorrida(corrida);
      void carregarResumo();
    } catch (err) {
      // F6-01 / P1-17 — 409 "já finalizada" no retry (a 1ª resposta se perdeu)
      // é SUCESSO: reabre o resumo do servidor em vez de mostrar erro.
      if (finalizarJaConcluido(err) || classificarFalha(err) === 'JA_APLICADA') {
        const r = await carregarResumo();
        if (r) {
          setFinalizedCorrida(corridaDoResumo(r, ride));
          return;
        }
        finish();
        return;
      }
      if (classificarFalha(err) === 'SEM_REDE') {
        await fila.guardar(ride.corridaId, 'FINALIZAR', { ...payload });
        setFinalizarError('Sem conexão: a finalização foi guardada e será enviada assim que a internet voltar.');
        return;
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
    } catch (err) {
      setAvaliando(false);
      Alert.alert('Avaliação', mensagemDoServidor(err, 'Não foi possível enviar a avaliação. Tente de novo ou pule.'));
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
        {rotaNoMapa.length > 1 && <Polyline coordinates={rotaNoMapa} strokeColor={colors.turquoise} strokeWidth={4} />}
      </MapView>
      {!!textoEta(eta) && (
        <SafeAreaView style={s.etaSafe} pointerEvents="none">
          <Text style={[s.etaText, { color: colors.text, backgroundColor: colors.card, borderColor: colors.cardBorder }]}>{textoEta(eta)!.replace('Motorista chega', 'Embarque')}</Text>
        </SafeAreaView>
      )}

      <SafeAreaView style={s.floatingSafe} pointerEvents="box-none">
        <View style={s.floatingCol}>
          {/* F5-05 — chat nos dois sentidos; as mensagens rápidas seguem no ⚡ */}
          <FloatingButton icon="💬" onPress={() => navigation.navigate(Routes.DRIVER_RIDE_CHAT, { corridaId: ride.corridaId })} colors={colors} />
          <FloatingButton icon="⚡" onPress={() => qa.setSheet('mensagens')} colors={colors} />
          <FloatingButton icon="📞" onPress={qa.handleLigar} disabled={!qa.podeLigar} colors={colors} />
          <SosButton onPress={() => navigation.navigate(Routes.DRIVER_SOS)} />
          <FloatingButton icon="🧭" onPress={() => qa.setSheet('navegar')} colors={colors} />
        </View>
      </SafeAreaView>

      <View style={s.cardWrap} pointerEvents="box-none">
        {cardRecolhido ? (
          <TouchableOpacity
            style={s.barraRecolhida} onPress={() => setCardRecolhido(false)} activeOpacity={0.85}
            accessibilityRole="button" accessibilityLabel={`${tituloDaFase(phase)}. Mostrar detalhes da corrida`}
          >
            <Text style={s.barraRecolhidaTitulo} numberOfLines={1}>{tituloDaFase(phase)}</Text>
            <Text style={s.barraRecolhidaAcao}>▲ Mostrar</Text>
          </TouchableOpacity>
        ) : (
        <>
        <TouchableOpacity
          style={s.recolherLink} onPress={() => setCardRecolhido(true)} activeOpacity={0.8}
          accessibilityRole="button" accessibilityLabel="Recolher o card e ver o mapa inteiro"
        >
          <Text style={s.recolherLinkText}>▼ Ver mapa</Text>
        </TouchableOpacity>
        {(phase === 'en_route' || phase === 'arrived' || phase === 'waiting') && (
          <TouchableOpacity style={s.cancelarLink} onPress={() => setFolhaCancelar(true)} activeOpacity={0.8} accessibilityRole="button">
            <Text style={s.cancelarLinkText}>Cancelar corrida</Text>
          </TouchableOpacity>
        )}
        {phase === 'en_route' && (
          <EnRouteCard ride={ride} confirmando={confirmandoChegada} pertoDoEmbarque={nearPickup} onChegar={handleChegar} erro={chegarError} />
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
        </>
        )}
      </View>

      {(fila.offline || pendenteDaCorrida.length > 0) && (
        <SafeAreaView style={s.offlineSafe} pointerEvents="none">
          <Text style={[s.offlineText, { backgroundColor: colors.warning }]}>
            {fila.offline ? 'Sem conexão' : 'Enviando'}{pendenteDaCorrida.length ? ` — ${pendenteDaCorrida.length} ação(ões) aguardando envio` : ' — as ações serão guardadas e enviadas ao reconectar'}
          </Text>
        </SafeAreaView>
      )}
      <RideQuickActionsSheets qa={qa} />
      <CancelarCorridaModal
        visible={folhaCancelar}
        papel="MOTORISTA"
        onClose={() => setFolhaCancelar(false)}
        confirmar={confirmarCancelamento}
      />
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
    etaSafe: { position: 'absolute', top: 0, left: 0, alignItems: 'flex-start' },
    offlineSafe: { position: 'absolute', top: 0, left: 0, right: 0, alignItems: 'center' },
    offlineText: {
      marginTop: LOGO_SAFE_TOP + 40, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 14,
      fontSize: 12, fontWeight: '700', color: '#000', overflow: 'hidden',
    },
    etaText: {
      // abaixo da logo (regra do projeto: nada cobre a logo no topo)
      marginTop: LOGO_SAFE_TOP, marginLeft: spacing.md, paddingHorizontal: 12, paddingVertical: 6,
      borderRadius: 14, borderWidth: 1, fontSize: 12.5, fontWeight: '600', overflow: 'hidden',
    },
    floatingCol: { gap: spacing.sm, marginTop: spacing.xl, marginRight: spacing.md },
    cancelarLink: {
      alignSelf: 'flex-end', marginBottom: spacing.sm, paddingVertical: 8, paddingHorizontal: 14,
      borderRadius: 18, borderWidth: 1, borderColor: c.cardBorder, backgroundColor: c.card,
    },
    cancelarLinkText: { fontSize: 13, fontWeight: '600', color: c.error },
    recolherLink: {
      alignSelf: 'center', marginBottom: spacing.sm, paddingVertical: 6, paddingHorizontal: 14,
      borderRadius: 16, borderWidth: 1, borderColor: c.cardBorder, backgroundColor: c.card,
    },
    recolherLinkText: { fontSize: 12.5, fontWeight: '600', color: c.text },
    barraRecolhida: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm,
      minHeight: 48, paddingHorizontal: spacing.md, borderRadius: 24, borderWidth: 1,
      borderColor: c.cardBorder, backgroundColor: c.card,
    },
    barraRecolhidaTitulo: { flex: 1, fontSize: 14, fontWeight: '700', color: c.text },
    barraRecolhidaAcao: { fontSize: 13, fontWeight: '700', color: c.primary },
  });
}
