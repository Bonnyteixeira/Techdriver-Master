import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, ScrollView, Animated, PanResponder, Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { Building2, Fuel } from 'lucide-react-native';
import { useTheme, ThemeColors } from '@shared/theme';
import { Routes } from '@navigation/routes';
import { useAppStore } from '@store/app.store';
import DriverMenu from './DriverMenu';
import BiometricActivationModal from '@modules/auth/biometric/BiometricActivationModal';
import HomeMap, { HomeMapHandle, HeatmapPoint } from './HomeMap';
import { homeIntelligenceService, GeofenceOverlay, GasStation, StatusOperacionalNivel } from './homeIntelligence.service';
import { useDriverStore } from '../store/driver.store';
import { motoristaService } from '../services/motorista.service';
import { driverService } from '../services/driver.service';
import { classificarErroFicarOnline } from './onlineToggleErro';
import { historyService } from '@modules/driver/services/history.service';
import { walletService } from '@modules/driver/services/wallet.service';
import { useDriverLocationTracking } from '../rides/useDriverLocationTracking';
import { DriverCoords } from '../services/driverLocation.service';
import { api } from '@core/api/axios';
import { Endpoints } from '@core/api/endpoints';

const fmtMoeda = (v: number) => {
  const n = Number(v);
  return (Number.isFinite(n) ? n : 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
};

const fmtDataHora = (iso: string) => new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

function fmtTempoOnline(minutos: number): string {
  const total = Number.isFinite(minutos) ? minutos : 0;
  const h = Math.floor(total / 60);
  const m = Math.round(total % 60);
  if (h === 0) return `${m}min`;
  if (m === 0) return `${h}h`;
  return `${h}h${m}min`;
}

// ─── Icon helpers ─────────────────────────────────────────────────────────────
function HamburgerIcon() {
  const { colors } = useTheme();
  return (
    <View style={{ width: 22, height: 16, justifyContent: 'space-between' }}>
      <View style={{ width: 22, height: 2.5, backgroundColor: colors.text, borderRadius: 1.5 }} />
      <View style={{ width: 16, height: 2.5, backgroundColor: colors.text, borderRadius: 1.5 }} />
      <View style={{ width: 22, height: 2.5, backgroundColor: colors.text, borderRadius: 1.5 }} />
    </View>
  );
}

function CrosshairIcon() {
  const { colors } = useTheme();
  return (
    <View style={{ width: 22, height: 22, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: 14, height: 14, borderRadius: 7, borderWidth: 1.5, borderColor: colors.text, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: colors.text }} />
      </View>
      <View style={{ position: 'absolute', width: 22, height: 1.5, backgroundColor: colors.text }} />
      <View style={{ position: 'absolute', width: 1.5, height: 22, backgroundColor: colors.text }} />
    </View>
  );
}

// Modo Navegação — seta apontando pro topo (indicador de curso), liga o
// efeito "heading-up" do mapa (câmera gira com o sentido do trajeto + tilt
// 3D), idêntico ao Google Maps/Waze navegando — ver HomeMap.tsx.
function NavigationModeIcon({ active }: { active?: boolean }) {
  const { colors } = useTheme();
  const c = active ? colors.turquoise : colors.text;
  return (
    <View style={{ width: 20, height: 20, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: 0, height: 0, borderLeftWidth: 8, borderRightWidth: 8, borderBottomWidth: 18, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderBottomColor: c }} />
    </View>
  );
}

// Camada de trânsito — semáforo (3 pontos empilhados), liga/desliga
// showsTraffic do MapView.
function TrafficIcon({ active }: { active?: boolean }) {
  const { colors } = useTheme();
  const border = active ? colors.turquoise : colors.text;
  return (
    <View style={{ width: 14, height: 20, borderRadius: 4, borderWidth: 1.5, borderColor: border, alignItems: 'center', justifyContent: 'space-evenly', paddingVertical: 3 }}>
      <View style={{ width: 4.5, height: 4.5, borderRadius: 2.25, backgroundColor: colors.error }} />
      <View style={{ width: 4.5, height: 4.5, borderRadius: 2.25, backgroundColor: colors.warning }} />
      <View style={{ width: 4.5, height: 4.5, borderRadius: 2.25, backgroundColor: colors.success }} />
    </View>
  );
}

// Tipo de mapa (padrão/satélite) — dois quadrados sobrepostos, sugerindo
// camadas.
function MapTypeIcon({ active }: { active?: boolean }) {
  const { colors } = useTheme();
  const c = active ? colors.turquoise : colors.text;
  return (
    <View style={{ width: 22, height: 22 }}>
      <View style={{ position: 'absolute', top: 1, left: 1, width: 14, height: 14, borderWidth: 1.5, borderColor: c, borderRadius: 3 }} />
      <View style={{ position: 'absolute', bottom: 1, right: 1, width: 14, height: 14, borderWidth: 1.5, borderColor: c, borderRadius: 3 }} />
    </View>
  );
}

// Mapa de calor — 3 barrinhas de "densidade" crescente, liga/desliga o
// overlay de zonas com mais corridas/chamadas.
function HeatmapIcon({ active }: { active?: boolean }) {
  const { colors } = useTheme();
  const c = active ? colors.turquoise : colors.text;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 2.5, width: 20, height: 18 }}>
      <View style={{ width: 4.5, height: 8, borderRadius: 2, backgroundColor: colors.success }} />
      <View style={{ width: 4.5, height: 13, borderRadius: 2, backgroundColor: colors.warning }} />
      <View style={{ width: 4.5, height: 18, borderRadius: 2, backgroundColor: colors.error }} />
      {active && <View style={{ position: 'absolute', bottom: -6, width: 20, height: 2, borderRadius: 1, backgroundColor: c }} />}
    </View>
  );
}

