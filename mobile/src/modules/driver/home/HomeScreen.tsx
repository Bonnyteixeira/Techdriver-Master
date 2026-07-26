import React, { useCallback, useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useTheme, useThemedStyles, ThemeColors } from '@shared/theme';
import { Routes } from '@navigation/routes';
import { useAppStore } from '@store/app.store';
import DevNavBar from '@shared/components/DevNavBar/DevNavBar';
import MapRoadGrid from '@shared/components/MapRoadGrid';
import DriverMenu from './DriverMenu';

// ─── Simulated map ────────────────────────────────────────────────────────────
function MapBackground() {
  const map = useThemedStyles(createMapDotStyles);
  return (
    <MapRoadGrid labelPosition="bottom" twoLineLabel>
      <View style={map.dotOuter}>
        <View style={map.dotMid}>
          <View style={map.dotInner} />
        </View>
      </View>
      <View style={[map.carDot, { top: '30%', left: '20%' }]} />
      <View style={[map.carDot, { top: '55%', left: '70%' }]} />
      <View style={[map.carDot, { top: '42%', left: '80%' }]} />
    </MapRoadGrid>
  );
}

function createMapDotStyles(colors: ThemeColors) {
  return StyleSheet.create({
    dotOuter: { position: 'absolute', top: '43%', left: '47%', width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(0,130,255,0.18)', alignItems: 'center', justifyContent: 'center' },
    dotMid: { width: 26, height: 26, borderRadius: 13, backgroundColor: 'rgba(0,130,255,0.35)', alignItems: 'center', justifyContent: 'center' },
    dotInner: { width: 12, height: 12, borderRadius: 6, backgroundColor: colors.text },
    carDot: { position: 'absolute', width: 8, height: 8, borderRadius: 4, backgroundColor: 'rgba(0,212,232,0.5)' },
  });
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
      backgroundColor: 'rgba(8,14,26,0.75)',
      borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)',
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
      backgroundColor: 'rgba(8,14,26,0.85)',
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

    statusCard: {
      position: 'absolute',
      top: 110,
      left: 20,
      right: 20,
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: 'rgba(8,14,26,0.9)',
      borderRadius: 14,
      borderWidth: 1,
      borderColor: c.authBorder,
      paddingHorizontal: 16,
      paddingVertical: 14,
      gap: 14,
      zIndex: 5,
    },
    statusIcon: {
      width: 40, height: 40, borderRadius: 20,
      backgroundColor: c.turquoise + '22',
      alignItems: 'center', justifyContent: 'center',
    },
    statusTitle: { fontSize: 14, fontWeight: '700', color: c.turquoise },
    statusSub: { fontSize: 12, color: c.authTextSecondary, marginTop: 2 },
    statusMetrics: { flexDirection: 'row', gap: 8, marginTop: 10, flexWrap: 'wrap' },
    statusMetricPill: {
      borderRadius: 999,
      borderWidth: 1,
      borderColor: c.turquoise + '35',
      backgroundColor: c.turquoise + '12',
      paddingHorizontal: 9,
      paddingVertical: 5,
    },
    statusMetricText: { fontSize: 10, color: c.turquoise, fontWeight: '800' },

    fabRight: {
      position: 'absolute',
      right: 16,
      bottom: 235,
      zIndex: 5,
    },
    fabBtn: {
      width: 48, height: 48, borderRadius: 24,
      backgroundColor: 'rgba(8,14,26,0.88)',
      borderWidth: 1, borderColor: 'rgba(255,255,255,0.15)',
      alignItems: 'center', justifyContent: 'center',
      shadowColor: '#000', shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.3, shadowRadius: 8, elevation: 6,
    },

    shieldBtn: {
      position: 'absolute',
      left: 16,
      bottom: 185,
      width: 48, height: 48, borderRadius: 24,
      backgroundColor: 'rgba(8,14,26,0.88)',
      borderWidth: 1, borderColor: 'rgba(255,255,255,0.15)',
      alignItems: 'center', justifyContent: 'center',
      zIndex: 5,
    },

    bottomSection: {
      position: 'absolute',
      bottom: 0,
      left: 0,
      right: 0,
      zIndex: 5,
    },
    sliderCard: {
      marginHorizontal: 12,
      marginBottom: 4,
      height: 68,
      backgroundColor: 'rgba(10,22,40,0.95)',
      borderRadius: 18,
      borderWidth: 1,
      borderColor: c.authBorder,
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 8,
      gap: 12,
    },
    sliderPill: {
      width: 52, height: 52, borderRadius: 26,
      backgroundColor: c.turquoise,
      alignItems: 'center', justifyContent: 'center',
      shadowColor: c.turquoise,
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.45, shadowRadius: 10, elevation: 6,
    },
    sliderArrows: { fontSize: 18, fontWeight: '800', color: c.black },
    sliderText: { fontSize: 14, fontWeight: '700', color: c.text, letterSpacing: 0.5 },

    statsRow: {
      flexDirection: 'row',
      backgroundColor: c.authBg,
      paddingTop: 12,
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
  const setDevHomeRole = useAppStore((s) => s.setDevHomeRole);
  const [menuOpen, setMenuOpen] = useState(false);
  const { colors } = useTheme();
  const styles = createStyles(colors);
  const closeMenu = useCallback(() => setMenuOpen(false), []);

  return (
    <View style={styles.container}>
      <MapBackground />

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

      {/* ── Status card ── */}
      {isOnline && (
        <View style={styles.statusCard}>
          <View style={styles.statusIcon}>
            <NavArrowIcon size={20} color={colors.turquoise} />
          </View>
          <View>
            <Text style={styles.statusTitle}>Você está online</Text>
            <Text style={styles.statusSub}>Aguarde novas solicitações</Text>
            <View style={styles.statusMetrics}>
              <View style={styles.statusMetricPill}>
                <Text style={styles.statusMetricText}>Aceitacao 92%</Text>
              </View>
              <View style={styles.statusMetricPill}>
                <Text style={styles.statusMetricText}>Avaliacao 4,98</Text>
              </View>
              <View style={styles.statusMetricPill}>
                <Text style={styles.statusMetricText}>Meta 83%</Text>
              </View>
            </View>
          </View>
        </View>
      )}

      {/* ── FAB buttons (right) ── */}
      <View style={styles.fabRight}>
        <TouchableOpacity style={styles.fabBtn} activeOpacity={0.85}>
          <CrosshairIcon />
        </TouchableOpacity>
        <TouchableOpacity style={[styles.fabBtn, { marginTop: 12 }]} activeOpacity={0.85}>
          <NavArrowIcon size={20} color={colors.white} />
        </TouchableOpacity>
      </View>

      {/* ── Shield button (left) ── */}
      <TouchableOpacity
        style={styles.shieldBtn}
        onPress={() => navigation.navigate(Routes.DRIVER_SOS)}
        activeOpacity={0.85}
      >
        <ShieldIcon />
      </TouchableOpacity>

      {/* ── Bottom section ── */}
      <View style={styles.bottomSection}>
        {/* Slider card */}
        <TouchableOpacity
          style={styles.sliderCard}
          onPress={() => setIsOnline(!isOnline)}
          activeOpacity={0.85}
        >
          <View style={styles.sliderPill}>
            <Text style={styles.sliderArrows}>{'>>'}</Text>
          </View>
          <Text style={styles.sliderText}>
            DESLIZE PARA FICAR{' '}
            <Text style={{ color: colors.turquoise }}>{isOnline ? 'OFFLINE' : 'ONLINE'}</Text>
          </Text>
        </TouchableOpacity>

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
      </View>

      <DriverMenu visible={menuOpen} onClose={closeMenu} />

      <DevNavBar
        label="Home Motorista"
        onPrev={() => setDevHomeRole(null)}
        onNext={() => navigation.navigate(Routes.DRIVER_RIDES)}
      />
    </View>
  );
}
