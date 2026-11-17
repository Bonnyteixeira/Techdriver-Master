import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { MapType } from 'react-native-maps';
import * as Location from 'expo-location';
import { Bell, Siren } from 'lucide-react-native';
import { useTheme, ThemeColors } from '@shared/theme';
import { Routes } from '@navigation/routes';
import { useAppStore } from '@store/app.store';
import { usePassengerStore } from '../store/passenger.store';
import { passengerService } from '../services/passenger.service';
import PassengerMenu from './PassengerMenu';
import HomeMap, { HomeMapHandle, NearbyDriver } from './HomeMap';
import BiometricActivationModal from '@modules/auth/biometric/BiometricActivationModal';
import { lembreteDaAbertura } from '@modules/shared/ratings/pendingRatings';
import { favoritesService } from '../favorites/favorites.service';
import { atalhosDaHome, AtalhoDestino } from './homeShortcuts';

// Reconsulta os carrinhos próximos a cada 15s enquanto a Home está montada —
// suficiente pra "sentir" movimento sem martelar o backend (sem polling
// agressivo, sem websocket dedicado que a infraestrutura ainda não tem).
const NEARBY_DRIVERS_POLL_MS = 15000;

const MAP_TYPE_CYCLE: MapType[] = ['standard', 'satellite', 'terrain'];

// ─── Icon helpers — mesmo conjunto/estilo de driver/home/HomeScreen.tsx,
// trocando só os ícones que fazem sentido pro passageiro. ──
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
    <View style={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: 23, height: 23, borderRadius: 11.5, borderWidth: 2.5, borderColor: colors.text, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.text }} />
      </View>
      <View style={{ position: 'absolute', width: 36, height: 2.5, backgroundColor: colors.text }} />
      <View style={{ position: 'absolute', width: 2.5, height: 36, backgroundColor: colors.text }} />
    </View>
  );
}

// Bússola — "Reorientar Norte" (volta a câmera pro norte-pra-cima tradicional).
function CompassIcon() {
  const { colors } = useTheme();
  return (
    <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, borderColor: colors.text, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: 0, height: 0, borderLeftWidth: 4, borderRightWidth: 4, borderBottomWidth: 8, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderBottomColor: colors.pinOrigin, marginBottom: -1 }} />
      <View style={{ width: 0, height: 0, borderLeftWidth: 4, borderRightWidth: 4, borderTopWidth: 8, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderTopColor: colors.authTextSecondary, marginTop: -1 }} />
    </View>
  );
}

// Camadas — alterna Padrão/Satélite/Terreno, mesma família visual de
// driver/home/HomeScreen.tsx MapTypeIcon (dois quadrados sobrepostos).
function LayersIcon({ active }: { active?: boolean }) {
  const { colors } = useTheme();
  const c = active ? colors.turquoise : colors.text;
  return (
    <View style={{ width: 22, height: 22 }}>
      <View style={{ position: 'absolute', top: 1, left: 1, width: 14, height: 14, borderWidth: 1.5, borderColor: c, borderRadius: 3 }} />
      <View style={{ position: 'absolute', bottom: 1, right: 1, width: 14, height: 14, borderWidth: 1.5, borderColor: c, borderRadius: 3 }} />
    </View>
  );
}

// Trânsito — semáforo (3 pontos empilhados), liga/desliga showsTraffic do
// MapView — mesmo ícone de driver/home/HomeScreen.tsx TrafficIcon.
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

function HeartIcon() {
  const { colors } = useTheme();
  return (
    <View style={{ width: 20, height: 20, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ flexDirection: 'row', marginTop: 2 }}>
        <View style={{ width: 8, height: 8, borderRadius: 4, borderWidth: 1.5, borderColor: colors.text, marginRight: -2 }} />
        <View style={{ width: 8, height: 8, borderRadius: 4, borderWidth: 1.5, borderColor: colors.text, marginLeft: -2 }} />
      </View>
      <View style={{ width: 0, height: 0, borderLeftWidth: 8, borderRightWidth: 8, borderTopWidth: 8, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderTopColor: colors.text, marginTop: -3 }} />
    </View>
  );
}

