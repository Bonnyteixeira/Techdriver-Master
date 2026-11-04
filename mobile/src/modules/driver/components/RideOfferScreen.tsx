import React, { useEffect, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, Animated, PanResponder, ActivityIndicator,
  ScrollView, BackHandler, Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import MapView, { Marker, Polyline, PROVIDER_GOOGLE } from 'react-native-maps';
import { X, Clock, Navigation, ChevronRight, MessageCircle, Info, Wallet, Car, Route, Milestone } from 'lucide-react-native';
import { spacing, radius, typography, shadows, useTheme, ThemeColors } from '@shared/theme';
import { DARK_MAP_STYLE } from '@shared/theme/mapStyle';
import { ServiceIcon as RealServiceIcon, ScreenBackground, LOGO_SAFE_TOP } from '@shared/components';
import { rideOfferService } from '../services/rideOffer.service';
import { useNewOfferChime } from '../home/useNewOfferChime';
import { RideOfferDto, RideOfferPagamentoMetodo } from '../types/rideOffer.types';
import { rotuloCategoriaOferta } from './offerCategoria';

// Versão fullscreen — cópia fiel de assets/images/Referencia-tela-oferta.png
// (aprovada), substituindo o antigo card flutuante ancorado na base do mapa.
// Segue o Theme Engine (Dark/Light/Gold) via `useTheme()`, ao contrário das
// outras 6 telas do fluxo operacional (Aceite, Chegada, Aguardando, Em
// Andamento, Finalização, Avaliação), que continuam na paleta fixa
// `rideFlowColors` — decisão restrita a esta tela por ora. A referência não
// mostra nenhum bloco de identificação do passageiro (foto/nome/nota) — essa
// seção foi removida de propósito pra bater 1:1 com a imagem aprovada.

const PAGAMENTO_LABEL: Record<RideOfferPagamentoMetodo, string> = {
  PIX: 'Pix',
  CARTAO_CREDITO: 'Cartão de Crédito',
  CARTAO_DEBITO: 'Cartão de Débito',
  CARTEIRA_DIGITAL: 'TechPay',
  DINHEIRO: 'Dinheiro',
};

const TIPO_CORRIDA_LABEL: Record<RideOfferDto['tipoCorrida'], string> = {
  URBANA: 'Urbana',
  INTERMUNICIPAL: 'Intermunicipal',
  INTERESTADUAL: 'Interestadual',
};

const SWIPE_THUMB_SIZE = 52;
const SWIPE_THUMB_MARGIN = 6;
const SWIPE_ACCEPT_THRESHOLD = 0.72; // % do curso pra contar como "aceitou"

function formatBRL(value: number): string {
  return `R$ ${value.toFixed(2).replace('.', ',')}`;
}

function formatKm(km: number): string {
  return `${km.toFixed(1).replace('.', ',')} km`;
}

// ─── Sub-blocos ─────────────────────────────────────────────────────────────

// Mini mapa da oferta — MapView real (mesma lib/estilo já usada em
// HomeMap/RideAcceptedContainer/RideLifecycleContainer), plotando
// motorista→embarque (não origem→destino da corrida — é o trecho relevante
// "até o cliente", igual à referência). A linha é reta (Polyline), não uma
// rota real do Google Directions: o backend não calcula roteamento real hoje
// (só distância em linha reta), então desenhar uma rota "realista" aqui seria
// inventar um dado que não existe.
function OfferMap({
  colors, isDarkStyle, offer,
}: { colors: ThemeColors; isDarkStyle: boolean; offer: RideOfferDto }) {
  const s = createMapStyles(colors);
  const mapRef = useRef<MapView>(null);
  const hasMotorista = offer.motoristaLat != null && offer.motoristaLng != null;
  const hasOrigem = offer.origemLat != null && offer.origemLng != null;
  const focusCoords = hasMotorista
    ? { latitude: offer.motoristaLat as number, longitude: offer.motoristaLng as number }
    : hasOrigem
      ? { latitude: offer.origemLat as number, longitude: offer.origemLng as number }
      : null;

  const handleRecenter = () => {
    if (!focusCoords || !mapRef.current) return;
    mapRef.current.animateToRegion({ ...focusCoords, latitudeDelta: 0.02, longitudeDelta: 0.02 }, 300);
  };

  if (!focusCoords) {
    return (
      <View style={s.mapWrap}>
        <View style={s.mapFallback}>
          <Car size={20} color={colors.textSecondary} />
          <Text style={s.mapFallbackText}>Localização do motorista indisponível</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={s.mapWrap}>
      <MapView
        ref={mapRef}
        style={StyleSheet.absoluteFill}
        provider={PROVIDER_GOOGLE}
        initialRegion={{ ...focusCoords, latitudeDelta: 0.02, longitudeDelta: 0.02 }}
        customMapStyle={isDarkStyle ? DARK_MAP_STYLE : []}
        showsUserLocation={false}
        showsMyLocationButton={false}
        toolbarEnabled={false}
        scrollEnabled={false}
        zoomEnabled={false}
        pitchEnabled={false}
        rotateEnabled={false}
      >
        {hasMotorista && hasOrigem && (
          <Polyline
            coordinates={[
              { latitude: offer.motoristaLat as number, longitude: offer.motoristaLng as number },
              { latitude: offer.origemLat as number, longitude: offer.origemLng as number },
            ]}
            strokeColor={colors.text}
            strokeWidth={3}
          />
        )}
        {hasOrigem && (
          <Marker coordinate={{ latitude: offer.origemLat as number, longitude: offer.origemLng as number }}>
            <View style={s.originPin} />
          </Marker>
        )}
        {hasMotorista && (
          <Marker coordinate={{ latitude: offer.motoristaLat as number, longitude: offer.motoristaLng as number }}>
            <View style={s.driverMarker}><Car size={14} color={colors.textInverse} /></View>
          </Marker>
        )}
      </MapView>

      <View style={s.overlayPill}>
        <Car size={16} color={colors.text} />
        <View>
          <Text style={s.overlayKm}>{formatKm(offer.metricas.distanciaEmbarqueKm)}</Text>
          <Text style={s.overlaySub}>{offer.metricas.tempoEmbarqueMin} min até o cliente</Text>
        </View>
      </View>

      <TouchableOpacity style={s.recenterBtn} onPress={handleRecenter} activeOpacity={0.8}>
        <Navigation size={16} color={colors.text} />
      </TouchableOpacity>
    </View>
  );
}

function ServicesCarousel({ colors, servicos }: { colors: ThemeColors; servicos: RideOfferDto['servicos'] }) {
  const s = createListStyles(colors);
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.servicesRow}>
      {servicos.map((serv) => (
        <View key={serv.id} style={s.serviceItem}>
          <View style={s.serviceIconCircle}><RealServiceIcon name={serv.icone} size={20} color={colors.text} /></View>
          <Text style={s.serviceLabel} numberOfLines={1}>{serv.nome}</Text>
        </View>
      ))}
    </ScrollView>
  );
}