function StatsIcon() {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 3, width: 22, height: 16 }}>
      <View style={{ width: 4, height: 7, backgroundColor: colors.text, borderRadius: 1 }} />
      <View style={{ width: 4, height: 11, backgroundColor: colors.text, borderRadius: 1 }} />
      <View style={{ width: 4, height: 16, backgroundColor: colors.text, borderRadius: 1 }} />
    </View>
  );
}

function ShieldIcon() {
  const { colors } = useTheme();
  return (
    <View style={{ width: 22, height: 22, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: 16, height: 18, borderTopLeftRadius: 8, borderTopRightRadius: 8, borderBottomLeftRadius: 3, borderBottomRightRadius: 3, borderWidth: 2, borderColor: colors.text, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ width: 8, height: 8, borderRadius: 4, borderWidth: 1.5, borderColor: colors.text, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: 3, height: 3, borderRadius: 1.5, backgroundColor: colors.text }} />
        </View>
      </View>
    </View>
  );
}

// ─── Toggle Online/Offline (arrastar a bolinha) ────────────────────────────────
const TOGGLE_WIDTH = 60;
const TOGGLE_HEIGHT = 32;
const KNOB_SIZE = 26;
const KNOB_MARGIN = 3;
const TOGGLE_TRAVEL = TOGGLE_WIDTH - KNOB_SIZE - KNOB_MARGIN * 2;

function OnlineToggle({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  const c = useTheme().colors;
  const pan = useRef(new Animated.Value(value ? TOGGLE_TRAVEL : 0)).current;
  const valueRef = useRef(value);
  valueRef.current = value;

  useEffect(() => {
    Animated.spring(pan, { toValue: value ? TOGGLE_TRAVEL : 0, useNativeDriver: false, friction: 8, tension: 60 }).start();
  }, [value, pan]);

  const responder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderMove: (_evt, gesture) => {
        const base = valueRef.current ? TOGGLE_TRAVEL : 0;
        const next = Math.max(0, Math.min(TOGGLE_TRAVEL, base + gesture.dx));
        pan.setValue(next);
      },
      onPanResponderRelease: (_evt, gesture) => {
        const base = valueRef.current ? TOGGLE_TRAVEL : 0;
        const finalPos = Math.max(0, Math.min(TOGGLE_TRAVEL, base + gesture.dx));
        const next = finalPos > TOGGLE_TRAVEL / 2;
        Animated.spring(pan, { toValue: next ? TOGGLE_TRAVEL : 0, useNativeDriver: false, friction: 8, tension: 60 }).start();
        if (next !== valueRef.current) onChange(next);
      },
    }),
  ).current;

  return (
    <TouchableOpacity
      activeOpacity={0.9}
      onPress={() => onChange(!value)}
      style={[toggleStyles(c).track, value ? toggleStyles(c).trackOn : toggleStyles(c).trackOff]}
    >
      <Animated.View
        {...responder.panHandlers}
        style={[toggleStyles(c).knob, value ? toggleStyles(c).knobOn : toggleStyles(c).knobOff, { transform: [{ translateX: pan }] }]}
      />
    </TouchableOpacity>
  );
}

function toggleStyles(c: ThemeColors) {
  return StyleSheet.create({
    track: {
      width: TOGGLE_WIDTH,
      height: TOGGLE_HEIGHT,
      borderRadius: TOGGLE_HEIGHT / 2,
      backgroundColor: c.card,
      borderWidth: 1,
      borderColor: c.authBorder,
      justifyContent: 'center',
    },
    trackOn: {
      backgroundColor: c.success + '33',
      borderColor: c.success + '88',
    },
    trackOff: {
      backgroundColor: c.error + '22',
      borderColor: c.error + '77',
    },
    knob: {
      position: 'absolute',
      left: KNOB_MARGIN,
      width: KNOB_SIZE,
      height: KNOB_SIZE,
      borderRadius: KNOB_SIZE / 2,
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.5,
      shadowRadius: 4,
      elevation: 4,
    },
    knobOn: { backgroundColor: c.success, shadowColor: c.success },
    knobOff: { backgroundColor: c.error, shadowColor: c.error },
  });
}

