import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator, Image } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useTheme, useThemedStyles, ThemeColors, ThemeMode } from '@shared/theme';
import { Routes } from '@navigation/routes';
import { getSocket, entrarNaSalaDaCorrida, aoReconectar } from '@core/api/socket';
import { rideRequestService, RidePassengerViewDto, RideStatusDto, PosicaoMotoristaDto } from '../services/ride-request.service';
import MapRoadGrid from '@shared/components/MapRoadGrid';
import SosButton from '@shared/components/SosButton';
import { LOGO_SAFE_TOP } from '@shared/components/ScreenBackground/ScreenBackground';
import { mostrarSosFlutuante } from '@modules/shared/sos/sosFlutuante';
import { embarqueParaMostrar } from './embarquePassageiro';
import PassengerLiveMap from './PassengerLiveMap';
import { EventoPosicaoMotorista, aplicarEventoPosicao, posicaoVelha } from './posicaoAoVivo';
import { rotaDaCorridaPassageiro } from './rotaDaCorrida';
import { Car } from 'lucide-react-native';
import { recolhidoAposMudanca } from '@modules/driver/rides/cardRecolhivel';
import { descricaoVeiculo, fotoDoMotorista, modeloECorDoVeiculo } from './dadosMotorista';
import { ETA_INTERVALO_MS, EtaCorrida, textoEta } from './etaCorrida';
import { situacaoEspera, textoEsperaPassageiro } from '@modules/shared/ride-wait/esperaCorrida';
import CancelarCorridaModal from '@modules/shared/ride-cancel/CancelarCorridaModal';

const POLL_INTERVAL_MS = 4000;
const CANCELABLE_STATUSES = new Set(['MOTORISTA_ACEITO', 'MOTORISTA_A_CAMINHO', 'MOTORISTA_CHEGOU']);

const STATUS_LABEL: Record<string, string> = {
  MOTORISTA_ACEITO: 'Motorista a caminho',
  MOTORISTA_A_CAMINHO: 'Motorista a caminho',
  MOTORISTA_CHEGOU: 'Motorista chegou ao local',
  EM_ANDAMENTO: 'Em corrida',
};

const fmtBRL = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

// ─── Map — fundo decorativo só para corrida sem coordenadas (legado/central
// de atendimento sem geocodificação). Com coordenadas, o mapa real
// (PassengerLiveMap, P0-18) mostra o motorista ao vivo. ──
function MapBackground() {
  const map = useThemedStyles(createMapStyles);
  return (
    <MapRoadGrid>
      <View style={map.originOuter}>
        <View style={map.originMid}><View style={map.originInner} /></View>
      </View>
      <View style={map.routeLine} />
      <View style={map.destPin}>
        <View style={map.destPinCircle}><View style={map.destPinDot} /></View>
        <View style={map.destPinTail} />
      </View>
    </MapRoadGrid>
  );
}

function createMapStyles(colors: ThemeColors) {
  return StyleSheet.create({
    originOuter: {
      position: 'absolute', top: '43%', left: '25%',
      width: 32, height: 32, borderRadius: 16,
      backgroundColor: 'rgba(0,130,255,0.12)',
      alignItems: 'center', justifyContent: 'center',
    },
    originMid: { width: 20, height: 20, borderRadius: 10, backgroundColor: 'rgba(0,130,255,0.25)', alignItems: 'center', justifyContent: 'center' },
    originInner: { width: 8, height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.5)' },
    routeLine: {
      position: 'absolute', top: '32%', left: '30%',
      width: '34%', height: 2,
      backgroundColor: colors.turquoise, opacity: 0.5,
      transform: [{ rotate: '-18deg' }],
    },
    destPin: { position: 'absolute', top: '19%', left: '60%', alignItems: 'center' },
    destPinCircle: {
      width: 30, height: 30, borderRadius: 15,
      backgroundColor: colors.turquoise,
      alignItems: 'center', justifyContent: 'center',
      shadowColor: colors.turquoise, shadowOffset: { width: 0, height: 3 },
      shadowOpacity: 0.8, shadowRadius: 10, elevation: 10,
    },
    destPinDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.mapBg },
    destPinTail: {
      width: 0, height: 0,
      borderLeftWidth: 6, borderRightWidth: 6, borderTopWidth: 10,
      borderLeftColor: 'transparent', borderRightColor: 'transparent',
      borderTopColor: colors.turquoise,
    },
  });
}