// Botão de aceite — arrasta a alça até o fim pra aceitar (thumb começa à
// esquerda, arraste pra direita confirma; a referência mostra a alça em
// repouso à direita, mas essa mecânica esquerda→direita é a já testada no
// app e mantém a UX consistente). O botão é um pill sólido na cor da marca
// (turquesa), não a cor fixa da imagem de referência — segue o Theme Engine.
function SwipeToAccept({
  submitting, onAccept, colors,
}: {
  submitting: boolean;
  onAccept: () => void;
  colors: ThemeColors;
}) {
  const s = createSwipeStyles(colors);
  const [trackWidth, setTrackWidth] = useState(0);
  const translateX = useRef(new Animated.Value(0)).current;
  const maxDrag = Math.max(1, trackWidth - SWIPE_THUMB_SIZE - SWIPE_THUMB_MARGIN * 2);
  const disabled = submitting;

  // PanResponder.create() só roda UMA vez (preso no useRef) — sem essas
  // refs, os callbacks (onPanResponderMove/Release) ficavam com uma
  // "fotografia" congelada de `maxDrag`/`onAccept` do primeiro render, que é
  // ANTES do onLayout medir a largura real (maxDrag nascia ~1px). As refs
  // sempre apontam pro valor mais atual, sem precisar recriar o PanResponder.
  const maxDragRef = useRef(maxDrag);
  maxDragRef.current = maxDrag;
  const onAcceptRef = useRef(onAccept);
  onAcceptRef.current = onAccept;
  const disabledRef = useRef(disabled);
  disabledRef.current = disabled;

  const responder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => !disabledRef.current,
      onMoveShouldSetPanResponder: () => !disabledRef.current,
      onPanResponderGrant: () => translateX.stopAnimation(),
      onPanResponderMove: (_e, g) => {
        translateX.setValue(Math.max(0, Math.min(maxDragRef.current, g.dx)));
      },
      onPanResponderRelease: (_e, g) => {
        const drag = maxDragRef.current;
        const next = Math.max(0, Math.min(drag, g.dx));
        if (next >= drag * SWIPE_ACCEPT_THRESHOLD) {
          Animated.timing(translateX, { toValue: drag, duration: 140, useNativeDriver: true }).start();
          onAcceptRef.current();
        } else {
          Animated.spring(translateX, { toValue: 0, useNativeDriver: true, friction: 7 }).start();
        }
      },
    }),
  ).current;

  const labelOpacity = translateX.interpolate({ inputRange: [0, maxDrag * 0.55], outputRange: [1, 0], extrapolate: 'clamp' });

  return (
    <View
      style={s.track}
      onLayout={(e) => setTrackWidth(e.nativeEvent.layout.width)}
      {...(disabled ? {} : responder.panHandlers)}
    >
      <Animated.View style={[s.labelWrap, { opacity: labelOpacity }]} pointerEvents="none">
        <Text style={s.labelTitle}>Aceitar corrida</Text>
        <Text style={s.labelSub}>Deslize para aceitar</Text>
      </Animated.View>
      <Animated.View style={[s.thumb, { transform: [{ translateX }] }]}>
        {submitting ? <ActivityIndicator color={colors.turquoise} size="small" /> : <Text style={s.thumbArrow}>›</Text>}
      </Animated.View>
    </View>
  );
}