// ─── Styles factory ───────────────────────────────────────────────────────────
function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: c.mapBg },

    topBarWrap: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 10 },
    topBar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 16,
      paddingVertical: 10,
    },
    iconBtn: {
      width: 46, height: 46,
      borderRadius: 23,
      backgroundColor: c.card + 'BF',
      borderWidth: 1, borderColor: c.cardBorder,
      alignItems: 'center', justifyContent: 'center',
    },
    notifBadge: {
      position: 'absolute', top: 0, right: 0,
      width: 16, height: 16, borderRadius: 8,
      backgroundColor: c.turquoise,
      alignItems: 'center', justifyContent: 'center',
    },
    notifBadgeText: { fontSize: 9, fontWeight: '700', color: c.black },
    iconBtnActive: { borderColor: c.turquoise, backgroundColor: c.turquoise + '22' },

    // Carrossel de estatísticas do topo (aberto pelo StatsIcon) — estilo
    // Uber Driver: cards soltos e roláveis, não presos ao card inferior.
    statsCarousel: { flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingTop: 10 },
    statCard: {
      backgroundColor: c.card + 'E0',
      borderWidth: 1, borderColor: c.cardBorder,
      borderRadius: 16,
      paddingHorizontal: 14, paddingVertical: 12,
      minWidth: 140,
      shadowColor: '#000', shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.25, shadowRadius: 8, elevation: 5,
    },
    statCardHeader: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 },
    statCardLabel: { fontSize: 11, color: c.authTextSecondary, fontWeight: '500' },
    statCardValue: { fontSize: 15, fontWeight: '700', color: c.turquoiseText },
    statCardSub: { fontSize: 10.5, color: c.authTextSecondary, marginTop: 3 },
    statArrow: { color: c.authTextSecondary, fontSize: 14 },

    fabRight: {
      position: 'absolute',
      right: 16,
      bottom: 150,
      zIndex: 8,
    },
    fabBtn: {
      width: 48, height: 48, borderRadius: 24,
      backgroundColor: c.card + 'E0',
      borderWidth: 1, borderColor: c.cardBorder,
      alignItems: 'center', justifyContent: 'center',
      shadowColor: '#000', shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.3, shadowRadius: 8, elevation: 6,
    },
    fabBtnActive: { borderColor: c.turquoise, backgroundColor: c.turquoise + '22' },

    // Velômetro flutuante — só aparece com fix de GPS válido (precisa de
    // liveCoords, ou seja, Online), estilo badge de app de mobilidade real.
    speedBadge: {
      position: 'absolute',
      left: 16,
      bottom: 120,
      width: 64, height: 64, borderRadius: 32,
      backgroundColor: c.card + 'E0',
      borderWidth: 1, borderColor: c.cardBorder,
      alignItems: 'center', justifyContent: 'center',
      shadowColor: '#000', shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.3, shadowRadius: 8, elevation: 8,
      zIndex: 8,
    },
    speedBadgeValue: { fontSize: 18, fontWeight: '800', color: c.text, lineHeight: 20 },
    speedBadgeUnit: { fontSize: 9, fontWeight: '600', color: c.authTextSecondary, letterSpacing: 0.5 },

    toggleRow: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 40,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 10,
      zIndex: 6,
    },
    toggleLabel: { fontSize: 12, fontWeight: '700', color: c.authTextSecondary, letterSpacing: 0.5 },
    toggleLabelOff: { color: c.error },
    toggleLabelOn: { color: c.success },

    // "Status Operacional da Cidade" — indicador discreto, canto superior
    // direito, abaixo da topBar (não disputa espaço com os 3 ícones).
    // No FLUXO, abaixo da topBar (antes absoluto em top:62, que ignorava o
    // recuo da área segura e podia cobrir os ícones — mesmo achado da Home
    // do passageiro no Galaxy A54, 2026-11-17).
    statusPill: {
      alignSelf: 'flex-end',
      marginRight: 16,
      marginTop: -2,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 12,
      backgroundColor: c.card + 'BF',
      borderWidth: 1,
      borderColor: c.cardBorder,
      zIndex: 9,
    },
    statusDot: { width: 7, height: 7, borderRadius: 3.5 },
    statusPillText: { fontSize: 11, fontWeight: '600', color: c.authTextSecondary },
  });
}