function SearchIcon({ color }: { color?: string } = {}) {
  const { colors } = useTheme();
  const c = color ?? colors.authTextSecondary;
  return (
    <View style={{ width: 18, height: 18, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: 12, height: 12, borderRadius: 6, borderWidth: 2, borderColor: c }} />
      <View style={{ position: 'absolute', bottom: 0, right: 0, width: 6, height: 2, backgroundColor: c, borderRadius: 1, transform: [{ rotate: '45deg' }] }} />
    </View>
  );
}

function PinIcon({ color }: { color: string }) {
  return (
    <View style={{ width: 16, height: 20, alignItems: 'center' }}>
      <View style={{ width: 14, height: 14, borderRadius: 7, borderWidth: 2, borderColor: color, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ width: 5, height: 5, borderRadius: 2.5, backgroundColor: color }} />
      </View>
      <View style={{ width: 0, height: 0, borderLeftWidth: 5, borderRightWidth: 5, borderTopWidth: 7, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderTopColor: color, marginTop: -2 }} />
    </View>
  );
}

// ─── Styles factory — mesmos tokens/valores de driver/home/HomeScreen.tsx ──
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

    // Indicador discreto de disponibilidade — "N motoristas próximos",
    // logo abaixo da top bar (não disputa espaço com os ícones).
    // No FLUXO, não absoluto: antes `position:absolute; top:62` ignorava o
    // recuo da área segura (absoluto não soma o padding da SafeAreaView) e,
    // com barra de status visível ou câmera na tela, a faixa cobria o botão
    // de menu — visto no Galaxy A54 (2026-11-17).
    availabilityPill: {
      marginLeft: 16,
      marginRight: 90,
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
      alignSelf: 'flex-start',
    },
    availabilityDot: { width: 7, height: 7, borderRadius: 3.5, backgroundColor: c.success, flexShrink: 0 },
    availabilityText: { fontSize: 11, fontWeight: '600', color: c.authTextSecondary, flexShrink: 1 },

    // Mais próximo da top bar (não mais no meio do mapa) — com 7 ícones
    // agora (Notificações/Favoritos entraram na coluna), começar mais alto
    // evita que o SOS, o último da fila, chegue perto do campo de busca.
    fabRight: {
      position: 'absolute',
      right: 16,
      top: '16%',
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
    // Mesmo tom de emergência da tela SOS do motorista (sosIconWrap/sosBtnText
    // — c.error translúcido), pra destacar visualmente que é uma ação
    // diferente dos outros FABs de mapa.
    fabBtnSos: { borderColor: c.error + '66', backgroundColor: c.error + '18' },

    // Único input da Home — "Para onde vamos?" — mapa fullscreen agora, sem
    // dashboard/card promocional/histórico fake pra seguir. Pill totalmente
    // arredondada + badge circular colorido pro ícone de busca, em vez do
    // retângulo com ícone solto de antes — mais próximo do padrão premium
    // dos grandes apps de mobilidade.
    searchWrap: { position: 'absolute', left: 16, right: 16, bottom: 32, zIndex: 6 },
    shortcutRow: { flexDirection: 'row', gap: 8, marginBottom: 10 },
    shortcutChip: { backgroundColor: c.authBg, borderRadius: 18, borderWidth: 1, borderColor: c.authBorder, paddingHorizontal: 16, paddingVertical: 8 },
    shortcutText: { fontSize: 13, fontWeight: '700', color: c.text },
    searchBar: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: c.authBg,
      borderRadius: 30,
      borderWidth: 1,
      borderColor: c.authBorder,
      paddingLeft: 6,
      paddingRight: 16,
      paddingVertical: 6,
      gap: 10,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.35,
      shadowRadius: 16,
      elevation: 12,
    },
    searchIconBadge: {
      width: 34, height: 34, borderRadius: 17,
      backgroundColor: c.turquoise,
      alignItems: 'center', justifyContent: 'center',
      shadowColor: c.turquoise, shadowOffset: { width: 0, height: 3 },
      shadowOpacity: 0.4, shadowRadius: 8, elevation: 4,
    },
    searchTextWrap: { flex: 1, alignItems: 'center' },
    searchLabel: { fontSize: 10, fontWeight: '700', color: c.authTextSecondary, textTransform: 'uppercase', letterSpacing: 0.6, marginBottom: 1, textAlign: 'center' },
    searchPlaceholder: { fontSize: 15, color: c.text, fontWeight: '700', textAlign: 'center' },
  });
}