// ─── Componente principal ───────────────────────────────────────────────────

interface RideOfferScreenProps {
  offer: RideOfferDto;
  /** Chamado depois que aceitar/recusar/expirar já foi resolvido no backend. */
  onResolved: (result: 'accepted' | 'declined' | 'expired') => void;
  /**
   * Modo simulação (__DEV__, ver RidesScreen "Simular nova solicitação") —
   * pula as chamadas reais de aceitar()/recusar() (a `offer.corridaId` é
   * fictícia, o backend real devolveria 404) e nunca expira sozinha, pra dar
   * tempo de revisar a tela com calma. Remove quando o app não precisar mais
   * de dado simulado pra testar a tela (ver [[feedback_foco_producao]]).
   */
  simulated?: boolean;
}

export default function RideOfferScreen({ offer, onResolved, simulated = false }: RideOfferScreenProps) {
  const { colors, theme } = useTheme();
  const isDarkStyle = theme === 'dark' || theme === 'gold';
  const styles = createStyles(colors);

  const [secondsLeft, setSecondsLeft] = useState(() => secondsUntil(offer.expiresAt));
  const [submitting, setSubmitting] = useState<'accept' | 'decline' | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Missão Enterprise Gold Final (achado M) — Regra Operacional
  // `exigirConfirmacaoMotorista`: quando `offer.requerConfirmacaoServicos`,
  // o gesto de deslizar abre esta confirmação em vez de aceitar direto;
  // `swipeResetKey` remonta o SwipeToAccept (thumb volta pro início) se o
  // motorista cancelar, já que o gesto sozinho não sabe "desfazer".
  const [confirmVisible, setConfirmVisible] = useState(false);
  const [swipeResetKey, setSwipeResetKey] = useState(0);
  const resolvedRef = useRef(false);
  const chime = useNewOfferChime();

  // `onResolved` vem do componente pai (DriverRideOfferOverlay/RidesScreen) e
  // pode trocar de identidade a cada render dele — sem essa ref, incluir
  // `onResolved` nas deps do efeito abaixo reiniciava o efeito inteiro
  // (parava e tocava o som de novo) toda vez que o pai re-renderizasse por
  // qualquer motivo alheio. A ref sempre aponta pra versão mais atual sem
  // disparar o efeito.
  const onResolvedRef = useRef(onResolved);
  onResolvedRef.current = onResolved;

  // Tela fullscreen dedicada: a única saída é Recusar ou Aceitar (swipe) —
  // suprime o voltar físico do Android enquanto estiver montada.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => sub.remove();
  }, []);

  // Contagem regressiva — 1s — + som em loop enquanto a oferta está na tela.
  // Em modo simulado, a contagem continua visualmente mas NUNCA força
  // resolução sozinha — a tela fica exposta até o motorista arrastar pra
  // aceitar ou recusar.
  useEffect(() => {
    resolvedRef.current = false;
    setSecondsLeft(secondsUntil(offer.expiresAt));
    chime.start();

    const interval = setInterval(() => {
      const left = secondsUntil(offer.expiresAt);
      setSecondsLeft(Math.max(0, left));
      if (!simulated && left <= 0 && !resolvedRef.current) {
        resolvedRef.current = true;
        clearInterval(interval);
        chime.stop();
        void rideOfferService.recusar(offer.corridaId).catch(() => {});
        onResolvedRef.current('expired');
      }
    }, 1000);
    return () => {
      clearInterval(interval);
      chime.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offer.corridaId, offer.expiresAt, offer.tempoAceiteSeg, simulated]);

  const handleAccept = async () => {
    if (submitting || resolvedRef.current) return;
    setSubmitting('accept');
    setError(null);
    if (simulated) {
      resolvedRef.current = true;
      chime.stop();
      onResolvedRef.current('accepted');
      return;
    }
    try {
      await rideOfferService.aceitar(offer, offer.requerConfirmacaoServicos ? true : undefined);
      resolvedRef.current = true;
      chime.stop();
      onResolvedRef.current('accepted');
    } catch (err) {
      // Backend reforça a janela de aceite (409 OFFER_EXPIRED): a oferta
      // sumiu da fila antes do aceite chegar — encerra o card em vez de
      // sugerir "tente de novo".
      const code = (err as { response?: { data?: { code?: string } } })?.response?.data?.code;
      if (code === 'OFFER_EXPIRED') {
        resolvedRef.current = true;
        chime.stop();
        onResolvedRef.current('expired');
        return;
      }
      // RN-054 — 409 DRIVER_BUSY: o servidor recusa aceite de quem já está
      // em outra corrida (a oferta some na próxima consulta).
      if (code === 'DRIVER_BUSY') {
        setError('Você já está em outra corrida — finalize-a antes de aceitar uma nova.');
        setSubmitting(null);
        return;
      }
      setError('Não foi possível aceitar — talvez outro motorista já tenha aceitado.');
      setSubmitting(null);
    }
  };

  const handleDecline = async () => {
    if (submitting || resolvedRef.current) return;
    setSubmitting('decline');
    setError(null);
    if (simulated) {
      resolvedRef.current = true;
      chime.stop();
      onResolvedRef.current('declined');
      return;
    }
    try {
      await rideOfferService.recusar(offer.corridaId);
      resolvedRef.current = true;
      chime.stop();
      onResolvedRef.current('declined');
    } catch {
      setError('Não foi possível recusar. Tente novamente.');
      setSubmitting(null);
    }
  };

  // Missão Enterprise Gold Final (achado M) — o gesto de deslizar SEMPRE
  // termina com o thumb no fim (SwipeToAccept não sabe se o accept real
  // aconteceu); quando a corrida exige confirmação, intercepta aqui em vez
  // de chamar handleAccept direto.
  const handleSwipeAccept = () => {
    if (offer.requerConfirmacaoServicos) { setConfirmVisible(true); return; }
    void handleAccept();
  };

  const handleConfirmarEAceitar = () => {
    setConfirmVisible(false);
    void handleAccept();
  };

  const handleCancelarConfirmacao = () => {
    setConfirmVisible(false);
    setSwipeResetKey((k) => k + 1);
  };

  const urgent = secondsLeft <= 5;
  const countdownColor = urgent ? colors.error : secondsLeft <= 10 ? colors.warning : colors.text;
  const formaPagamentoLabel = offer.formaPagamento ? PAGAMENTO_LABEL[offer.formaPagamento] : 'Não informado';
  const categoriaLabel = rotuloCategoriaOferta(offer);

  return (
    <View style={styles.backdrop} pointerEvents="box-none">
      <ScreenBackground>
        <View style={styles.safeArea}>
          {/* ── Cabeçalho — abaixo da faixa reservada pra logomarca do fundo ── */}
          <View style={styles.header}>
            <View style={styles.headerSide}>
              <TouchableOpacity
                style={styles.closeBtn}
                onPress={handleDecline}
                disabled={!!submitting}
                activeOpacity={0.8}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                {submitting === 'decline' ? <ActivityIndicator color={colors.textSecondary} size="small" /> : <X size={18} color={colors.textSecondary} />}
              </TouchableOpacity>
            </View>
            <View style={styles.headerTitleWrap}>
              <Text style={styles.headerTitle}>Nova Solicitação</Text>
              {/* F4-11 — categoria pedida pelo passageiro, em destaque no topo */}
              {categoriaLabel ? (
                <Text style={styles.headerCategoria} numberOfLines={1}>{categoriaLabel}</Text>
              ) : (
                <Text style={styles.headerSubtitle}>Avalie os detalhes da corrida</Text>
              )}
            </View>
            <View style={styles.headerSideRight}>
              <View style={[styles.countdownPill, { borderColor: countdownColor }]}>
                <Clock size={12} color={countdownColor} />
                <Text style={[styles.countdownText, { color: countdownColor }]}>{secondsLeft}s</Text>
              </View>
            </View>
          </View>

          <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
            <OfferMap colors={colors} isDarkStyle={isDarkStyle} offer={offer} />

            {/* ── Endereços ── */}
            <View style={styles.addressCard}>
              <View style={styles.addressRow}>
                <View style={styles.addressDotCol}>
                  <View style={[styles.dot, { backgroundColor: colors.text }]} />
                </View>
                <View style={styles.addressTextCol}>
                  <Text style={styles.addressLabel}>Origem (buscar passageiro)</Text>
                  <Text style={styles.addressValue}>{offer.origemEndereco}</Text>
                </View>
                <View style={styles.addressKmCol}>
                  <Text style={styles.addressKm}>{formatKm(offer.metricas.distanciaEmbarqueKm)}</Text>
                  <ChevronRight size={16} color={colors.textSecondary} />
                </View>
              </View>
              <View style={styles.addressConnector}><View style={styles.dottedLine} /></View>
              <View style={styles.addressRow}>
                <View style={styles.addressDotCol}>
                  <View style={[styles.dot, { backgroundColor: colors.success }]} />
                </View>
                <View style={styles.addressTextCol}>
                  <Text style={styles.addressLabel}>Destino (corrida)</Text>
                  <Text style={styles.addressValue}>{offer.destinoEndereco}</Text>
                </View>
                <View style={styles.addressKmCol}>
                  <Text style={styles.addressKm}>{formatKm(offer.metricas.distanciaCorridaKm)}</Text>
                  <ChevronRight size={16} color={colors.textSecondary} />
                </View>
              </View>
            </View>

            {/* ── Paradas — só quando existirem ── */}
            {offer.paradas.length > 0 && (
              <View style={styles.paradasBlock}>
                {offer.paradas.map((parada, i) => (
                  <View key={`${parada.endereco}-${i}`} style={styles.paradaRow}>
                    <Text style={styles.paradaIndex}>Parada {i + 1}</Text>
                    <Text style={styles.paradaEndereco} numberOfLines={2}>{parada.endereco}</Text>
                  </View>
                ))}
              </View>
            )}

            {/* ── Resumo da viagem ── */}
            <View style={styles.summaryRow}>
              <View style={styles.summaryCol}>
                <Route size={18} color={colors.textSecondary} />
                <Text style={styles.summaryLabel}>Distância total</Text>
                <Text style={styles.summaryValue}>{formatKm(offer.metricas.distanciaTotalKm)}</Text>
              </View>
              <View style={styles.summaryColDivider} />
              <View style={styles.summaryCol}>
                <Clock size={18} color={colors.textSecondary} />
                <Text style={styles.summaryLabel}>Tempo estimado</Text>
                <Text style={styles.summaryValue}>{offer.metricas.tempoTotalMin} min</Text>
              </View>
              <View style={styles.summaryColDivider} />
              <View style={styles.summaryCol}>
                <Milestone size={18} color={colors.textSecondary} />
                <Text style={styles.summaryLabel}>Tipo de corrida</Text>
                <Text style={styles.summaryValue}>{TIPO_CORRIDA_LABEL[offer.tipoCorrida]}</Text>
              </View>
            </View>

            {/* ── Serviços Personalizados ── */}
            {offer.servicos.length > 0 && (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Serviços solicitados</Text>
                <ServicesCarousel colors={colors} servicos={offer.servicos} />
              </View>
            )}

            {/* ── Observação do passageiro — só quando existir ── */}
            {offer.observacao && (
              <View style={styles.observacaoRow}>
                <MessageCircle size={18} color={colors.textSecondary} />
                <Text style={styles.observacaoText}>{offer.observacao}</Text>
                <ChevronRight size={16} color={colors.textSecondary} />
              </View>
            )}

            {/* ── Ganho do motorista + forma de pagamento ── */}
            <View style={styles.bottomCard}>
              <View style={styles.bottomCardCol}>
                <View style={styles.bottomCardHeaderRow}>
                  <Text style={styles.bottomCardLabel}>Você vai receber</Text>
                  <Info size={13} color={colors.textSecondary} />
                </View>
                <Text style={styles.earningsValue}>{formatBRL(offer.ganhoMotorista.valorMotorista)}</Text>
                <View style={styles.estimatePill}><Text style={styles.estimatePillText}>Valor estimado</Text></View>
                <View style={styles.earningsBreakdown}>
                  <View style={styles.earningsBreakdownRow}>
                    <Text style={styles.earningsBreakdownLabel}>Tarifa base</Text>
                    <Text style={styles.earningsBreakdownValue}>{formatBRL(offer.financeiro.tarifaBase)}</Text>
                  </View>
                  {offer.financeiro.servicosPersonalizados > 0 && (
                    <View style={styles.earningsBreakdownRow}>
                      <Text style={styles.earningsBreakdownLabel}>Serviços</Text>
                      <Text style={styles.earningsBreakdownValue}>{formatBRL(offer.financeiro.servicosPersonalizados)}</Text>
                    </View>
                  )}
                  {offer.financeiro.taxasAdicionais > 0 && (
                    <View style={styles.earningsBreakdownRow}>
                      <Text style={styles.earningsBreakdownLabel}>Taxas adicionais</Text>
                      <Text style={styles.earningsBreakdownValue}>{formatBRL(offer.financeiro.taxasAdicionais)}</Text>
                    </View>
                  )}
                </View>
              </View>
              <View style={styles.bottomCardDivider} />
              <View style={styles.bottomCardCol}>
                <Text style={styles.bottomCardLabel}>Forma de pagamento</Text>
                <View style={styles.paymentRow}>
                  <Wallet size={16} color={colors.text} />
                  <Text style={styles.paymentLabel} numberOfLines={1}>{formaPagamentoLabel}</Text>
                  <ChevronRight size={16} color={colors.textSecondary} />
                </View>
              </View>
            </View>

            {error && <Text style={styles.errorText}>{error}</Text>}
          </ScrollView>

          {/* ── Ações — fora do scroll, sempre alcançáveis ── */}
          <SafeAreaView edges={['bottom']} style={styles.footer}>
            <TouchableOpacity
              style={styles.declineBtn}
              onPress={handleDecline}
              disabled={!!submitting}
              activeOpacity={0.85}
            >
              {submitting === 'decline' ? <ActivityIndicator color={colors.textSecondary} size="small" /> : <Text style={styles.declineBtnText}>Recusar</Text>}
            </TouchableOpacity>
            <View style={styles.acceptWrap}>
              <SwipeToAccept key={swipeResetKey} colors={colors} submitting={submitting === 'accept'} onAccept={handleSwipeAccept} />
            </View>
          </SafeAreaView>
        </View>
      </ScreenBackground>

      {/* Missão Enterprise Gold Final (achado M) — exigirConfirmacaoMotorista:
          confirmação explícita ANTES de aceitar, listando os serviços
          adicionais que o motorista está se comprometendo a executar. */}
      <Modal visible={confirmVisible} animationType="fade" transparent onRequestClose={handleCancelarConfirmacao}>
        <View style={styles.confirmOverlay}>
          <View style={styles.confirmCard}>
            <Text style={styles.confirmTitle}>Confirmar serviços adicionais</Text>
            <Text style={styles.confirmBody}>Você confirma que executará os serviços adicionais desta corrida?</Text>
            {offer.servicos.length > 0 && (
              <View style={styles.confirmServicesList}>
                {offer.servicos.map((sv) => (
                  <Text key={sv.id} style={styles.confirmServiceItem}>• {sv.nome}</Text>
                ))}
              </View>
            )}
            <View style={styles.confirmActions}>
              <TouchableOpacity style={styles.confirmCancelBtn} onPress={handleCancelarConfirmacao} activeOpacity={0.8}>
                <Text style={styles.confirmCancelText}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.confirmAcceptBtn} onPress={handleConfirmarEAceitar} activeOpacity={0.8}>
                <Text style={styles.confirmAcceptText}>Confirmar</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

function secondsUntil(isoDate: string): number {
  return Math.max(0, Math.round((new Date(isoDate).getTime() - Date.now()) / 1000));
}

// ─── Estilos ─────────────────────────────────────────────────────────────

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    backdrop: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 20 },
    safeArea: { flex: 1 },

    header: {
      flexDirection: 'row', alignItems: 'center',
      paddingTop: LOGO_SAFE_TOP + spacing.xxl, paddingHorizontal: spacing.lg, paddingBottom: spacing.sm,
    },
    headerSide: { flex: 1 },
    headerSideRight: { flex: 1, alignItems: 'flex-end' },
    headerTitleWrap: { alignItems: 'center' },
    headerTitle: { fontSize: typography.fontSize.md, fontWeight: typography.fontWeight.extraBold, color: c.text, letterSpacing: 0.2 },
    headerSubtitle: { fontSize: typography.fontSize.xs, color: c.textSecondary, marginTop: 1 },
    headerCategoria: { fontSize: typography.fontSize.xs, fontWeight: '700', color: c.turquoise, marginTop: 1 },
    closeBtn: {
      width: 36, height: 36, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center',
      backgroundColor: c.card, borderWidth: 1, borderColor: c.cardBorder,
    },
    countdownPill: {
      flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1.5, borderRadius: radius.full,
      paddingHorizontal: 10, paddingVertical: 6, backgroundColor: c.card,
    },
    countdownText: { fontSize: 13, fontWeight: typography.fontWeight.extraBold },

    scroll: { flex: 1 },
    scrollContent: { paddingHorizontal: spacing.lg, paddingBottom: spacing.lg, gap: spacing.md },

    section: { gap: spacing.xs },
    sectionTitle: { fontSize: 11.5, fontWeight: typography.fontWeight.bold, color: c.textSecondary },

    addressCard: {
      backgroundColor: c.card, borderRadius: radius.lg, borderWidth: 1, borderColor: c.cardBorder,
      padding: spacing.md,
    },
    addressRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
    addressDotCol: { width: 12, alignItems: 'center', paddingTop: 5 },
    dot: { width: 10, height: 10, borderRadius: 5 },
    addressConnector: { paddingLeft: 5 },
    dottedLine: { width: 1.5, height: 14, borderLeftWidth: 1.5, borderLeftColor: c.cardBorder, borderStyle: 'dashed' },
    addressTextCol: { flex: 1 },
    addressLabel: { fontSize: 11.5, color: c.textSecondary, marginBottom: 2 },
    addressValue: { fontSize: typography.fontSize.sm, fontWeight: typography.fontWeight.bold, color: c.text },
    addressKmCol: { alignItems: 'flex-end', gap: 2 },
    addressKm: { fontSize: 12.5, fontWeight: typography.fontWeight.bold, color: c.text },

    paradasBlock: {
      backgroundColor: c.card, borderRadius: radius.lg, borderWidth: 1, borderColor: c.cardBorder,
      paddingVertical: spacing.xs, paddingHorizontal: spacing.md,
    },
    paradaRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: 6 },
    paradaIndex: { fontSize: 11.5, color: c.turquoiseText, fontWeight: typography.fontWeight.bold },
    paradaEndereco: { flex: 1, fontSize: typography.fontSize.sm, color: c.text },

    summaryRow: {
      flexDirection: 'row', backgroundColor: c.card, borderRadius: radius.lg,
      borderWidth: 1, borderColor: c.cardBorder, paddingVertical: spacing.sm,
    },
    summaryCol: { flex: 1, alignItems: 'center', gap: 4 },
    summaryColDivider: { width: 1, backgroundColor: c.cardBorder },
    summaryLabel: { fontSize: 10.5, color: c.textSecondary, textAlign: 'center' },
    summaryValue: { fontSize: typography.fontSize.sm, fontWeight: typography.fontWeight.extraBold, color: c.text },

    observacaoRow: {
      flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
      backgroundColor: c.card, borderRadius: radius.lg, borderWidth: 1, borderColor: c.cardBorder,
      padding: spacing.md,
    },
    observacaoText: { flex: 1, fontSize: typography.fontSize.sm, color: c.text },

    bottomCard: {
      flexDirection: 'row', backgroundColor: c.card, borderRadius: radius.lg,
      borderWidth: 1, borderColor: c.cardBorder, padding: spacing.md,
    },
    bottomCardCol: { flex: 1, gap: 4 },
    bottomCardDivider: { width: 1, backgroundColor: c.cardBorder, marginHorizontal: spacing.sm },
    bottomCardHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    bottomCardLabel: { fontSize: 12, color: c.textSecondary, fontWeight: typography.fontWeight.semiBold },
    earningsValue: { fontSize: 24, fontWeight: typography.fontWeight.extraBold, color: c.text, marginTop: 2 },
    estimatePill: {
      alignSelf: 'flex-start', backgroundColor: c.background, borderRadius: radius.full,
      paddingHorizontal: 8, paddingVertical: 2, marginTop: 4,
    },
    estimatePillText: { fontSize: 10, color: c.textSecondary },
    earningsBreakdown: { marginTop: 6, gap: 2 },
    earningsBreakdownRow: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm },
    earningsBreakdownLabel: { fontSize: 10.5, color: c.textSecondary },
    earningsBreakdownValue: { fontSize: 10.5, color: c.textSecondary, fontWeight: typography.fontWeight.semiBold },
    paymentRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
    paymentLabel: { fontSize: typography.fontSize.sm, fontWeight: typography.fontWeight.bold, color: c.text, flex: 1 },

    errorText: { color: c.error, fontSize: typography.fontSize.xs, textAlign: 'center' },

    footer: {
      flexDirection: 'row', gap: spacing.sm,
      paddingHorizontal: spacing.lg, paddingTop: spacing.sm,
      borderTopWidth: 1, borderTopColor: c.cardBorder, backgroundColor: c.background,
    },
    declineBtn: {
      flexBasis: '36%', height: 64, borderRadius: radius.full,
      backgroundColor: c.card, borderWidth: 1.5, borderColor: c.cardBorder,
      alignItems: 'center', justifyContent: 'center',
    },
    declineBtnText: { fontSize: typography.fontSize.sm, fontWeight: typography.fontWeight.bold, color: c.text },
    acceptWrap: { flex: 1 },

    confirmOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', paddingHorizontal: 28 },
    confirmCard: {
      backgroundColor: c.card, borderRadius: radius.xl, borderWidth: 1, borderColor: c.cardBorder,
      padding: spacing.lg,
    },
    confirmTitle: { fontSize: typography.fontSize.md, fontWeight: typography.fontWeight.extraBold, color: c.text, marginBottom: 6 },
    confirmBody: { fontSize: typography.fontSize.sm, color: c.textSecondary, marginBottom: 12 },
    confirmServicesList: { marginBottom: 16, gap: 2 },
    confirmServiceItem: { fontSize: 12.5, color: c.text },
    confirmActions: { flexDirection: 'row', gap: spacing.sm },
    confirmCancelBtn: {
      flex: 1, borderRadius: radius.md, paddingVertical: 13, alignItems: 'center',
      borderWidth: 1, borderColor: c.cardBorder,
    },
    confirmCancelText: { fontSize: typography.fontSize.sm, fontWeight: typography.fontWeight.semiBold, color: c.text },
    confirmAcceptBtn: { flex: 1, borderRadius: radius.md, paddingVertical: 13, alignItems: 'center', backgroundColor: c.primary },
    confirmAcceptText: { fontSize: typography.fontSize.sm, fontWeight: typography.fontWeight.bold, color: c.textInverse },
  });
}