// ─── Main screen ──────────────────────────────────────────────────────────────
export default function HomeScreen() {
  const navigation = useNavigation<any>();
  const isOnline = useAppStore((s) => s.isOnline);
  const unreadNotifications = useAppStore((s) => s.unreadNotifications);
  const setIsOnline = useAppStore((s) => s.setIsOnline);
  const [menuOpen, setMenuOpen] = useState(false);
  const [statsOpen, setStatsOpen] = useState(false);
  const { colors } = useTheme();
  const styles = createStyles(colors);

  // Navegação entre as páginas do menu: sair de qualquer página aberta pelo
  // menu (setinha de voltar ou botão físico do Android) devolve o motorista
  // ao menu, não ao mapa — assim dá pra ir de Notificações direto pra
  // Carteira sem ter que reabrir o menu no hambúrguer a cada vez. Um ref (e
  // não state) porque a HomeScreen continua montada embaixo da pilha: o valor
  // sobrevive à ida e à volta sem re-renderizar o mapa. Fechar de propósito
  // (✕ ou toque fora) limpa a marca — nesse caso voltar pro mapa é o certo.
  const reabrirMenuAoVoltar = useRef(false);
  const closeMenu = useCallback(() => {
    reabrirMenuAoVoltar.current = false;
    setMenuOpen(false);
  }, []);
  const handleMenuNavigate = useCallback(() => {
    reabrirMenuAoVoltar.current = true;
    setMenuOpen(false);
  }, []);
  useFocusEffect(
    useCallback(() => {
      if (reabrirMenuAoVoltar.current) {
        reabrirMenuAoVoltar.current = false;
        setMenuOpen(true);
      }
    }, []),
  );
  const driverProfile = useDriverStore((s) => s.driverProfile);
  const setDriverProfile = useDriverStore((s) => s.setDriverProfile);
  const [liveCoords, setLiveCoords] = useState<DriverCoords | null>(null);

  // Coluna de ícones lateral do mapa (estilo Uber/99/inDriver) — todos
  // funcionais: recentralizar, trânsito, tipo de mapa e mapa de calor real
  // (GET /corridas/heatmap, já travado no próprio tenant no backend).
  const mapRef = useRef<HomeMapHandle>(null);
  const [mapType, setMapType] = useState<'standard' | 'satellite'>('standard');
  const [trafficOn, setTrafficOn] = useState(false);
  const [heatmapOn, setHeatmapOn] = useState(false);
  const [heatmapPoints, setHeatmapPoints] = useState<HeatmapPoint[] | null>(null);
  const [heatmapLoading, setHeatmapLoading] = useState(false);

  const toggleHeatmap = useCallback(() => {
    setHeatmapOn((prev) => {
      const next = !prev;
      if (next && !heatmapPoints && !heatmapLoading) {
        setHeatmapLoading(true);
        api.get(Endpoints.CORRIDA_HEATMAP)
          .then((res) => {
            const pontos = res.data?.data?.points ?? [];
            setHeatmapPoints(pontos.map((p: { lat: number; lng: number; weight?: number }) => ({
              latitude: p.lat,
              longitude: p.lng,
              weight: p.weight ?? 1,
            })));
          })
          .catch(() => setHeatmapPoints([]))
          .finally(() => setHeatmapLoading(false));
      }
      return next;
    });
  }, [heatmapPoints, heatmapLoading]);

  // "Região da Franquia" — cercas geográficas reais (GET /geofences, mesmo
  // dado do Painel Master), mesmo padrão liga/desliga + busca preguiçosa do
  // heatmap acima.
  const [geofencesOn, setGeofencesOn] = useState(false);
  const [geofences, setGeofences] = useState<GeofenceOverlay[] | null>(null);
  const [geofencesLoading, setGeofencesLoading] = useState(false);

  const toggleGeofences = useCallback(() => {
    setGeofencesOn((prev) => {
      const next = !prev;
      if (next && !geofences && !geofencesLoading) {
        setGeofencesLoading(true);
        homeIntelligenceService.getGeofences()
          .then(setGeofences)
          .finally(() => setGeofencesLoading(false));
      }
      return next;
    });
  }, [geofences, geofencesLoading]);

  // Centraliza o mapa na cidade da franquia (geocodificada em runtime) antes
  // do primeiro fix de GPS — só substitui o fallback hardcoded de São Paulo
  // em HomeMap.tsx, nunca sobrepõe o GPS real quando ele chegar.
  const [initialCenter, setInitialCenter] = useState<{ latitude: number; longitude: number } | null>(null);

  useEffect(() => {
    motoristaService.getMyProfile()
      .then((profile) => {
        if (!profile.city) return;
        const address = [profile.city, profile.state, 'Brasil'].filter(Boolean).join(', ');
        return homeIntelligenceService.geocodeAddress(address).then((coords) => {
          if (coords) setInitialCenter({ latitude: coords.lat, longitude: coords.lng });
        });
      })
      .catch(() => {});
  }, []);

  // "Posto de Combustível" — postos próximos reais (Places API via backend),
  // mesmo padrão liga/desliga + busca preguiçosa das FABs acima; usa a
  // posição atual (GPS ou, sem fix ainda, o centro geocodificado da cidade).
  const [gasStationsOn, setGasStationsOn] = useState(false);
  const [gasStations, setGasStations] = useState<GasStation[] | null>(null);
  const [gasStationsLoading, setGasStationsLoading] = useState(false);

  const toggleGasStations = useCallback(() => {
    setGasStationsOn((prev) => {
      const next = !prev;
      if (next && !gasStations && !gasStationsLoading) {
        const origin = liveCoords ?? initialCenter;
        if (origin) {
          setGasStationsLoading(true);
          homeIntelligenceService.getNearbyGasStations(origin.latitude, origin.longitude)
            .then(setGasStations)
            .finally(() => setGasStationsLoading(false));
        }
      }
      return next;
    });
  }, [gasStations, gasStationsLoading, liveCoords, initialCenter]);

  // "Status Operacional da Cidade" — indicador discreto (verde/amarelo/
  // vermelho), busca no mount e a cada 60s enquanto a Home estiver montada.
  const [statusOperacional, setStatusOperacional] = useState<{ nivel: StatusOperacionalNivel } | null>(null);

  useEffect(() => {
    let mounted = true;
    const fetchStatus = () => homeIntelligenceService.getStatusOperacional().then((r) => { if (mounted) setStatusOperacional(r); });
    fetchStatus();
    const interval = setInterval(fetchStatus, 60000);
    return () => { mounted = false; clearInterval(interval); };
  }, []);

  const STATUS_LABEL: Record<StatusOperacionalNivel, { label: string; color: string }> = {
    alto: { label: 'Movimento Alto', color: colors.success },
    moderado: { label: 'Movimento Moderado', color: colors.warning },
    baixo: { label: 'Movimento Baixo', color: colors.error },
  };

  // Velocidade em km/h — DriverCoords.speed vem em m/s (padrão Geolocation);
  // só mostra o velômetro com fix real (Online), nunca um "0" falso Offline.
  const speedKmh = liveCoords?.speed != null && liveCoords.speed >= 0
    ? Math.round(liveCoords.speed * 3.6)
    : null;

  // Limite de velocidade da via (Roads API — pode vir null fora da cobertura
  // do Google, comum fora dos EUA, não é bug) — throttle de 20s pra não
  // estourar quota a cada atualização de GPS.
  const [speedLimitKmh, setSpeedLimitKmh] = useState<number | null>(null);
  const lastSpeedLimitFetch = useRef(0);

  useEffect(() => {
    if (!liveCoords || speedKmh === null) return;
    const now = Date.now();
    if (now - lastSpeedLimitFetch.current < 20000) return;
    lastSpeedLimitFetch.current = now;
    homeIntelligenceService.getSpeedLimitKmh(liveCoords.latitude, liveCoords.longitude)
      .then(setSpeedLimitKmh);
  }, [liveCoords, speedKmh]);

  const speedExcessRatio = speedLimitKmh && speedKmh !== null && speedKmh > speedLimitKmh
    ? (speedKmh - speedLimitKmh) / speedLimitKmh
    : 0;
  const speedColor = speedExcessRatio > 0.15 ? colors.error : speedExcessRatio > 0 ? colors.warning : colors.text;

  // Modo Navegação — mapa gira pra acompanhar o sentido do trajeto (heading-
  // up) com tilt 3D e zoom de rua, igual Google Maps/Waze navegando; toda a
  // lógica de câmera vive em HomeMap.tsx, aqui só liga/desliga.
  const [navigationMode, setNavigationMode] = useState(false);

  // Carrossel de estatísticas do topo — 3 métricas escolhidas pelo que
  // realmente importa pro motorista checar de relance (mesmo padrão de
  // Uber/99/inDriver: ganho do dia, tempo online — eficiência R$/h — e
  // saldo disponível pra decidir se vale sacar). Nada de mock: reaproveita
  // GET /corridas/minhas/resumo-periodo (já traz tempoOnlineMinutos, só não
  // era usado ainda) e GET /wallets/me.
  const [resumoHoje, setResumoHoje] = useState<{ ganho: number; corridas: number; tempoOnlineMinutos: number } | null>(null);
  const [saldoDisponivel, setSaldoDisponivel] = useState<number | null>(null);
  // undefined = ainda carregando; null = motorista sem nenhuma corrida ainda.
  const [ultimaCorrida, setUltimaCorrida] = useState<{ valor: number; data: string } | null | undefined>(undefined);

  useEffect(() => {
    historyService.getResumo({ periodo: 'hoje' })
      .then((r) => setResumoHoje({
        ganho: Number(r.ganho ?? 0),
        corridas: Number(r.corridas ?? 0),
        tempoOnlineMinutos: Number(r.tempoOnlineMinutos ?? 0),
      }))
      .catch(() => {});
    walletService.getMinhaCarteira()
      .then((c) => setSaldoDisponivel(Number(c.wallet.balance ?? 0)))
      .catch(() => {});
    historyService.getMinhas({ status: 'FINALIZADA' }, 1, 1)
      .then(({ data }) => {
        const ultima = data[0];
        setUltimaCorrida(ultima ? { valor: Number(ultima.valorMotorista ?? 0), data: ultima.finalizadoAt } : null);
      })
      .catch(() => setUltimaCorrida(null));
  }, []);

  // Busca o próprio perfil (id/tenantId) uma vez por sessão — é o que falta
  // pro app conseguir montar POST /tracking/location sozinho enquanto só
  // "Online" (antes disso, só descobria essas duas informações de carona em
  // telas que já dependiam de uma corrida existir). Falha isolada não
  // derruba a tela — só significa que o GPS ocioso não liga até a próxima
  // tentativa (mesma filosofia usada em todo o resto do app).
  useEffect(() => {
    if (driverProfile) return;
    motoristaService.getMe().then(setDriverProfile).catch(() => {});
  }, [driverProfile, setDriverProfile]);

  // Reporta GPS de verdade enquanto Online e aguardando corrida — mesmo hook
  // já usado durante uma corrida aceita (useDriverLocationTracking), só que
  // aqui sem `rideId` (não existe corrida ainda). Sem isso, DispatchService
  // nunca via este motorista como candidato até ele já estar dentro de uma
  // corrida — cada teste exigia inserir um ping manual direto no banco.
  useDriverLocationTracking({
    ativo: isOnline && !!driverProfile,
    driverId: driverProfile?.id ?? null,
    tenantId: driverProfile?.tenantId ?? null,
    rideId: null,
    onPosition: setLiveCoords,
  });

  // Split 2 — Card de Oferta de Corrida: a detecção/renderização real vive
  // em DriverRideOfferOverlay (montado uma vez em AppNavigator, fora da
  // pilha) — não aqui. Ver esse arquivo pro motivo (duas instâncias de
  // useAudioPlayer quando HomeScreen e RidesScreen renderizavam cada uma o
  // seu próprio card pra mesma oferta).

  // Persiste o toggle no backend real (POST /motoristas/:id/status) —
  // atualização local otimista + melhor esforço no servidor, mesmo padrão
  // silencioso já usado em outras chamadas do app. Sem isso, o toggle nunca
  // gravava nada (chamava um endpoint morto) e o card "Tempo Online" do
  // Histórico nunca teria sessão nenhuma pra somar.
  //
  // P0-16 — não é mais otimista nem silencioso: o toggle só muda depois que
  // o servidor confirma. 403 (conta deixou de ser ATIVA) leva à tela de
  // situação da conta; outro erro volta o toggle e avisa o motorista.
  const setDriverOperational = useAppStore((s) => s.setDriverOperational);
  const [toggling, setToggling] = useState(false);
  const handleToggleOnline = useCallback(async (next: boolean) => {
    if (!driverProfile?.id || toggling) return;
    setToggling(true);
    try {
      await driverService.setOnlineStatus(driverProfile.id, next ? 'ONLINE' : 'OFFLINE');
      setIsOnline(next);
    } catch (err: any) {
      const erro = classificarErroFicarOnline(err);
      if (erro.tipo === 'DIARIA_PENDENTE') {
        // DIA-02 — o servidor recusa sem a diária de hoje paga; a conta segue
        // ativa. O CTA leva à Carteira, onde fica a cobrança Pix da diária
        // (gerada pelo DIA-01).
        setIsOnline(false);
        Alert.alert('Diária pendente', erro.mensagem, [
          { text: 'Agora não', style: 'cancel' },
          { text: 'Pagar diária via Pix', onPress: () => navigation.navigate(Routes.DRIVER_PLAN_AND_PAYMENTS as never) },
        ]);
      } else if (erro.tipo === 'CONTA_INATIVA') {
        setIsOnline(false);
        setDriverOperational(false);
        navigation.reset({ index: 0, routes: [{ name: Routes.DRIVER_ACCOUNT_STATUS }] });
      } else {
        Alert.alert('Não foi possível mudar seu status', erro.mensagem);
      }
    } finally {
      setToggling(false);
    }
  }, [driverProfile?.id, setIsOnline, setDriverOperational, toggling, navigation]);
  // (O estado online inicial vem do servidor: DriverNavigator lê
  // /motoristas/me/account-status antes de abrir esta tela.)

  return (
    <View style={styles.container}>
      <HomeMap
        ref={mapRef}
        liveCoords={liveCoords}
        mapType={mapType}
        showsTraffic={trafficOn}
        heatmapPoints={heatmapOn ? heatmapPoints : null}
        geofences={geofencesOn ? geofences : null}
        gasStations={gasStationsOn ? gasStations : null}
        initialCenter={initialCenter}
        navigationMode={navigationMode}
      />

      {speedKmh !== null && (
        <View style={styles.speedBadge}>
          <Text style={[styles.speedBadgeValue, { color: speedColor }]}>{speedKmh}</Text>
          <Text style={styles.speedBadgeUnit}>km/h</Text>
          {speedLimitKmh !== null && (
            <Text style={[styles.speedBadgeUnit, { marginTop: 1 }]}>lim. {speedLimitKmh}</Text>
          )}
        </View>
      )}

      {/* ── Top bar ── */}
      <SafeAreaView edges={['top']} style={styles.topBarWrap}>
        <View style={styles.topBar}>
          <TouchableOpacity style={styles.iconBtn} onPress={() => setMenuOpen(true)} activeOpacity={0.8}>
            <HamburgerIcon />
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.iconBtn, statsOpen && styles.iconBtnActive]}
            onPress={() => setStatsOpen((v) => !v)}
            activeOpacity={0.8}
          >
            <StatsIcon />
          </TouchableOpacity>

          <TouchableOpacity style={styles.iconBtn} onPress={() => navigation.navigate(Routes.DRIVER_NOTIFICATIONS)} activeOpacity={0.8}>
            <View style={{ width: 24, height: 24, alignItems: 'center', justifyContent: 'center' }}>
              <View style={{ width: 16, height: 12, borderTopLeftRadius: 8, borderTopRightRadius: 8, borderWidth: 2, borderBottomWidth: 0, borderColor: colors.text }} />
              <View style={{ width: 20, height: 2.5, backgroundColor: colors.text, borderRadius: 1 }} />
              <View style={{ width: 6, height: 6, borderRadius: 3, borderWidth: 1.5, borderColor: colors.text, marginTop: 1.5 }} />
            </View>
            {/* Contagem real de não lidas (mesma do passageiro) — antes era um "3" fixo. */}
            {unreadNotifications > 0 && (
              <View style={styles.notifBadge}><Text style={styles.notifBadgeText}>{unreadNotifications > 9 ? '9+' : unreadNotifications}</Text></View>
            )}
          </TouchableOpacity>
        </View>

        {/* "Status Operacional da Cidade" — no fluxo, logo abaixo da topBar. */}
        {statusOperacional && (
          <View style={styles.statusPill}>
            <View style={[styles.statusDot, { backgroundColor: STATUS_LABEL[statusOperacional.nivel].color }]} />
            <Text style={styles.statusPillText}>{STATUS_LABEL[statusOperacional.nivel].label}</Text>
          </View>
        )}

        {/* ── Carrossel de estatísticas — aberto/fechado por um único ícone,
            estilo Uber Driver (resumo do dia sempre no topo, não preso ao
            card inferior) ── */}
        {statsOpen && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.statsCarousel}
          >
            {/* Última corrida — valor + quando, primeiro feedback imediato
                depois de finalizar. */}
            <TouchableOpacity style={styles.statCard} onPress={() => navigation.navigate(Routes.DRIVER_HISTORY)} activeOpacity={0.85}>
              <View style={styles.statCardHeader}>
                <View style={{ width: 14, height: 10, borderRadius: 2, borderWidth: 1.5, borderColor: colors.pinOrigin }} />
                <Text style={styles.statCardLabel}>Última corrida</Text>
              </View>
              {ultimaCorrida === undefined ? (
                <Text style={styles.statCardValue}>Carregando…</Text>
              ) : ultimaCorrida === null ? (
                <Text style={styles.statCardSub}>Nenhuma corrida ainda</Text>
              ) : (
                <>
                  <Text style={styles.statCardValue}>{fmtMoeda(ultimaCorrida.valor)} <Text style={styles.statArrow}>›</Text></Text>
                  <Text style={styles.statCardSub}>{fmtDataHora(ultimaCorrida.data)}</Text>
                </>
              )}
            </TouchableOpacity>

            {/* Ganhos hoje — a primeira coisa que todo motorista checa,
                mesmo padrão de Uber/99/inDriver. */}
            <TouchableOpacity style={styles.statCard} onPress={() => navigation.navigate(Routes.DRIVER_EARNINGS)} activeOpacity={0.85}>
              <View style={styles.statCardHeader}>
                <View style={{ width: 14, height: 14, flexDirection: 'row', alignItems: 'flex-end', gap: 2 }}>
                  <View style={{ width: 3, height: 6, backgroundColor: colors.turquoise }} />
                  <View style={{ width: 3, height: 9, backgroundColor: colors.turquoise }} />
                  <View style={{ width: 3, height: 14, backgroundColor: colors.turquoise }} />
                </View>
                <Text style={styles.statCardLabel}>Ganhos hoje</Text>
              </View>
              <Text style={styles.statCardValue}>{resumoHoje ? fmtMoeda(resumoHoje.ganho) : '—'} <Text style={styles.statArrow}>›</Text></Text>
              <Text style={styles.statCardSub}>{resumoHoje ? `${resumoHoje.corridas} corrida(s) concluída(s)` : ''}</Text>
            </TouchableOpacity>

            {/* Tempo online hoje — sinal de eficiência (R$/h implícito), o
                que diferencia um app profissional de um placar simples. */}
            <TouchableOpacity style={styles.statCard} onPress={() => navigation.navigate(Routes.DRIVER_EARNINGS)} activeOpacity={0.85}>
              <View style={styles.statCardHeader}>
                <View style={{ width: 14, height: 14, borderRadius: 7, borderWidth: 1.5, borderColor: colors.avatarPurple, alignItems: 'center', justifyContent: 'center' }}>
                  <View style={{ width: 1.5, height: 5, backgroundColor: colors.avatarPurple, position: 'absolute', top: 2 }} />
                  <View style={{ width: 4, height: 1.5, backgroundColor: colors.avatarPurple, position: 'absolute', top: 6, left: 6.5 }} />
                </View>
                <Text style={styles.statCardLabel}>Tempo online hoje</Text>
              </View>
              <Text style={styles.statCardValue}>{resumoHoje ? fmtTempoOnline(resumoHoje.tempoOnlineMinutos) : '—'} <Text style={styles.statArrow}>›</Text></Text>
            </TouchableOpacity>

            {/* Saldo disponível — diferente de "ganhos hoje" (é o acumulado
                sacável), ajuda a decidir se vale ir pra Carteira agora. */}
            <TouchableOpacity style={styles.statCard} onPress={() => navigation.navigate(Routes.DRIVER_WALLET)} activeOpacity={0.85}>
              <View style={styles.statCardHeader}>
                <View style={{ width: 16, height: 11, borderRadius: 3, borderWidth: 1.5, borderColor: colors.success }} />
                <Text style={styles.statCardLabel}>Saldo disponível</Text>
              </View>
              <Text style={[styles.statCardValue, { color: colors.success }]}>{saldoDisponivel != null ? fmtMoeda(saldoDisponivel) : '—'} <Text style={styles.statArrow}>›</Text></Text>
            </TouchableOpacity>
          </ScrollView>
        )}
      </SafeAreaView>

      {/* ── FAB buttons (right) — coluna lateral estilo Uber/99/inDriver,
          todos funcionais ── */}
      <View style={styles.fabRight}>
        <TouchableOpacity
          style={styles.fabBtn}
          activeOpacity={0.85}
          onPress={() => mapRef.current?.recenter()}
        >
          <CrosshairIcon />
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.fabBtn, { marginTop: 12 }, navigationMode && styles.fabBtnActive]}
          activeOpacity={0.85}
          onPress={() => setNavigationMode((v) => !v)}
        >
          <NavigationModeIcon active={navigationMode} />
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.fabBtn, { marginTop: 12 }, trafficOn && styles.fabBtnActive]}
          activeOpacity={0.85}
          onPress={() => setTrafficOn((v) => !v)}
        >
          <TrafficIcon active={trafficOn} />
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.fabBtn, { marginTop: 12 }, mapType === 'satellite' && styles.fabBtnActive]}
          activeOpacity={0.85}
          onPress={() => setMapType((t) => (t === 'standard' ? 'satellite' : 'standard'))}
        >
          <MapTypeIcon active={mapType === 'satellite'} />
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.fabBtn, { marginTop: 12 }, heatmapOn && styles.fabBtnActive]}
          activeOpacity={0.85}
          onPress={toggleHeatmap}
        >
          <HeatmapIcon active={heatmapOn} />
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.fabBtn, { marginTop: 12 }, geofencesOn && styles.fabBtnActive]}
          activeOpacity={0.85}
          onPress={toggleGeofences}
        >
          <Building2 size={20} color={geofencesOn ? colors.turquoise : colors.text} />
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.fabBtn, { marginTop: 12 }, gasStationsOn && styles.fabBtnActive]}
          activeOpacity={0.85}
          onPress={toggleGasStations}
        >
          <Fuel size={20} color={gasStationsOn ? colors.turquoise : colors.text} />
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.fabBtn, { marginTop: 12 }]}
          onPress={() => navigation.navigate(Routes.DRIVER_SOS)}
          activeOpacity={0.85}
        >
          <ShieldIcon />
        </TouchableOpacity>
      </View>

      {/* ── Toggle Online/Offline — mapa fullscreen agora, sem card de rodapé
          pra seguir; fixo perto da base da tela. ── */}
      <View style={styles.toggleRow}>
        <Text style={[styles.toggleLabel, !isOnline && styles.toggleLabelOff]}>Offline</Text>
        <OnlineToggle value={isOnline} onChange={handleToggleOnline} />
        <Text style={[styles.toggleLabel, isOnline && styles.toggleLabelOn]}>Online</Text>
      </View>

      <DriverMenu visible={menuOpen} onClose={closeMenu} onNavigate={handleMenuNavigate} />
      <BiometricActivationModal />
    </View>
  );
}
