import React, { useEffect, useMemo, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useTheme, ThemeColors, ThemeMode } from '@shared/theme';
import { Routes } from '@navigation/routes';
import { historyService } from '../history/history.service';
import { mapCorridaToCard, RideCardData } from '../history/history.types';
import { profileService, PassengerStats } from '../account/services/profile.service';

// Gate 7 (Production Readiness, achado real corrigido): esta tela rodava
// 100% com dados fixos (MOCK_ACTIVE/MOCK_RECENTS + "12"/"R$ 287,60"/"4,8 ★"
// literais), sem nenhuma chamada de API, incondicionalmente em produção —
// não era um mock de dev gated por __DEV__. Agora usa os mesmos endpoints
// já reais do módulo de Histórico (GET /corridas/minhas via historyService,
// já usado por HistoryScreen.tsx) e do Perfil (profileService.getStats()).

const STATUS_LABEL: Record<string, string> = {
  FINALIZADA: 'Concluída',
  CANCELADA: 'Cancelada',
};

function statusColor(status: string, colors: ThemeColors): string {
  return status === 'CANCELADA' ? colors.error : colors.success;
}

export default function RidesScreen() {
  const navigation = useNavigation<any>();
  const { colors, theme } = useTheme();
  const s = useMemo(() => createStyles(colors, theme), [colors, theme]);
  const accentText = theme === 'gold' ? colors.authText : colors.turquoiseText;
  const accentStar = theme === 'gold' ? colors.authText : colors.starGoldText;

  const [loading, setLoading] = useState(true);
  const [active, setActive] = useState<RideCardData | null>(null);
  const [recents, setRecents] = useState<RideCardData[]>([]);
  const [stats, setStats] = useState<PassengerStats | null>(null);
  const [valorGasto, setValorGasto] = useState(0);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [ativaRes, recentesRes, statsRes, resumoRes] = await Promise.all([
          historyService.getMinhas({ status: 'EM_ANDAMENTO' }, 1, 1),
          historyService.getMinhas({}, 1, 3),
          profileService.getStats(),
          historyService.getResumo({}),
        ]);
        if (!alive) return;
        setActive(ativaRes.data[0] ? mapCorridaToCard(ativaRes.data[0]) : null);
        setRecents(recentesRes.data.map(mapCorridaToCard));
        setStats(statsRes);
        setValorGasto(resumoRes.valorGasto);
      } catch {
        // Best-effort: tela some com o card "em andamento" e stats zerados
        // em vez de travar — nunca mostra dado fictício no lugar de um erro.
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, []);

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

      {loading ? (
        <View style={s.loadingBox}><ActivityIndicator color={colors.turquoise} /></View>
      ) : (
      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>

        {/* Active ride card — só aparece quando existe corrida EM_ANDAMENTO de verdade */}
        {active && (
          <View style={s.activeCard}>
            <View style={s.activeHeader}>
              <View style={s.activeDot} />
              <Text style={s.activeLabel}>Corrida em andamento</Text>
            </View>

            <View style={s.driverRow}>
              <View style={s.driverAvatar}>
                <Text style={s.driverAvatarText}>{(active.motoristaNome ?? '?').charAt(0)}</Text>
              </View>
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={s.driverName}>{active.motoristaNome ?? 'Motorista'}</Text>
              </View>
              {active.categoriaNome && (
                <View style={s.categoryBadge}>
                  <Text style={s.categoryText}>{active.categoriaNome}</Text>
                </View>
              )}
            </View>

            <View style={s.routeCard}>
              <View style={s.routeRow}>
                <View style={s.dotBlue} />
                <Text style={s.routeText} numberOfLines={1}>{active.origemEndereco}</Text>
              </View>
              <View style={s.routeConnector} />
              <View style={s.routeRow}>
                <View style={s.dotTurq} />
                <Text style={s.routeText} numberOfLines={1}>{active.destinoEndereco}</Text>
              </View>
            </View>

            <TouchableOpacity
              style={s.trackBtn}
              onPress={() => navigation.navigate(Routes.PASSENGER_RIDE_TRACKING, { corridaId: active.id })}
              activeOpacity={0.85}
            >
              <Text style={s.trackBtnText}>Acompanhar corrida  →</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Stats */}
        <View style={s.statsRow}>
          <View style={s.statItem}>
            <Text style={s.statValue}>{stats?.totalRides ?? 0}</Text>
            <Text style={s.statLabel}>Corridas</Text>
          </View>
          <View style={s.statSep} />
          <View style={s.statItem}>
            <Text style={[s.statValue, { color: accentText }]}>
              {valorGasto.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
            </Text>
            <Text style={s.statLabel}>Total gasto</Text>
          </View>
          <View style={s.statSep} />
          <View style={s.statItem}>
            <Text style={[s.statValue, { color: accentStar }]}>{(stats?.rating ?? 0).toFixed(1)} ★</Text>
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
          {recents.length === 0 ? (
            <Text style={s.emptyText}>Nenhuma corrida ainda.</Text>
          ) : (
            <View style={s.recentsCard}>
              {recents.map((ride, i) => {
                const sc = statusColor(ride.status, colors);
                return (
                  <View key={ride.id} style={[s.recentRow, i < recents.length - 1 && s.recentBorder]}>
                    <View style={[s.recentStatusBar, { backgroundColor: sc }]} />
                    <View style={s.recentContent}>
                      <View style={s.recentTopRow}>
                        <Text style={s.recentDate}>
                          {ride.dataReferencia ? new Date(ride.dataReferencia).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) : '—'}
                        </Text>
                        <View style={[s.statusBadge, { backgroundColor: sc + '18', borderColor: sc + '40' }]}>
                          <Text style={[s.statusBadgeText, { color: sc }]}>{STATUS_LABEL[ride.status] ?? ride.status}</Text>
                        </View>
                      </View>
                      <Text style={s.recentRoute} numberOfLines={1}>
                        {ride.origemEndereco} → {ride.destinoEndereco}
                      </Text>
                      <Text style={s.recentFare}>
                        {ride.status === 'CANCELADA' ? '—' : ride.valorTotal.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                      </Text>
                    </View>
                  </View>
                );
              })}
            </View>
          )}

          <TouchableOpacity
            style={s.historyBtn}
            onPress={() => navigation.navigate(Routes.PASSENGER_HISTORY)}
            activeOpacity={0.75}
          >
            <Text style={s.historyBtnText}>Ver histórico completo  ›</Text>
          </TouchableOpacity>
        </View>

      </ScrollView>
      )}
    </SafeAreaView>
  );
}