function createMapStyles(c: ThemeColors) {
  return StyleSheet.create({
    mapWrap: { height: 210, borderRadius: radius.lg, overflow: 'hidden', ...shadows.sm },
    mapFallback: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: c.card },
    mapFallbackText: { fontSize: 12, color: c.textSecondary },
    driverMarker: {
      width: 32, height: 32, borderRadius: 16, backgroundColor: c.turquoise,
      alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: c.background,
    },
    originPin: {
      width: 20, height: 20, borderRadius: 10, backgroundColor: c.success,
      borderWidth: 3, borderColor: c.background, ...shadows.sm,
    },
    overlayPill: {
      position: 'absolute', top: 12, left: 12, flexDirection: 'row', alignItems: 'center', gap: 8,
      backgroundColor: c.card, borderRadius: radius.lg, paddingHorizontal: 12, paddingVertical: 8,
      ...shadows.sm,
    },
    overlayKm: { fontSize: 16, fontWeight: typography.fontWeight.extraBold, color: c.text },
    overlaySub: { fontSize: 11, color: c.textSecondary },
    recenterBtn: {
      position: 'absolute', bottom: 12, right: 12, width: 40, height: 40, borderRadius: 20,
      backgroundColor: c.card, alignItems: 'center', justifyContent: 'center', ...shadows.sm,
    },
  });
}