// ─── Screen ──────────────────────────────────────────────────────────────────
export default function RideActiveScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { colors, theme } = useTheme();
  // Gold: alguns cards/pills flutuantes desta tela usam authBg (claro/creme)
  // — texto dourado fica ilegível ali.
  const s = useMemo(() => createStyles(colors, theme), [colors, theme]);
  const corridaId: string = route.params?.corridaId;

  const [view, setView] = useState<RidePassengerViewDto | null>(null);
  const [status, setStatus] = useState<RideStatusDto | null>(null);
  const [loading, setLoading] = useState(true);
  // Foto que não carrega (URL quebrada/expirada) cai na inicial / ícone de
  // carro — antes ficava um círculo vazio.
  const [fotoMotoristaFalhou, setFotoMotoristaFalhou] = useState(false);
  const [fotoCarroFalhou, setFotoCarroFalhou] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [folhaCancelar, setFolhaCancelar] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [posicao, setPosicao] = useState<PosicaoMotoristaDto | null>(null);
  const [sheetHeight, setSheetHeight] = useState(360);
  const [agora, setAgora] = useState(() => Date.now());
  const [eta, setEta] = useState<EtaCorrida | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const navigatedRef = useRef(false);

  const carregarView = useCallback(() => {
    if (!corridaId) return Promise.resolve();
    return rideRequestService.getMotoristaDaCorrida(corridaId).then(setView).catch(() => {});
  }, [corridaId]);

  useEffect(() => {
    void carregarView().finally(() => setLoading(false));
  }, [carregarView]);

  useEffect(() => {
    if (!corridaId) return undefined;
    let cancelled = false;

    const socket = getSocket();
    const sairDaSala = entrarNaSalaDaCorrida(corridaId);
    const handleCancelled = (evt: { corridaId: string }) => {
      if (evt.corridaId === corridaId && !navigatedRef.current) {
        navigatedRef.current = true;
        navigation.replace(Routes.PASSENGER_HOME);
      }
    };
    socket.on('ride.cancelled', handleCancelled);
    // RN-056 — desistência do motorista: a corrida volta à busca, não termina.
    const voltarParaBusca = () => {
      if (navigatedRef.current) return;
      navigatedRef.current = true;
      if (pollRef.current) clearInterval(pollRef.current);
      navigation.replace(Routes.PASSENGER_RIDE_TRACKING, { corridaId });
    };
    const handleRedespacho = (evt: { corridaId: string }) => {
      if (evt.corridaId === corridaId) voltarParaBusca();
    };
    socket.on('ride.redispatched', handleRedespacho);
    // P0-20 — o servidor sorteou um PIN novo (erros demais do motorista).
    const handlePinRegenerado = (evt: { corridaId: string }) => {
      if (evt.corridaId === corridaId) void carregarView();
    };
    socket.on('ride.pin_regenerated', handlePinRegenerado);
    // P0-18 — motorista ao vivo: posição inicial por REST, depois WS.
    const handlePosicao = (evt: EventoPosicaoMotorista) => {
      setPosicao((atual) => aplicarEventoPosicao(atual, evt, corridaId));
    };
    socket.on('driver.location', handlePosicao);
    rideRequestService.getPosicaoMotorista(corridaId)
      .then((p) => { if (!cancelled && p) setPosicao((atual) => aplicarEventoPosicao(atual, { ...p, rideId: corridaId }, corridaId)); })
      .catch(() => {});

    const poll = async () => {
      try {
        const data = await rideRequestService.getCorrida(corridaId);
        if (cancelled) return;
        setStatus(data);
        if (data.status === 'FINALIZADA') {
          if (!navigatedRef.current) {
            navigatedRef.current = true;
            if (pollRef.current) clearInterval(pollRef.current);
            navigation.replace(Routes.PASSENGER_RIDE_COMPLETED, { corridaId });
          }
        } else if (data.status === 'CANCELADA' && !navigatedRef.current) {
          navigatedRef.current = true;
          if (pollRef.current) clearInterval(pollRef.current);
          navigation.replace(Routes.PASSENGER_HOME);
        } else if (rotaDaCorridaPassageiro(data.status) === Routes.PASSENGER_RIDE_TRACKING && !navigatedRef.current) {
          // RN-056 — o motorista desistiu e a corrida voltou à busca.
          voltarParaBusca();
        }
      } catch {
        // rede instável — próximo tick tenta de novo
      }
    };
    poll();
    pollRef.current = setInterval(poll, POLL_INTERVAL_MS);
    // P0-19 — voltou a conexão: status e posição na hora, sem esperar o tick.
    const pararReconexao = aoReconectar(() => {
      void poll();
      rideRequestService.getPosicaoMotorista(corridaId)
        .then((p) => { if (!cancelled && p) setPosicao((atual) => aplicarEventoPosicao(atual, { ...p, rideId: corridaId }, corridaId)); })
        .catch(() => {});
    });

    return () => {
      cancelled = true;
      if (pollRef.current) clearInterval(pollRef.current);
      sairDaSala();
      pararReconexao();
      socket.off('ride.cancelled', handleCancelled);
      socket.off('ride.redispatched', handleRedespacho);
      socket.off('ride.pin_regenerated', handlePinRegenerado);
      socket.off('driver.location', handlePosicao);
    };
  }, [corridaId, carregarView]);

  // Reavalia "sem sinal" mesmo sem evento novo chegando; com o motorista no
  // local, a cada segundo (contador de espera, RN-058).
  const statusTick = status?.status ?? view?.status;
  useEffect(() => {
    const t = setInterval(() => setAgora(Date.now()), statusTick === 'MOTORISTA_CHEGOU' ? 1000 : 15000);
    return () => clearInterval(t);
  }, [statusTick]);

  // F5-02 — ETA real enquanto o motorista vem ou a viagem segue.
  useEffect(() => {
    if (!corridaId || statusTick === 'MOTORISTA_CHEGOU') { setEta(null); return undefined; }
    let vivo = true;
    const buscar = () => rideRequestService.getEta(corridaId).then((e) => vivo && setEta(e)).catch(() => {});
    void buscar();
    const t = setInterval(buscar, ETA_INTERVALO_MS);
    return () => { vivo = false; clearInterval(t); };
  }, [corridaId, statusTick]);

  // RN-058 — o poll viu a chegada: recarrega a visão para ter o início da
  // espera aberto pelo servidor.
  useEffect(() => {
    if (statusTick === 'MOTORISTA_CHEGOU' && view && !view.waitingStartedAt) void carregarView();
  }, [statusTick, view, carregarView]);

  // TELA-23 / RN-055 — antes cancelava no primeiro toque, sem motivo nem
  // taxa, e ia para a Home mesmo com a chamada falhando (corrida viva no
  // servidor). Agora a folha mostra a taxa do servidor e só sai confirmado.
  const confirmarCancelamento = async (motivo: string) => {
    if (!corridaId) return;
    setCancelling(true);
    try {
      await rideRequestService.cancelarCorrida(corridaId, 'PASSAGEIRO_CANCELOU', motivo);
    } catch (err) {
      setCancelling(false);
      throw err;
    }
    setFolhaCancelar(false);
    navigatedRef.current = true;
    if (pollRef.current) clearInterval(pollRef.current);
    navigation.replace(Routes.PASSENGER_HOME);
  };

  // Missão Enterprise Gold Final (achado M) — Regra Operacional
  // `exigirConfirmacaoPassageiro`: sem isto, `iniciar()` (Estado 04, embarque)
  // fica bloqueado pra sempre pro motorista, e o app não tinha NENHUMA tela
  // pra resolver isso (ver CorridasService.confirmarServicoPassageiro).
  const handleConfirmarServicos = async () => {
    if (!corridaId || confirming) return;
    setConfirming(true);
    try {
      await rideRequestService.confirmarServicoPassageiro(corridaId);
      setStatus((st) => (st ? { ...st, confirmacaoPassageiroPendente: false } : st));
    } catch {
      // rede instável — o card continua visível, passageiro pode tentar de novo
    } finally {
      setConfirming(false);
    }
  };

  const statusAtual = status?.status ?? view?.status ?? 'MOTORISTA_ACEITO';
  const motoristaNoLocal = statusAtual === 'MOTORISTA_CHEGOU';
  const podeCancel = CANCELABLE_STATUSES.has(statusAtual);
  const statusLabel = STATUS_LABEL[statusAtual] ?? 'Em corrida';

  // Pedido do dono (2026-11-18): quando a corrida começa o card some e o mapa
  // fica em tela cheia — mesma regra do motorista (cardRecolhivel.ts). Uma
  // barra fina reabre os detalhes; o SOS segue flutuante sobre o mapa.
  const [cardRecolhido, setCardRecolhido] = useState(false);
  const faseAnteriorRef = useRef<string | null>(null);
  const faseCard = statusAtual === 'EM_ANDAMENTO' ? 'in_progress' : statusAtual;
  useEffect(() => {
    setCardRecolhido((atual) => recolhidoAposMudanca(faseAnteriorRef.current, faseCard, atual));
    faseAnteriorRef.current = faseCard;
  }, [faseCard]);

  if (loading) {
    return (
      <View style={s.loadingWrap}>
        <ActivityIndicator size="large" color={colors.turquoise} />
      </View>
    );
  }

  const motorista = view?.motorista;
  const veiculo = view?.veiculo;
  const embarque = statusAtual === 'EM_ANDAMENTO' ? null : embarqueParaMostrar(view);
  const initial = motorista?.name?.trim()?.charAt(0)?.toUpperCase() ?? '?';
  const fotoMotorista = fotoDoMotorista(motorista?.fotoUrl);
  const fotoCarro = fotoDoMotorista(veiculo?.fotoUrl);
  const carro = descricaoVeiculo(veiculo);
  const modeloCor = modeloECorDoVeiculo(veiculo);
  const ponto = (lat: number | null | undefined, lng: number | null | undefined) =>
    lat != null && lng != null ? { lat: Number(lat), lng: Number(lng) } : null;
  const origem = ponto(view?.origemLat, view?.origemLng);
  const destino = ponto(view?.destinoLat, view?.destinoLng);
  const paradas = (view?.paradas ?? []).map((p) => ponto(p.lat, p.lng)).filter((p): p is { lat: number; lng: number } => !!p);
  const semSinal = !!posicao && posicaoVelha(posicao, agora);
  const linhaEta = motoristaNoLocal ? null : textoEta(eta);
  const textoEspera = motoristaNoLocal && view?.waitingStartedAt
    ? textoEsperaPassageiro(situacaoEspera(view.waitingStartedAt, agora, view.espera), view.espera)
    : null;

  return (
    <View style={{ flex: 1 }}>
      {origem || destino ? (
        <PassengerLiveMap
          origem={origem} destino={destino} paradas={paradas} motorista={posicao}
          emViagem={statusAtual === 'EM_ANDAMENTO'} bottomInset={sheetHeight}
        />
      ) : <MapBackground />}

      <SafeAreaView style={s.floatSafe} pointerEvents="box-none">
        <View style={s.pill}>
          <View style={s.pillDot} />
          <Text style={s.pillText}>{statusLabel}</Text>
        </View>
        {semSinal && <Text style={s.semSinal}>Sem sinal do motorista no momento — a posição pode estar desatualizada.</Text>}
        {textoEspera && <Text style={s.semSinal}>{textoEspera}</Text>}
        {linhaEta && !semSinal && <Text style={s.semSinal}>{linhaEta}</Text>}
      </SafeAreaView>

      {mostrarSosFlutuante(statusAtual) && (
        <View style={s.sosFloat} pointerEvents="box-none">
          <SosButton onPress={() => navigation.navigate(Routes.PASSENGER_SOS)} />
        </View>
      )}

      {cardRecolhido ? (
        <TouchableOpacity
          style={s.barraRecolhida}
          onLayout={(e) => setSheetHeight(e.nativeEvent.layout.height)}
          onPress={() => setCardRecolhido(false)}
          activeOpacity={0.85}
          accessibilityRole="button"
          accessibilityLabel={`${statusLabel}${linhaEta ? `. ${linhaEta}` : ''}. Mostrar detalhes da corrida`}
        >
          <View style={{ flex: 1 }}>
            <Text style={s.barraRecolhidaTitulo} numberOfLines={1}>{statusLabel}</Text>
            {!!linhaEta && <Text style={s.barraRecolhidaSub} numberOfLines={1}>{linhaEta}</Text>}
          </View>
          <Text style={s.barraRecolhidaAcao}>▲ Detalhes</Text>
        </TouchableOpacity>
      ) : (
      <View style={s.sheet} onLayout={(e) => setSheetHeight(e.nativeEvent.layout.height)}>
        <TouchableOpacity
          onPress={() => setCardRecolhido(true)}
          activeOpacity={0.8}
          accessibilityRole="button"
          accessibilityLabel="Recolher o card e ver o mapa inteiro"
          hitSlop={{ top: 8, bottom: 8, left: 40, right: 40 }}
        >
          <View style={s.sheetHandle} />
          <Text style={s.recolherTexto}>▼ Ver mapa</Text>
        </TouchableOpacity>

        {/* Pedido do dono (2026-11-18): ao encontrar o motorista, a foto dele
            e a do veículo cadastrado em destaque, com a placa bem visível —
            é o que o passageiro confere na rua antes de embarcar. */}
        <View style={s.driverRow} accessible accessibilityLabel={`${motorista?.name ?? 'Motorista'}, nota ${motorista?.rating != null ? motorista.rating.toFixed(1) : 'sem nota'}. ${carro ?? ''}`}>
          <View style={s.fotoStack}>
            <View style={s.avatar}>
              {fotoMotorista && !fotoMotoristaFalhou
                ? <Image source={{ uri: fotoMotorista }} style={s.avatarImg} onError={() => setFotoMotoristaFalhou(true)} />
                : <Text style={s.avatarText}>{initial}</Text>}
            </View>
            <View style={s.carroThumb}>
              {fotoCarro && !fotoCarroFalhou
                ? <Image source={{ uri: fotoCarro }} style={s.carroImg} onError={() => setFotoCarroFalhou(true)} />
                : <Car size={22} color={colors.turquoise} />}
            </View>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={s.driverName} numberOfLines={1}>{motorista?.name ?? 'Motorista'}</Text>
            <View style={s.driverMeta}>
              <Text style={s.star}>★</Text>
              <Text style={s.rating}> {motorista?.rating != null ? motorista.rating.toFixed(1) : '—'}</Text>
              {!!view?.categoria?.name && <Text style={s.car} numberOfLines={1}> · {view.categoria.name}</Text>}
            </View>
            {!!modeloCor && <Text style={s.carModelo} numberOfLines={1}>{modeloCor}</Text>}
          </View>
          {!!veiculo?.placa && (
            <View style={s.placaBox}>
              <Text style={s.placaTexto}>{veiculo.placa.trim().toUpperCase()}</Text>
            </View>
          )}
        </View>

        <View style={s.routeCard}>
          <View style={s.routeRow}>
            <View style={s.dotBlue} />
            <Text style={s.routeText} numberOfLines={1}>{view?.origemEndereco ?? '—'}</Text>
          </View>
          <View style={s.connector} />
          <View style={s.routeRow}>
            <View style={s.dotTurq} />
            <Text style={s.routeText} numberOfLines={1}>{view?.destinoEndereco ?? '—'}</Text>
          </View>
        </View>

        {!!embarque && (
          <View style={s.pinCard} accessibilityLabel="Confirmação de embarque">
            <Text style={s.pinTitle}>Mostre ao motorista para embarcar</Text>
            <View style={s.pinRow}>
              {!!embarque.pin && <Text style={s.pinValue}>{embarque.pin}</Text>}
              {!!embarque.codigo && <Text style={s.pinValue}>{embarque.codigo}</Text>}
            </View>
            <Text style={s.pinHint}>Não compartilhe por mensagem — só pessoalmente, no embarque.</Text>
          </View>
        )}

        {!!status?.confirmacaoPassageiroPendente && (
          <View style={s.confirmCard}>
            <Text style={s.confirmTitle}>Confirmação dos serviços contratados</Text>
            <Text style={s.confirmHint}>Confirme os serviços adicionais desta corrida antes de embarcar — a viagem só pode começar depois disso.</Text>
            {!!view?.servicos?.length && (
              <View style={s.confirmServicesList}>
                {view.servicos.map((sv) => (
                  <Text key={sv.id} style={s.confirmServiceItem}>• {sv.nome}</Text>
                ))}
              </View>
            )}
            <TouchableOpacity style={s.confirmBtn} onPress={handleConfirmarServicos} disabled={confirming} activeOpacity={0.85}>
              {confirming ? <ActivityIndicator color={colors.black} /> : <Text style={s.confirmBtnText}>Confirmar Serviços</Text>}
            </TouchableOpacity>
          </View>
        )}

        {!!view?.financeiro && (
          <Text style={s.fareText}>Valor estimado: {fmtBRL(view.financeiro.total)}</Text>
        )}

        {/* F5-05 — conversa com o motorista (nos dois sentidos). */}
        <TouchableOpacity
          style={s.sosRow}
          onPress={() => navigation.navigate(Routes.PASSENGER_RIDE_CHAT, { corridaId })}
          activeOpacity={0.8}
          accessibilityRole="button"
        >
          <Text style={s.sosText}>💬 Conversar com o motorista</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={s.sosRow}
          onPress={() => navigation.navigate(Routes.PASSENGER_SOS)}
          activeOpacity={0.8}
        >
          <View style={s.sosDot} />
          <Text style={s.sosText}>SOS — Emergência</Text>
        </TouchableOpacity>

        {podeCancel && (
          <TouchableOpacity style={s.cancelBtn} onPress={() => setFolhaCancelar(true)} disabled={cancelling} activeOpacity={0.75}>
            <Text style={s.cancelBtnText}>{cancelling ? 'Cancelando…' : 'Cancelar corrida'}</Text>
          </TouchableOpacity>
        )}
        <CancelarCorridaModal
          visible={folhaCancelar}
          papel="PASSAGEIRO"
          onClose={() => setFolhaCancelar(false)}
          confirmar={confirmarCancelamento}
          consultarTaxa={() => rideRequestService.consultarTaxaCancelamento(corridaId)}
        />
      </View>
      )}
    </View>
  );
}