function createStyles(colors: ThemeColors, theme: ThemeMode) {
  const accentText = theme === 'gold' ? colors.authText : colors.turquoiseText;
  const accentStar = theme === 'gold' ? colors.authText : colors.starGoldText;
  const textColor = theme === 'gold' ? colors.authText : colors.text;
  return StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.authBg },
  loadingBox: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  header: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 16, paddingVertical: 14,
    borderBottomWidth: 1, borderBottomColor: colors.authBorder,
  },
  backBtn: { width: 40, alignItems: 'center' },
  backArrow: { fontSize: 28, color: accentText, lineHeight: 32, fontWeight: '300' },
  title: { flex: 1, textAlign: 'center', fontSize: 17, fontWeight: '700', color: textColor },

  scroll: { padding: 20, paddingBottom: 40 },

  emptyText: { fontSize: 13, color: colors.authTextSecondary, marginBottom: 12 },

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

  driverRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 14 },
  driverAvatar: {
    width: 44, height: 44, borderRadius: 22,
    backgroundColor: colors.avatarPurple,
    alignItems: 'center', justifyContent: 'center', flexShrink: 0,
  },
  driverAvatarText: { fontSize: 18, fontWeight: '700', color: textColor },
  driverName: { fontSize: 15, fontWeight: '700', color: textColor, marginBottom: 3 },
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
