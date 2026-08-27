import React, { useMemo } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useTheme, ThemeColors, ThemeMode } from '@shared/theme';
import { Routes } from '@navigation/routes';

type RecentStatus = 'completed' | 'cancelled';

const MOCK_ACTIVE = {
  driverName: 'Carlos Mendes',
  driverInitial: 'C',
  driverRating: 4.8,
  car: 'Honda Civic • ABC-1234',
  category: 'TechConfort',
  eta: '8 min',
  origin: 'Shopping Vale Sul',
  destination: 'Aeroporto SJC',
};

const MOCK_RECENTS: {
  id: string; status: RecentStatus;
  origin: string; destination: string; date: string; fare: string;
}[] = [
  { id: '1', status: 'completed', origin: 'Univap',              destination: 'Shopping Vale Sul',   date: '28/06', fare: 'R$ 22,50' },
  { id: '2', status: 'completed', origin: 'INPE',                destination: 'Hospital Regional',   date: '27/06', fare: 'R$ 18,90' },
  { id: '3', status: 'cancelled', origin: 'CTA',                 destination: 'Parque Vicentina',    date: '26/06', fare: '—'        },
];

function getStatusColor(colors: ThemeColors): Record<RecentStatus, string> {
  return {
    completed: colors.success,
    cancelled: colors.error,
  };
}
const STATUS_LABEL: Record<RecentStatus, string> = {
  completed: 'Concluída',
  cancelled: 'Cancelada',
};

export default function RidesScreen() {
  const navigation = useNavigation<any>();
  const { colors, theme } = useTheme();
  // Gold: container é authBg (claro/creme), sem ScreenBackground — texto
  // dourado fica ilegível ali.
  const s = useMemo(() => createStyles(colors, theme), [colors, theme]);
  const accentText = theme === 'gold' ? colors.authText : colors.turquoiseText;
  const accentStar = theme === 'gold' ? colors.authText : colors.starGoldText;
  const STATUS_COLOR = getStatusColor(colors);

  return (
    <SafeAreaView style={s.container}>
      {/* Header */}
      <View style={s.header}>
        <TouchableOpacity style={s.backBtn} onPress={() => navigation.goBack()} activeOpacity={0.7}>
          <Text style={s.backArrow}>‹</Text>
        </TouchableOpacity>
        <Text style={s.title}>Minhas corridas</Text>
        <View style={s.backBtn} />
      </View>

      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>

        {/* Active ride card */}
        <View style={s.activeCard}>
          <View style={s.activeHeader}>
            <View style={s.activeDot} />
            <Text style={s.activeLabel}>Corrida em andamento</Text>
            <Text style={s.activeEta}>{MOCK_ACTIVE.eta}</Text>
          </View>

          <View style={s.driverRow}>
            <View style={s.driverAvatar}>
              <Text style={s.driverAvatarText}>{MOCK_ACTIVE.driverInitial}</Text>
            </View>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={s.driverName}>{MOCK_ACTIVE.driverName}</Text>
              <View style={s.driverMeta}>
                <Text style={s.driverStar}>★</Text>
                <Text style={s.driverRating}>{MOCK_ACTIVE.driverRating}</Text>
                <Text style={s.driverCar}> · {MOCK_ACTIVE.car}</Text>
              </View>
            </View>
            <View style={s.categoryBadge}>
              <Text style={s.categoryText}>{MOCK_ACTIVE.category}</Text>
            </View>
          </View>

          <View style={s.routeCard}>
            <View style={s.routeRow}>
              <View style={s.dotBlue} />
              <Text style={s.routeText} numberOfLines={1}>{MOCK_ACTIVE.origin}</Text>
            </View>
            <View style={s.routeConnector} />
            <View style={s.routeRow}>
              <View style={s.dotTurq} />
              <Text style={s.routeText} numberOfLines={1}>{MOCK_ACTIVE.destination}</Text>
            </View>
          </View>

          <TouchableOpacity
            style={s.trackBtn}
            onPress={() => navigation.navigate(Routes.PASSENGER_RIDE_TRACKING)}
            activeOpacity={0.85}
          >
            <Text style={s.trackBtnText}>Acompanhar corrida  →</Text>
          </TouchableOpacity>
        </View>

        {/* Stats */}
        <View style={s.statsRow}>
          <View style={s.statItem}>
            <Text style={s.statValue}>12</Text>
            <Text style={s.statLabel}>Corridas</Text>
          </View>
          <View style={s.statSep} />
          <View style={s.statItem}>
            <Text style={[s.statValue, { color: accentText }]}>R$ 287,60</Text>
            <Text style={s.statLabel}>Total gasto</Text>
          </View>
          <View style={s.statSep} />
          <View style={s.statItem}>
            <Text style={[s.statValue, { color: accentStar }]}>4,8 ★</Text>
            <Text style={s.statLabel}>Avaliação</Text>
          </View>
        </View>

        {/* New ride CTA */}
        <TouchableOpacity
          style={s.newRideBtn}
          onPress={() => navigation.navigate(Routes.PASSENGER_RIDE_REQUEST)}
          activeOpacity={0.85}
        >
          <Text style={s.newRideBtnText}>+ Solicitar nova corrida</Text>
        </TouchableOpacity>

        {/* Recent rides */}
        <View style={s.section}>
          <Text style={s.sectionTitle}>Corridas recentes</Text>
          <View style={s.recentsCard}>
            {MOCK_RECENTS.map((ride, i) => {
              const sc = STATUS_COLOR[ride.status];
              return (
                <View key={ride.id} style={[s.recentRow, i < MOCK_RECENTS.length - 1 && s.recentBorder]}>
                  <View style={[s.recentStatusBar, { backgroundColor: sc }]} />
                  <View style={s.recentContent}>
                    <View style={s.recentTopRow}>
                      <Text style={s.recentDate}>{ride.date}</Text>
                      <View style={[s.statusBadge, { backgroundColor: sc + '18', borderColor: sc + '40' }]}>
                        <Text style={[s.statusBadgeText, { color: sc }]}>{STATUS_LABEL[ride.status]}</Text>
                      </View>
                    </View>
                    <Text style={s.recentRoute} numberOfLines={1}>
                      {ride.origin} → {ride.destination}
                    </Text>
                    <Text style={s.recentFare}>{ride.fare}</Text>
                  </View>
                </View>
              );
            })}
          </View>

          <TouchableOpacity
            style={s.historyBtn}
            onPress={() => navigation.navigate(Routes.PASSENGER_HISTORY)}
            activeOpacity={0.75}
          >
            <Text style={s.historyBtnText}>Ver histórico completo  ›</Text>
          </TouchableOpacity>
        </View>

      </ScrollView>


    </SafeAreaView>
  );
}