// ─── Main screen ──────────────────────────────────────────────────────────────
export default function HomeScreen() {
  const navigation = useNavigation<any>();
  const [menuOpen, setMenuOpen] = useState(false);
  const [mapType, setMapType] = useState<MapType>('standard');
  const [trafficOn, setTrafficOn] = useState(false);
  const { colors } = useTheme();
  const styles = createStyles(colors);
  const unreadNotifications = useAppStore((s) => s.unreadNotifications);
  const franchiseCity = useAppStore((s) => s.city);
  const franchiseState = useAppStore((s) => s.state);
  const mapRef = useRef<HomeMapHandle>(null);

  // Reabre o menu ao voltar de uma página aberta por ele (setinha/botão
  // físico) — mesmo padrão de driver/home/HomeScreen.tsx (reabrirMenuAoVoltar).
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

  // RN-076 / D7 — avaliação pulável com lembrete: na abertura do app, se
  // houver corrida finalizada (últimos 7 dias) sem avaliação que ainda não
  // ganhou lembrete, pergunta uma vez. "Depois" não volta a insistir nela.
  useEffect(() => {
    let vivo = true;
    lembreteDaAbertura().then((p) => {
      if (!vivo || !p) return;
      Alert.alert(
        'Avalie sua corrida',
        `Como foi a corrida${p.nome ? ` com ${p.nome}` : ''}? Sua avaliação ajuda a manter a qualidade.`,
        [
          { text: 'Depois', style: 'cancel' },
          { text: 'Avaliar', onPress: () => navigation.navigate(Routes.PASSENGER_RIDE_DETAIL, { id: p.rideId }) },
        ],
      );
    });
    return () => { vivo = false; };
  }, [navigation]);

  // Perfil real do passageiro (nome/foto do autocadastro) — buscado uma vez
  // por sessão e cacheado no passenger.store, mesmo padrão de driver.store —
  // o User do AuthContext não guarda foto/dados extras do Passageiro.
  const passengerProfile = usePassengerStore((s) => s.passengerProfile);
  const setPassengerProfile = usePassengerStore((s) => s.setPassengerProfile);
  useEffect(() => {
    if (passengerProfile) return;
    passengerService.getMe().then(setPassengerProfile).catch(() => {});
  }, [passengerProfile, setPassengerProfile]);

  // COMP-F1-02 — atalhos Casa/Trabalho (dos Favoritos salvos), recarregados
  // ao voltar para a Home (o passageiro pode ter acabado de salvar um).
  const [atalhos, setAtalhos] = useState<AtalhoDestino[]>([]);
  useFocusEffect(
    useCallback(() => {
      favoritesService.list().then((l) => setAtalhos(atalhosDaHome(l))).catch(() => {});
    }, []),
  );
  const irParaAtalho = (a: AtalhoDestino) => {
    favoritesService.registrarUso(a.id).catch(() => {});
    navigation.navigate(Routes.PASSENGER_RIDE_REQUEST, { atalhoDestino: a.destino });
  };

  // Centro provisório da cidade da franquia (geocodificada) — pra Home abrir
  // na área operacional real em vez de coordenadas genéricas, mesmo padrão
  // de driver/home/HomeScreen.tsx.
  const [initialCenter, setInitialCenter] = useState<{ latitude: number; longitude: number } | null>(null);
  useEffect(() => {
    if (!franchiseCity) return;
    const address = [franchiseCity, franchiseState, 'Brasil'].filter(Boolean).join(', ');
    passengerService.geocodeAddress(address).then((coords) => {
      if (coords) setInitialCenter({ latitude: coords.lat, longitude: coords.lng });
    }).catch(() => {});
  }, [franchiseCity, franchiseState]);

  // Posição do GPS pra alimentar o polling de motoristas próximos — mesma
  // API do Expo Location já usada dentro de HomeMap.tsx; o SO reaproveita a
  // permissão já concedida, então isto não gera um segundo prompt.
  const [gpsCoords, setGpsCoords] = useState<{ latitude: number; longitude: number } | null>(null);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const current = await Location.getForegroundPermissionsAsync();
        if (current.status !== Location.PermissionStatus.GRANTED || cancelled) return;
        const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        if (!cancelled) setGpsCoords({ latitude: pos.coords.latitude, longitude: pos.coords.longitude });
      } catch {
        // Falha isolada — indicador/estado vazio simplesmente não aparecem
        // até o próximo ciclo; o mapa em si já trata falha de GPS sozinho.
      }
    })();
    return () => { cancelled = true; };
  }, []);

  // Motoristas próximos — buscado aqui (Home) e passado como prop pro mapa,
  // mesmo padrão de driver/home/HomeScreen.tsx (heatmap/geofences): permite
  // o indicador de disponibilidade e a mensagem de estado vazio usarem os
  // MESMOS dados que o mapa desenha, sem duplicar a busca.
  const [nearbyDrivers, setNearbyDrivers] = useState<NearbyDriver[]>([]);
  const [nearbyLoaded, setNearbyLoaded] = useState(false);
  useEffect(() => {
    if (!gpsCoords) return;
    let cancelled = false;
    const fetchNearby = () => {
      passengerService.getNearbyDrivers(gpsCoords.latitude, gpsCoords.longitude)
        .then((drivers) => { if (!cancelled) { setNearbyDrivers(drivers); setNearbyLoaded(true); } })
        .catch(() => { if (!cancelled) setNearbyLoaded(true); });
    };
    fetchNearby();
    const interval = setInterval(fetchNearby, NEARBY_DRIVERS_POLL_MS);
    return () => { cancelled = true; clearInterval(interval); };
  }, [gpsCoords]);

  const cycleMapType = () => {
    setMapType((t) => MAP_TYPE_CYCLE[(MAP_TYPE_CYCLE.indexOf(t) + 1) % MAP_TYPE_CYCLE.length]);
  };

  return (
    <View style={styles.container}>
      <HomeMap ref={mapRef} nearbyDrivers={nearbyDrivers} mapType={mapType} showsTraffic={trafficOn} initialCenter={initialCenter} />

      {/* ── Top bar ── */}
      <SafeAreaView edges={['top']} style={styles.topBarWrap}>
        <View style={styles.topBar}>
          <TouchableOpacity style={styles.iconBtn} onPress={() => setMenuOpen(true)} activeOpacity={0.8}>
            <HamburgerIcon />
          </TouchableOpacity>
        </View>

        {/* Indicador de disponibilidade — automático, sem botão de
            mostrar/ocultar motoristas. Só aparece quando há motorista de
            verdade por perto; sem mensagem de "nenhum encontrado". */}
        {nearbyLoaded && nearbyDrivers.length > 0 && (
          <View style={styles.availabilityPill}>
            <View style={styles.availabilityDot} />
            <Text style={styles.availabilityText} numberOfLines={1}>
              {`${nearbyDrivers.length} motorista${nearbyDrivers.length > 1 ? 's' : ''} próximo${nearbyDrivers.length > 1 ? 's' : ''}`}
            </Text>
          </View>
        )}
      </SafeAreaView>

      {/* ── FAB buttons (right) — mesmo padrão de coluna lateral do app
          motorista (fabRight/fabBtn): Minha Localização, Reorientar Norte,
          Camadas, Trânsito, Notificações, Favoritos e SOS. Sino e Favoritos
          saíram da top bar pra cá — mesma lógica visual dos demais botões
          de atalho, em vez de ficarem soltos ao lado do menu hambúrguer. ── */}
      <View style={styles.fabRight}>
        <TouchableOpacity style={styles.fabBtn} activeOpacity={0.85} onPress={() => mapRef.current?.recenter()}>
          <CrosshairIcon />
        </TouchableOpacity>
        <TouchableOpacity style={[styles.fabBtn, { marginTop: 12 }]} activeOpacity={0.85} onPress={() => mapRef.current?.resetNorth()}>
          <CompassIcon />
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.fabBtn, { marginTop: 12 }, mapType !== 'standard' && styles.fabBtnActive]}
          activeOpacity={0.85}
          onPress={cycleMapType}
        >
          <LayersIcon active={mapType !== 'standard'} />
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.fabBtn, { marginTop: 12 }, trafficOn && styles.fabBtnActive]}
          activeOpacity={0.85}
          onPress={() => setTrafficOn((v) => !v)}
        >
          <TrafficIcon active={trafficOn} />
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.fabBtn, { marginTop: 16 }]}
          activeOpacity={0.85}
          onPress={() => navigation.navigate(Routes.PASSENGER_NOTIFICATIONS)}
        >
          <Bell size={22} color={colors.text} strokeWidth={2} />
          {unreadNotifications > 0 && (
            <View style={styles.notifBadge}>
              <Text style={styles.notifBadgeText}>{unreadNotifications > 9 ? '9+' : unreadNotifications}</Text>
            </View>
          )}
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.fabBtn, { marginTop: 12 }]}
          activeOpacity={0.85}
          onPress={() => navigation.navigate(Routes.PASSENGER_FAVORITES)}
        >
          <HeartIcon />
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.fabBtn, styles.fabBtnSos, { marginTop: 16 }]}
          activeOpacity={0.85}
          onPress={() => navigation.navigate(Routes.PASSENGER_SOS)}
        >
          <Siren size={20} color={colors.error} />
        </TouchableOpacity>
      </View>

      {/* ── Único input: Para onde vamos? ── */}
      <SafeAreaView edges={['bottom']} style={styles.searchWrap}>
        {atalhos.length > 0 && (
          <View style={styles.shortcutRow}>
            {atalhos.map((a) => (
              <TouchableOpacity key={a.id} style={styles.shortcutChip} onPress={() => irParaAtalho(a)} activeOpacity={0.85}>
                <Text style={styles.shortcutText}>{a.rotulo}</Text>
              </TouchableOpacity>
            ))}
          </View>
        )}
        <TouchableOpacity
          style={styles.searchBar}
          onPress={() => navigation.navigate(Routes.PASSENGER_RIDE_REQUEST)}
          activeOpacity={0.85}
        >
          <View style={styles.searchIconBadge}>
            <SearchIcon color={colors.black} />
          </View>
          <View style={styles.searchTextWrap}>
            <Text style={styles.searchLabel}>Destino</Text>
            <Text style={styles.searchPlaceholder}>Para onde vamos?</Text>
          </View>
          <PinIcon color={colors.turquoise} />
        </TouchableOpacity>
      </SafeAreaView>

      <PassengerMenu visible={menuOpen} onClose={closeMenu} onNavigate={handleMenuNavigate} />
      <BiometricActivationModal />
    </View>
  );
}
