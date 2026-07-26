import React, { useCallback, useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useTheme, ThemeColors } from '@shared/theme';
import { Routes } from '@navigation/routes';
import { useAppStore } from '@store/app.store';
import DevNavBar from '@shared/components/DevNavBar/DevNavBar';
import PassengerMenu from './PassengerMenu';

// ─── Simulated map ────────────────────────────────────────────────────────────
function MapBackground() {
  const { colors } = useTheme();
  const map = StyleSheet.create({
    base: { flex: 1, backgroundColor: colors.mapBg },
    road: { position: 'absolute', height: 1.5, backgroundColor: 'rgba(255,255,255,0.12)' },
    roadWide: { position: 'absolute', height: 3, backgroundColor: 'rgba(255,255,255,0.18)' },
    carDot: { position: 'absolute', width: 7, height: 7, borderRadius: 3.5, backgroundColor: 'rgba(0,212,232,0.55)' },
    dotOuter: { position: 'absolute', top: '40%', left: '50%', marginLeft: -22, marginTop: -22, width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(0,130,255,0.18)', alignItems: 'center', justifyContent: 'center' },
    dotMid: { width: 26, height: 26, borderRadius: 13, backgroundColor: 'rgba(0,130,255,0.35)', alignItems: 'center', justifyContent: 'center' },
    dotInner: { width: 12, height: 12, borderRadius: 6, backgroundColor: '#ffffff' },
  });
  return (
    <View style={StyleSheet.absoluteFill}>
      <View style={map.base}>
        <View style={[map.road, { top: '22%', width: '180%', left: '-40%', transform: [{ rotate: '-10deg' }] }]} />
        <View style={[map.roadWide, { top: '40%', width: '180%', left: '-40%', transform: [{ rotate: '6deg' }] }]} />
        <View style={[map.road, { top: '58%', width: '100%' }]} />
        <View style={[map.road, { top: 0, bottom: 0, left: '32%', width: 1.5, height: '100%', transform: [{ rotate: '8deg' }] }]} />
        <View style={[map.roadWide, { top: 0, bottom: 0, left: '62%', width: 2.5, height: '100%', transform: [{ rotate: '-4deg' }] }]} />
        <View style={[map.road, { top: 0, bottom: 0, left: '82%', width: 1, height: '100%', transform: [{ rotate: '3deg' }] }]} />
        <View style={[map.carDot, { top: '36%', left: '45%' }]} />
        <View style={[map.carDot, { top: '50%', left: '25%' }]} />
        <View style={[map.carDot, { top: '42%', left: '68%' }]} />
        <View style={map.dotOuter}>
          <View style={map.dotMid}>
            <View style={map.dotInner} />
          </View>
        </View>
      </View>
    </View>
  );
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

function HeartIcon() {
  const { colors } = useTheme();
  return (
    <View style={{ width: 22, height: 22, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ flexDirection: 'row', marginTop: 2 }}>
        <View style={{ width: 9, height: 9, borderRadius: 4.5, borderWidth: 2, borderColor: colors.text, marginRight: -2.5 }} />
        <View style={{ width: 9, height: 9, borderRadius: 4.5, borderWidth: 2, borderColor: colors.text, marginLeft: -2.5 }} />
      </View>
      <View style={{ width: 0, height: 0, borderLeftWidth: 9, borderRightWidth: 9, borderTopWidth: 9, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderTopColor: colors.text, marginTop: -3 }} />
    </View>
  );
}

function SearchIcon() {
  const { colors } = useTheme();
  return (
    <View style={{ width: 18, height: 18, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: 12, height: 12, borderRadius: 6, borderWidth: 2, borderColor: colors.authTextSecondary }} />
      <View style={{ position: 'absolute', bottom: 0, right: 0, width: 6, height: 2, backgroundColor: colors.authTextSecondary, borderRadius: 1, transform: [{ rotate: '45deg' }] }} />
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

function CrosshairIcon() {
  const { colors } = useTheme();
  return (
    <View style={{ width: 20, height: 20, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: 13, height: 13, borderRadius: 6.5, borderWidth: 1.5, borderColor: colors.text, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: colors.text }} />
      </View>
      <View style={{ position: 'absolute', width: 20, height: 1.5, backgroundColor: colors.text }} />
      <View style={{ position: 'absolute', width: 1.5, height: 20, backgroundColor: colors.text }} />
    </View>
  );
}

// ─── Quick destination chip ───────────────────────────────────────────────────
function QuickDest({ icon, label, onPress }: { icon: string; label: string; onPress: () => void }) {
  const { colors } = useTheme();
  const qd = StyleSheet.create({
    chip: { alignItems: 'center', gap: 6 },
    iconWrap: { width: 48, height: 48, borderRadius: 14, backgroundColor: colors.authSurface, borderWidth: 1, borderColor: colors.authBorder, alignItems: 'center', justifyContent: 'center' },
    iconText: { fontSize: 20 },
    label: { fontSize: 11, color: colors.authTextSecondary, fontWeight: '500' },
  });
  return (
    <TouchableOpacity style={qd.chip} onPress={onPress} activeOpacity={0.75}>
      <View style={qd.iconWrap}>
        <Text style={qd.iconText}>{icon}</Text>
      </View>
      <Text style={qd.label}>{label}</Text>
    </TouchableOpacity>
  );
}

// ─── Tab bar button ───────────────────────────────────────────────────────────
const RECENT_RIDES = [
  { place: 'Shopping Vale Sul', meta: 'Hoje, 08:40', price: 'R$ 22,50' },
  { place: 'Hospital Regional', meta: 'Ontem, 17:20', price: 'R$ 18,90' },
];

function DashboardTile({ label, value, accent }: { label: string; value: string; accent: string }) {
  const { colors } = useTheme();
  const tile = StyleSheet.create({
    wrap: {
      flex: 1,
      minHeight: 74,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.authBorder,
      backgroundColor: colors.authSurface,
      padding: 12,
      justifyContent: 'space-between',
    },
    dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: accent },
    label: { fontSize: 11, color: colors.authTextSecondary, fontWeight: '600' },
    value: { fontSize: 15, color: colors.text, fontWeight: '800' },
  });
  return (
    <View style={tile.wrap} accessibilityRole="summary">
      <View style={tile.dot} />
      <Text style={tile.label}>{label}</Text>
      <Text style={tile.value} numberOfLines={1}>{value}</Text>
    </View>
  );
}

function RidePreview({ place, meta, price }: { place: string; meta: string; price: string }) {
  const { colors } = useTheme();
  const row = StyleSheet.create({
    wrap: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10 },
    pin: {
      width: 30, height: 30, borderRadius: 10,
      backgroundColor: colors.turquoise + '18',
      borderWidth: 1, borderColor: colors.turquoise + '35',
      alignItems: 'center', justifyContent: 'center', marginRight: 10,
    },
    pinDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.turquoise },
    body: { flex: 1, minWidth: 0 },
    place: { fontSize: 13, fontWeight: '700', color: colors.text },
    meta: { fontSize: 11, color: colors.authTextSecondary, marginTop: 2 },
    price: { fontSize: 13, fontWeight: '800', color: colors.text, marginLeft: 8 },
  });
  return (
    <View style={row.wrap}>
      <View style={row.pin}><View style={row.pinDot} /></View>
      <View style={row.body}>
        <Text style={row.place} numberOfLines={1}>{place}</Text>
        <Text style={row.meta}>{meta}</Text>
      </View>
      <Text style={row.price}>{price}</Text>
    </View>
  );
}

function TabBtn({ label, active, icon, onPress }: { label: string; active: boolean; icon: React.ReactNode; onPress: () => void }) {
  const { colors } = useTheme();
  const tab = StyleSheet.create({
    btn: { flex: 1, alignItems: 'center', gap: 4 },
    label: { fontSize: 11, color: colors.authTextSecondary, fontWeight: '500' },
    labelActive: { color: colors.turquoise, fontWeight: '700' },
  });
  return (
    <TouchableOpacity style={tab.btn} onPress={onPress} activeOpacity={0.75}>
      {icon}
      <Text style={[tab.label, active && tab.labelActive]}>{label}</Text>
    </TouchableOpacity>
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

    fabCrosshair: {
      position: 'absolute',
      right: 16,
      bottom: 340,
      width: 48, height: 48, borderRadius: 24,
      backgroundColor: 'rgba(8,14,26,0.88)',
      borderWidth: 1, borderColor: 'rgba(255,255,255,0.15)',
      alignItems: 'center', justifyContent: 'center',
      zIndex: 5,
      shadowColor: '#000', shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.3, shadowRadius: 8, elevation: 6,
    },

    bottomSheet: {
      position: 'absolute',
      bottom: 0, left: 0, right: 0,
      backgroundColor: c.authBg,
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      borderTopWidth: 1,
      borderLeftWidth: 1,
      borderRightWidth: 1,
      borderColor: c.authBorder,
      paddingTop: 20,
      paddingHorizontal: 20,
      paddingBottom: 0,
      maxHeight: '72%',
      shadowColor: '#000',
      shadowOffset: { width: 0, height: -6 },
      shadowOpacity: 0.35,
      shadowRadius: 16,
      elevation: 12,
    },
    sheetScroll: { maxHeight: 220 },
    sheetScrollContent: { paddingBottom: 16 },

    sheetTitle: {
      fontSize: 20,
      fontWeight: '700',
      color: c.text,
      marginBottom: 14,
    },
    greetingRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 14,
      gap: 12,
    },
    greetingText: { flex: 1, fontSize: 13, color: c.authTextSecondary, fontWeight: '600' },
    cityPill: {
      borderRadius: 999,
      borderWidth: 1,
      borderColor: c.turquoise + '45',
      backgroundColor: c.turquoise + '12',
      paddingHorizontal: 10,
      paddingVertical: 6,
    },
    cityText: { fontSize: 11, color: c.turquoise, fontWeight: '800' },

    searchBar: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: c.authSurface,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: c.authBorder,
      paddingHorizontal: 14,
      paddingVertical: 14,
      marginBottom: 20,
      gap: 10,
    },
    searchPlaceholder: { flex: 1, fontSize: 15, color: c.authPlaceholder },
    searchPinRight: { marginLeft: 4 },

    quickRow: {
      flexDirection: 'row',
      justifyContent: 'space-around',
      marginBottom: 16,
    },
    dashboardGrid: { flexDirection: 'row', gap: 10, marginBottom: 14 },
    dashboardCard: {
      backgroundColor: c.authSurface,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: c.authBorder,
      paddingHorizontal: 14,
      marginBottom: 14,
    },
    dashboardHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingTop: 14,
      paddingBottom: 4,
    },
    dashboardTitle: { fontSize: 12, fontWeight: '800', color: c.text },
    dashboardLink: { fontSize: 11, fontWeight: '800', color: c.turquoise },
    rideDivider: { height: 1, backgroundColor: c.authBorder },

    promoCard: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: c.authSurface,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: c.turquoise + '44',
      paddingHorizontal: 16,
      paddingVertical: 12,
      marginBottom: 16,
    },
    promoTitle: { fontSize: 14, fontWeight: '600', color: c.text, marginBottom: 2 },
    promoCta: { fontSize: 12, color: c.turquoise },
    promoBadge: {
      width: 44, height: 44, borderRadius: 22,
      backgroundColor: c.turquoise + '22',
      alignItems: 'center', justifyContent: 'center',
    },

    tabBar: {
      flexDirection: 'row',
      borderTopWidth: 1,
      borderTopColor: c.authBorder,
      paddingTop: 10,
      paddingBottom: 28,
    },
    tabDivider: { width: 1, backgroundColor: c.authBorder, marginVertical: 4 },
  });
}