function createListStyles(c: ThemeColors) {
  return StyleSheet.create({
    servicesRow: { flexDirection: 'row', gap: spacing.md, paddingVertical: 4 },
    serviceItem: { alignItems: 'center', width: 64, gap: 6 },
    serviceIconCircle: {
      width: 48, height: 48, borderRadius: 24, backgroundColor: c.card,
      borderWidth: 1, borderColor: c.cardBorder, alignItems: 'center', justifyContent: 'center',
    },
    serviceLabel: { fontSize: 10.5, color: c.textSecondary, textAlign: 'center' },
  });
}

function createSwipeStyles(c: ThemeColors) {
  return StyleSheet.create({
    track: {
      height: SWIPE_THUMB_SIZE + SWIPE_THUMB_MARGIN * 2, borderRadius: radius.full,
      backgroundColor: c.turquoise, justifyContent: 'center', overflow: 'hidden',
    },
    labelWrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
    labelTitle: { fontSize: typography.fontSize.md, fontWeight: typography.fontWeight.extraBold, color: c.textInverse },
    labelSub: { fontSize: 11, color: c.textInverse, opacity: 0.85, marginTop: 1 },
    thumb: {
      position: 'absolute', left: SWIPE_THUMB_MARGIN, top: SWIPE_THUMB_MARGIN,
      width: SWIPE_THUMB_SIZE, height: SWIPE_THUMB_SIZE, borderRadius: SWIPE_THUMB_SIZE / 2,
      backgroundColor: c.background, alignItems: 'center', justifyContent: 'center', ...shadows.sm,
    },
    thumbArrow: { fontSize: 22, fontWeight: '900', color: c.turquoiseText, marginLeft: 2 },
  });
}
