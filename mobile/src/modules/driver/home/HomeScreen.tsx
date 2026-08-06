import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, Animated, PanResponder,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useTheme, ThemeColors } from '@shared/theme';
import { Routes } from '@navigation/routes';
import { useAppStore } from '@store/app.store';
import DriverMenu from './DriverMenu';
import HomeMap from './HomeMap';
import HomeBottomSheet, { useDraggableSheet, MAX_TRANSLATE, PEEK_HEIGHT } from './HomeBottomSheet';
import { useDriverStore } from '../store/driver.store';
import { motoristaService } from '../services/motorista.service';
import { useDriverLocationTracking } from '../rides/useDriverLocationTracking';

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

function NavArrowIcon({ size = 18, color }: { size?: number; color?: string }) {
  const { colors } = useTheme();
  const c = color ?? colors.turquoise;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: 0, height: 0, borderLeftWidth: size / 2, borderRightWidth: size / 2 * 0.5, borderBottomWidth: size, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderBottomColor: c, transform: [{ rotate: '40deg' }] }} />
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

    onlinePill: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: c.card + 'D9',
      borderRadius: 22,
      borderWidth: 1.5,
      borderColor: c.turquoise + '88',
      paddingHorizontal: 16,
      paddingVertical: 10,
      gap: 6,
    },
    offlinePill: { borderColor: c.authBorder },
    onlineDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: c.success },
    offlineDot: { backgroundColor: c.authTextSecondary },
    onlineText: { fontSize: 13, fontWeight: '700', color: c.turquoise, letterSpacing: 0.5 },
    offlineText: { color: c.authTextSecondary },
    pillChevron: { fontSize: 11, color: c.authTextSecondary },

    fabRight: {
      position: 'absolute',
      right: 16,
      bottom: 235,
      zIndex: 5,
    },
    fabBtn: {
      width: 48, height: 48, borderRadius: 24,
      backgroundColor: c.card + 'E0',
      borderWidth: 1, borderColor: c.cardBorder,
      alignItems: 'center', justifyContent: 'center',
      shadowColor: '#000', shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.3, shadowRadius: 8, elevation: 6,
    },

    toggleRow: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: PEEK_HEIGHT + 14,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 10,
      zIndex: 6,
    },
    toggleLabel: { fontSize: 12, fontWeight: '700', color: c.authTextSecondary, letterSpacing: 0.5 },
    toggleLabelOff: { color: c.error },
    toggleLabelOn: { color: c.success },

    statsRow: {
      flexDirection: 'row',
      backgroundColor: c.authBg,
      paddingTop: 16,
      paddingBottom: 78,
      paddingHorizontal: 8,
    },
    statItem: { flex: 1, alignItems: 'center', gap: 4 },
    statDivider: { width: 1, backgroundColor: c.authBorder, marginVertical: 4 },
    statLabel: { fontSize: 10, color: c.authTextSecondary, fontWeight: '500' },
    statValue: { fontSize: 13, fontWeight: '700', color: c.turquoise },
    statArrow: { color: c.authTextSecondary, fontSize: 14 },
  });
}