// ─── Main screen ──────────────────────────────────────────────────────────────
export default function HomeScreen() {
  const navigation = useNavigation<any>();
  const setDevHomeRole = useAppStore((s) => s.setDevHomeRole);
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'home' | 'rides'>('home');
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

          <View style={{ flex: 1 }} />

          <TouchableOpacity
            style={styles.iconBtn}
            onPress={() => navigation.navigate(Routes.PASSENGER_NOTIFICATIONS)}
            activeOpacity={0.8}
          >
            <View style={{ width: 24, height: 24, alignItems: 'center', justifyContent: 'center' }}>
              <View style={{ width: 16, height: 12, borderTopLeftRadius: 8, borderTopRightRadius: 8, borderWidth: 2, borderBottomWidth: 0, borderColor: colors.text }} />
              <View style={{ width: 20, height: 2.5, backgroundColor: colors.text, borderRadius: 1 }} />
              <View style={{ width: 6, height: 6, borderRadius: 3, borderWidth: 1.5, borderColor: colors.text, marginTop: 1.5 }} />
            </View>
            <View style={styles.notifBadge}><Text style={styles.notifBadgeText}>3</Text></View>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.iconBtn, { marginLeft: 8 }]}
            onPress={() => navigation.navigate(Routes.PASSENGER_FAVORITES)}
            activeOpacity={0.8}
          >
            <HeartIcon />
          </TouchableOpacity>
        </View>
      </SafeAreaView>

      {/* ── FAB crosshair ── */}
      <TouchableOpacity style={styles.fabCrosshair} activeOpacity={0.85}>
        <CrosshairIcon />
      </TouchableOpacity>

      {/* ── Bottom sheet ── */}
      <View style={styles.bottomSheet}>
        <ScrollView
          style={styles.sheetScroll}
          contentContainerStyle={styles.sheetScrollContent}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.greetingRow}>
            <Text style={styles.greetingText}>Ola, Ana. Sua cidade selecionada esta pronta.</Text>
            <View style={styles.cityPill}>
              <Text style={styles.cityText}>Sao Jose dos Campos</Text>
            </View>
          </View>

          <View style={styles.dashboardGrid}>
            <DashboardTile label="Gastos do mes" value="R$ 184,30" accent={colors.turquoise} />
            <DashboardTile label="Enderecos salvos" value="6 locais" accent={colors.avatarPurple} />
          </View>

          <View style={styles.dashboardCard}>
            <View style={styles.dashboardHeader}>
              <Text style={styles.dashboardTitle}>Corridas recentes</Text>
              <TouchableOpacity onPress={() => navigation.navigate(Routes.PASSENGER_HISTORY)} accessibilityRole="button">
                <Text style={styles.dashboardLink}>Ver historico</Text>
              </TouchableOpacity>
            </View>
            {RECENT_RIDES.map((ride, index) => (
              <React.Fragment key={ride.place}>
                <RidePreview {...ride} />
                {index < RECENT_RIDES.length - 1 && <View style={styles.rideDivider} />}
              </React.Fragment>
            ))}
          </View>
        </ScrollView>
        <Text style={styles.sheetTitle}>Para onde vamos?</Text>

        <TouchableOpacity
          style={styles.searchBar}
          onPress={() => navigation.navigate(Routes.PASSENGER_RIDE_REQUEST)}
          activeOpacity={0.85}
        >
          <SearchIcon />
          <Text style={styles.searchPlaceholder}>Buscar destino...</Text>
          <View style={styles.searchPinRight}>
            <PinIcon color={colors.turquoise} />
          </View>
        </TouchableOpacity>

        {/* Quick destinations */}
        <View style={styles.quickRow}>
          <QuickDest icon="🏠" label="Casa" onPress={() => navigation.navigate(Routes.PASSENGER_RIDE_REQUEST)} />
          <QuickDest icon="💼" label="Trabalho" onPress={() => navigation.navigate(Routes.PASSENGER_RIDE_REQUEST)} />
          <QuickDest icon="⭐" label="Favoritos" onPress={() => navigation.navigate(Routes.PASSENGER_FAVORITES)} />
          <QuickDest icon="🔍" label="Ver mais" onPress={() => navigation.navigate(Routes.PASSENGER_RIDE_REQUEST)} />
        </View>

        {/* Promo card */}
        <TouchableOpacity style={styles.promoCard} activeOpacity={0.85}>
          <View>
            <Text style={styles.promoTitle}>Promoções disponíveis!</Text>
            <Text style={styles.promoCta}>Ver cupons  ›</Text>
          </View>
          <View style={styles.promoBadge}>
            <Text style={{ fontSize: 20 }}>🏷</Text>
          </View>
        </TouchableOpacity>

        {/* Tab bar */}
        <View style={styles.tabBar}>
          <TabBtn
            label="Início"
            active={activeTab === 'home'}
            onPress={() => setActiveTab('home')}
            icon={
              <View style={{ width: 22, height: 20, alignItems: 'center', justifyContent: 'flex-end' }}>
                <View style={{ width: 18, height: 14, borderRadius: 3, borderTopLeftRadius: 0, borderWidth: 2, borderColor: activeTab === 'home' ? colors.turquoise : colors.authTextSecondary, borderBottomWidth: 0 }} />
                <View style={{ width: 22, height: 3, borderTopLeftRadius: 2, borderTopRightRadius: 2, backgroundColor: activeTab === 'home' ? colors.turquoise : colors.authTextSecondary, marginTop: -1 }} />
                <View style={{ position: 'absolute', top: 0, left: '50%', marginLeft: -8, width: 0, height: 0, borderLeftWidth: 11, borderRightWidth: 11, borderBottomWidth: 10, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderBottomColor: activeTab === 'home' ? colors.turquoise : colors.authTextSecondary }} />
              </View>
            }
          />
          <View style={styles.tabDivider} />
          <TabBtn
            label="Corridas"
            active={activeTab === 'rides'}
            onPress={() => {
              setActiveTab('rides');
              navigation.navigate(Routes.PASSENGER_HISTORY);
            }}
            icon={
              <View style={{ width: 22, height: 20, alignItems: 'center', justifyContent: 'center' }}>
                <View style={{ width: 18, height: 13, borderRadius: 3, borderWidth: 2, borderColor: activeTab === 'rides' ? colors.turquoise : colors.authTextSecondary }} />
                <View style={{ flexDirection: 'row', justifyContent: 'space-around', width: 14, marginTop: 2 }}>
                  <View style={{ width: 5, height: 5, borderRadius: 2.5, borderWidth: 2, borderColor: activeTab === 'rides' ? colors.turquoise : colors.authTextSecondary }} />
                  <View style={{ width: 5, height: 5, borderRadius: 2.5, borderWidth: 2, borderColor: activeTab === 'rides' ? colors.turquoise : colors.authTextSecondary }} />
                </View>
              </View>
            }
          />
        </View>
      </View>

      <PassengerMenu visible={menuOpen} onClose={closeMenu} />

      <DevNavBar
        label="Home Passageiro"
        onPrev={() => setDevHomeRole(null)}
        onNext={() => navigation.navigate(Routes.PASSENGER_RIDE_REQUEST)}
      />
    </View>
  );
}