// ─── Styles ──────────────────────────────────────────────────────────────────
function createStyles(colors: ThemeColors, theme: ThemeMode) {
  const accentText = theme === 'gold' ? colors.authText : colors.turquoiseText;
  const accentStar = theme === 'gold' ? colors.authText : colors.starGoldText;
  return StyleSheet.create({
    loadingWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.mapBg },
    floatSafe: { position: 'absolute', top: 0, left: 0, right: 0, alignItems: 'center' },
    // COMP-F5-01 — abaixo da logo, à direita, sobre o mapa.
    sosFloat: { position: 'absolute', top: LOGO_SAFE_TOP, right: 16 },
    pill: {
      flexDirection: 'row', alignItems: 'center',
      marginTop: 16, paddingHorizontal: 16, paddingVertical: 8,
      borderRadius: 20, borderWidth: 1,
      borderColor: colors.turquoise + '40', backgroundColor: colors.turquoise + '18',
      shadowColor: '#000', shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.4, shadowRadius: 8, elevation: 6,
    },
    pillDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.turquoise, marginRight: 8 },
    pillText: { fontSize: 13, fontWeight: '600', color: accentText },
    semSinal: {
      marginTop: 8, marginHorizontal: 24, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12,
      fontSize: 11.5, color: colors.authText, backgroundColor: colors.authSurface, textAlign: 'center', overflow: 'hidden',
    },

    sheet: {
      position: 'absolute', bottom: 0, left: 0, right: 0,
      backgroundColor: colors.authSurface,
      borderTopLeftRadius: 24, borderTopRightRadius: 24,
      borderWidth: 1, borderColor: colors.authBorder,
      paddingHorizontal: 20, paddingBottom: 40,
      shadowColor: '#000', shadowOffset: { width: 0, height: -4 },
      shadowOpacity: 0.45, shadowRadius: 16, elevation: 14,
    },
    sheetHandle: {
      width: 36, height: 4, borderRadius: 2,
      backgroundColor: colors.authBorder,
      alignSelf: 'center', marginTop: 10, marginBottom: 14,
    },

    driverRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
    recolherTexto: { fontSize: 12, fontWeight: '700', color: accentText, textAlign: 'center', marginTop: -6, marginBottom: 8 },
    barraRecolhida: {
      position: 'absolute', bottom: 0, left: 0, right: 0,
      flexDirection: 'row', alignItems: 'center',
      backgroundColor: colors.authSurface,
      borderTopLeftRadius: 20, borderTopRightRadius: 20,
      borderWidth: 1, borderColor: colors.authBorder,
      paddingHorizontal: 20, paddingTop: 14, paddingBottom: 28,
      shadowColor: '#000', shadowOffset: { width: 0, height: -4 },
      shadowOpacity: 0.35, shadowRadius: 12, elevation: 14,
    },
    barraRecolhidaTitulo: { fontSize: 15, fontWeight: '700', color: colors.text },
    barraRecolhidaSub: { fontSize: 12, color: colors.authTextSecondary, marginTop: 2 },
    barraRecolhidaAcao: { fontSize: 13, fontWeight: '700', color: accentText, marginLeft: 12 },
    fotoStack: { width: 84, height: 64, marginRight: 12, flexShrink: 0 },
    avatar: {
      width: 64, height: 64, borderRadius: 32,
      backgroundColor: colors.avatarPurple,
      alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
    },
    avatarText: { fontSize: 24, fontWeight: '700', color: colors.text },
    avatarImg: { width: 64, height: 64, borderRadius: 32 },
    carroThumb: {
      position: 'absolute', right: 0, bottom: -2,
      width: 42, height: 42, borderRadius: 21,
      backgroundColor: colors.authBg, borderWidth: 2, borderColor: colors.authSurface,
      alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
    },
    carroImg: { width: 42, height: 42 },
    carModelo: { fontSize: 13, fontWeight: '600', color: colors.authTextSecondary, marginTop: 3 },
    placaBox: {
      marginLeft: 8, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8,
      backgroundColor: colors.authBg, borderWidth: 1.5, borderColor: colors.authBorder,
    },
    placaTexto: { fontSize: 15, fontWeight: '800', letterSpacing: 1, color: colors.text },
    driverName: { fontSize: 16, fontWeight: '700', color: colors.text, marginBottom: 3 },
    driverMeta: { flexDirection: 'row', alignItems: 'center' },
    star: { fontSize: 12, color: accentStar },
    rating: { fontSize: 12, fontWeight: '600', color: colors.text },
    car: { fontSize: 12, color: colors.authTextSecondary },
    catBadge: {
      backgroundColor: colors.turquoise + '18',
      borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4,
      borderWidth: 1, borderColor: colors.turquoise + '30',
    },
    catText: { fontSize: 10, fontWeight: '700', color: accentText },

    routeCard: {
      backgroundColor: colors.authBg, borderRadius: 12,
      borderWidth: 1, borderColor: colors.authBorder,
      padding: 12, marginBottom: 12,
    },
    routeRow: { flexDirection: 'row', alignItems: 'center' },
    connector: { width: 1.5, height: 12, backgroundColor: colors.authBorder, marginLeft: 4.75, marginVertical: 3 },
    dotBlue: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.pinOrigin, marginRight: 10, flexShrink: 0 },
    dotTurq: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.turquoise, marginRight: 10, flexShrink: 0 },
    routeText: { fontSize: 13, color: colors.text, fontWeight: '500', flex: 1 },

    fareText: { fontSize: 12.5, color: colors.authTextSecondary, marginBottom: 14 },

    pinCard: {
      backgroundColor: colors.authBg, borderRadius: 12, borderWidth: 1, borderColor: colors.turquoise + '60',
      paddingVertical: 12, paddingHorizontal: 14, marginBottom: 12, alignItems: 'center',
    },
    pinTitle: { fontSize: 12.5, fontWeight: '600', color: colors.authTextSecondary, marginBottom: 6 },
    pinRow: { flexDirection: 'row', gap: 18 },
    pinValue: { fontSize: 30, fontWeight: '800', letterSpacing: 6, color: colors.text },
    pinHint: { fontSize: 11, color: colors.authTextSecondary, marginTop: 6, textAlign: 'center' },

    confirmCard: {
      backgroundColor: colors.turquoise + '12', borderRadius: 12, borderWidth: 1, borderColor: colors.turquoise + '40',
      padding: 14, marginBottom: 14,
    },
    confirmTitle: { fontSize: 14, fontWeight: '700', color: colors.text, marginBottom: 4 },
    confirmHint: { fontSize: 12, color: colors.authTextSecondary, marginBottom: 10 },
    confirmServicesList: { marginBottom: 12 },
    confirmServiceItem: { fontSize: 12.5, color: colors.text, marginBottom: 2 },
    confirmBtn: { backgroundColor: colors.turquoise, borderRadius: 10, paddingVertical: 12, alignItems: 'center' },
    confirmBtnText: { fontSize: 13.5, fontWeight: '700', color: colors.black },

    sosRow: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
      backgroundColor: colors.error + '12', borderRadius: 10,
      paddingVertical: 9, borderWidth: 1, borderColor: colors.error + '30',
      marginBottom: 10,
    },
    sosDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.error, marginRight: 8 },
    sosText: { fontSize: 13, fontWeight: '700', color: colors.error },

    cancelBtn: {
      borderWidth: 1.5, borderColor: colors.authBorder,
      borderRadius: 14, paddingVertical: 13, alignItems: 'center',
    },
    cancelBtnText: { fontSize: 14, fontWeight: '600', color: colors.authTextSecondary },
  });
}