// ─── Main screen ──────────────────────────────────────────────────────────────
export default function HomeScreen() {
  const navigation = useNavigation<any>();
  const isOnline = useAppStore((s) => s.isOnline);
  const setIsOnline = useAppStore((s) => s.setIsOnline);
  const [menuOpen, setMenuOpen] = useState(false);
  const { colors } = useTheme();
  const styles = createStyles(colors);
  const closeMenu = useCallback(() => setMenuOpen(false), []);
  const { translateY, panHandlers } = useDraggableSheet();
  const driverProfile = useDriverStore((s) => s.driverProfile);
  const setDriverProfile = useDriverStore((s) => s.setDriverProfile);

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
  });

  // Split 2 — Card de Oferta de Corrida: a detecção/renderização real vive
  // em DriverRideOfferOverlay (montado uma vez em AppNavigator, fora da
  // pilha) — não aqui. Ver esse arquivo pro motivo (duas instâncias de
  // useAudioPlayer quando HomeScreen e RidesScreen renderizavam cada uma o
  // seu próprio card pra mesma oferta).
  // Segue o topo do sheet: recolhido, fica logo acima do peek; expandido,
  // sobe junto até ficar logo acima do topo do card aberto.
  const toggleTranslateY = useRef(Animated.subtract(translateY, MAX_TRANSLATE)).current;

  return (
    <View style={styles.container}>
      <HomeMap />

      {/* ── Top bar ── */}
      <SafeAreaView edges={['top']} style={styles.topBarWrap}>
        <View style={styles.topBar}>
          <TouchableOpacity style={styles.iconBtn} onPress={() => setMenuOpen(true)} activeOpacity={0.8}>
            <HamburgerIcon />
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.onlinePill, !isOnline && styles.offlinePill]}
            onPress={() => setIsOnline(!isOnline)}
            activeOpacity={0.85}
          >
            <View style={[styles.onlineDot, !isOnline && styles.offlineDot]} />
            <Text style={[styles.onlineText, !isOnline && styles.offlineText]}>
              {isOnline ? 'ONLINE' : 'OFFLINE'}
            </Text>
            <Text style={styles.pillChevron}>  ▾</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.iconBtn} onPress={() => navigation.navigate(Routes.DRIVER_NOTIFICATIONS)} activeOpacity={0.8}>
            <View style={{ width: 24, height: 24, alignItems: 'center', justifyContent: 'center' }}>
              <View style={{ width: 16, height: 12, borderTopLeftRadius: 8, borderTopRightRadius: 8, borderWidth: 2, borderBottomWidth: 0, borderColor: colors.text }} />
              <View style={{ width: 20, height: 2.5, backgroundColor: colors.text, borderRadius: 1 }} />
              <View style={{ width: 6, height: 6, borderRadius: 3, borderWidth: 1.5, borderColor: colors.text, marginTop: 1.5 }} />
            </View>
            <View style={styles.notifBadge}><Text style={styles.notifBadgeText}>3</Text></View>
          </TouchableOpacity>
        </View>
      </SafeAreaView>

      {/* ── FAB buttons (right) ── */}
      <View style={styles.fabRight}>
        <TouchableOpacity style={styles.fabBtn} activeOpacity={0.85}>
          <CrosshairIcon />
        </TouchableOpacity>
        <TouchableOpacity style={[styles.fabBtn, { marginTop: 12 }]} activeOpacity={0.85}>
          <NavArrowIcon size={20} color={colors.white} />
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.fabBtn, { marginTop: 12 }]}
          onPress={() => navigation.navigate(Routes.DRIVER_SOS)}
          activeOpacity={0.85}
        >
          <ShieldIcon />
        </TouchableOpacity>
      </View>

      {/* ── Toggle Online/Offline — flutua fora do card, segue o topo dele ── */}
      <Animated.View style={[styles.toggleRow, { transform: [{ translateY: toggleTranslateY }] }]}>
        <Text style={[styles.toggleLabel, !isOnline && styles.toggleLabelOff]}>Offline</Text>
        <OnlineToggle value={isOnline} onChange={setIsOnline} />
        <Text style={[styles.toggleLabel, isOnline && styles.toggleLabelOn]}>Online</Text>
      </Animated.View>

      {/* ── Bottom section (card suspenso, arrasta pra cima e abre) ── */}
      <HomeBottomSheet translateY={translateY} panHandlers={panHandlers}>
        {/* Stats row */}
        <View style={styles.statsRow}>
          <TouchableOpacity style={styles.statItem} onPress={() => navigation.navigate(Routes.DRIVER_EARNINGS)} activeOpacity={0.7}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <View style={{ width: 14, height: 14, flexDirection: 'row', alignItems: 'flex-end', gap: 2 }}>
                <View style={{ width: 3, height: 6, backgroundColor: colors.turquoise }} />
                <View style={{ width: 3, height: 9, backgroundColor: colors.turquoise }} />
                <View style={{ width: 3, height: 14, backgroundColor: colors.turquoise }} />
              </View>
              <Text style={styles.statLabel}>Ganhos hoje</Text>
            </View>
            <Text style={styles.statValue}>R$ 245,60 <Text style={styles.statArrow}>›</Text></Text>
          </TouchableOpacity>

          <View style={styles.statDivider} />

          <TouchableOpacity style={styles.statItem} onPress={() => navigation.navigate(Routes.DRIVER_HISTORY)} activeOpacity={0.7}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <View style={{ width: 14, height: 10, borderRadius: 2, borderWidth: 1.5, borderColor: colors.text }} />
              <Text style={styles.statLabel}>Corridas hoje</Text>
            </View>
            <Text style={styles.statValue}>4 <Text style={styles.statArrow}>›</Text></Text>
          </TouchableOpacity>

          <View style={styles.statDivider} />

          <TouchableOpacity style={styles.statItem} onPress={() => navigation.navigate(Routes.DRIVER_PROFILE)} activeOpacity={0.7}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Text style={{ fontSize: 12, color: colors.text }}>☆</Text>
              <Text style={styles.statLabel}>Avaliação</Text>
            </View>
            <Text style={styles.statValue}>4,98 <Text style={styles.statArrow}>›</Text></Text>
          </TouchableOpacity>
        </View>
      </HomeBottomSheet>

      <DriverMenu visible={menuOpen} onClose={closeMenu} />
    </View>
  );
}