function createStyles(colors: ThemeColors, theme: ThemeMode) {
  const accentText = theme === 'gold' ? colors.authText : colors.turquoiseText;
  const accentStar = theme === 'gold' ? colors.authText : colors.starGoldText;
  const textColor = theme === 'gold' ? colors.authText : colors.text;
  return StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.authBg },
  header: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 16, paddingVertical: 14,
    borderBottomWidth: 1, borderBottomColor: colors.authBorder,
  },
  backBtn: { width: 40, alignItems: 'center' },
  backArrow: { fontSize: 28, color: accentText, lineHeight: 32, fontWeight: '300' },
  title: { flex: 1, textAlign: 'center', fontSize: 17, fontWeight: '700', color: textColor },

  scroll: { padding: 20, paddingBottom: 40 },

  // Active card
  activeCard: {
    backgroundColor: colors.authSurface,
    borderRadius: 16, borderWidth: 1, borderColor: colors.turquoise + '40',
    padding: 16, marginBottom: 16,
    shadowColor: colors.turquoise, shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12, shadowRadius: 12, elevation: 6,
  },
  activeHeader: {
    flexDirection: 'row', alignItems: 'center', marginBottom: 14,
  },
  activeDot: {
    width: 8, height: 8, borderRadius: 4,
    backgroundColor: colors.turquoise, marginRight: 8,
  },
  activeLabel: { flex: 1, fontSize: 12, fontWeight: '700', color: accentText, textTransform: 'uppercase', letterSpacing: 0.5 },
  activeEta: { fontSize: 12, color: colors.authTextSecondary, fontWeight: '600' },

  driverRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 14 },
  driverAvatar: {
    width: 44, height: 44, borderRadius: 22,
    backgroundColor: colors.avatarPurple,
    alignItems: 'center', justifyContent: 'center', flexShrink: 0,
  },
  driverAvatarText: { fontSize: 18, fontWeight: '700', color: textColor },
  driverName: { fontSize: 15, fontWeight: '700', color: textColor, marginBottom: 3 },
  driverMeta: { flexDirection: 'row', alignItems: 'center' },
  driverStar: { fontSize: 12, color: accentStar },
  driverRating: { fontSize: 12, fontWeight: '600', color: textColor, marginLeft: 3 },
  driverCar: { fontSize: 12, color: colors.authTextSecondary },
  categoryBadge: {
    backgroundColor: colors.turquoise + '18',
    borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4,
    borderWidth: 1, borderColor: colors.turquoise + '30',
  },
  categoryText: { fontSize: 10, fontWeight: '700', color: accentText },

  routeCard: {
    backgroundColor: colors.authBg, borderRadius: 10,
    borderWidth: 1, borderColor: colors.authBorder,
    padding: 12, marginBottom: 14,
  },
  routeRow: { flexDirection: 'row', alignItems: 'center' },
  routeConnector: { width: 1.5, height: 12, backgroundColor: colors.authBorder, marginLeft: 4.75, marginVertical: 3 },
  dotBlue: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.pinOrigin, marginRight: 10, flexShrink: 0 },
  dotTurq: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.turquoise, marginRight: 10, flexShrink: 0 },
  routeText: { fontSize: 13, color: textColor, fontWeight: '500', flex: 1 },

  trackBtn: {
    backgroundColor: colors.turquoise, borderRadius: 12,
    paddingVertical: 12, alignItems: 'center',
    shadowColor: colors.turquoise, shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3, shadowRadius: 10, elevation: 6,
  },
  trackBtnText: { fontSize: 14, fontWeight: '700', color: colors.black },

  // Stats
  statsRow: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: colors.authSurface,
    borderRadius: 16, borderWidth: 1, borderColor: colors.authBorder,
    padding: 16, marginBottom: 16,
  },
  statItem: { flex: 1, alignItems: 'center' },
  statValue: { fontSize: 16, fontWeight: '700', color: textColor, marginBottom: 4 },
  statLabel: { fontSize: 11, color: colors.authPlaceholder },
  statSep: { width: 1, height: 32, backgroundColor: colors.authBorder },

  // New ride CTA
  newRideBtn: {
    backgroundColor: colors.authSurface,
    borderRadius: 14, borderWidth: 1.5, borderColor: colors.authBorder,
    paddingVertical: 14, alignItems: 'center', marginBottom: 24,
  },
  newRideBtnText: { fontSize: 14, fontWeight: '700', color: textColor },

  // Recents
  section: {},
  sectionTitle: {
    fontSize: 11, fontWeight: '700', color: colors.authTextSecondary,
    textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 12,
  },
  recentsCard: {
    backgroundColor: colors.authSurface,
    borderRadius: 16, borderWidth: 1, borderColor: colors.authBorder,
    overflow: 'hidden', marginBottom: 12,
  },
  recentRow: { flexDirection: 'row', alignItems: 'stretch' },
  recentBorder: { borderBottomWidth: 1, borderBottomColor: colors.authBorder },
  recentStatusBar: { width: 3, flexShrink: 0 },
  recentContent: { flex: 1, padding: 14 },
  recentTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  recentDate: { fontSize: 12, color: colors.authTextSecondary, fontWeight: '600' },
  statusBadge: {
    borderWidth: 1, borderRadius: 6,
    paddingHorizontal: 7, paddingVertical: 2,
  },
  statusBadgeText: { fontSize: 10, fontWeight: '700' },
  recentRoute: { fontSize: 13, color: textColor, fontWeight: '500', marginBottom: 3 },
  recentFare: { fontSize: 12, color: colors.authTextSecondary },

  historyBtn: {
    paddingVertical: 14, alignItems: 'center',
    borderWidth: 1, borderColor: colors.authBorder,
    borderRadius: 14,
  },
  historyBtnText: { fontSize: 14, fontWeight: '600', color: colors.authTextSecondary },
  });
}
