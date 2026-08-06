import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useTheme, useThemedStyles, ThemeColors } from '@shared/theme';
import { ScreenBackground } from '@shared/components';

type Status = 'completed' | 'cancelled';
type Filter = 'all' | Status;

const RIDES = [
  { id: '1', status: 'completed' as Status, passenger: 'Ana Souza', passengerInitial: 'A', origin: 'Univap', destination: 'Shopping Vale Sul', date: '28/06/2026', time: '14:32', earned: 'R$ 20,25', rating: 5, category: 'TechConfort', km: '4,2 km' },
  { id: '2', status: 'completed' as Status, passenger: 'João Pereira', passengerInitial: 'J', origin: 'INPE', destination: 'Hospital Regional', date: '27/06/2026', time: '09:15', earned: 'R$ 17,01', rating: 4, category: 'TechEco', km: '3,6 km' },
  { id: '3', status: 'cancelled' as Status, passenger: 'Maria Lima', passengerInitial: 'M', origin: 'CTA', destination: 'Parque Vicentina', date: '26/06/2026', time: '18:45', earned: '—', rating: null, category: 'TechEco', km: '—' },
  { id: '4', status: 'completed' as Status, passenger: 'Roberto Alves', passengerInitial: 'R', origin: 'Shopping Vale Sul', destination: 'Aeroporto SJC', date: '25/06/2026', time: '07:20', earned: 'R$ 34,20', rating: 5, category: 'TechPremium', km: '8,1 km' },
  { id: '5', status: 'completed' as Status, passenger: 'Fernanda Costa', passengerInitial: 'F', origin: 'Parque Vicentina', destination: 'Univap', date: '24/06/2026', time: '16:50', earned: 'R$ 13,41', rating: 5, category: 'TechEco', km: '2,9 km' },
  { id: '6', status: 'cancelled' as Status, passenger: 'Lucas Souza', passengerInitial: 'L', origin: 'Hospital Regional', destination: 'Shopping Vale Sul', date: '23/06/2026', time: '12:30', earned: '—', rating: null, category: 'TechConfort', km: '—' },
  { id: '7', status: 'completed' as Status, passenger: 'Beatriz Nunes', passengerInitial: 'B', origin: 'Aeroporto SJC', destination: 'CTA', date: '22/06/2026', time: '08:05', earned: 'R$ 25,20', rating: 4, category: 'TechConfort', km: '6,3 km' },
];

const FILTERS: { key: Filter; label: string }[] = [
  { key: 'all', label: 'Todas' },
  { key: 'completed', label: 'Concluídas' },
  { key: 'cancelled', label: 'Canceladas' },
];

const STATUS_LABEL: Record<Status, string> = {
  completed: 'Concluída',
  cancelled: 'Cancelada',
};

function Stars({ rating }: { rating: number | null }) {
  const st = useThemedStyles(createStyles);
  if (!rating) return null;
  return (
    <View style={st.starsRow}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Text key={n} style={[st.star, n <= rating && st.starFilled]}>★</Text>
      ))}
    </View>
  );
}

export default function HistoryScreen() {
  const navigation = useNavigation<any>();
  const { colors } = useTheme();
  const st = createStyles(colors);
  const [filter, setFilter] = useState<Filter>('all');

  const STATUS_COLOR: Record<Status, string> = {
    completed: colors.success,
    cancelled: colors.error,
  };

  const filtered = filter === 'all' ? RIDES : RIDES.filter((r) => r.status === filter);

  const totalEarned = RIDES
    .filter((r) => r.status === 'completed')
    .reduce((acc, r) => {
      const n = parseFloat(r.earned.replace('R$ ', '').replace(',', '.'));
      return acc + (isNaN(n) ? 0 : n);
    }, 0);

  return (
    <ScreenBackground>
    <SafeAreaView style={st.container}>
      <View style={st.header}>
        <TouchableOpacity style={st.backBtn} onPress={() => navigation.goBack()}>
          <Text style={st.backText}>‹</Text>
        </TouchableOpacity>
        <Text style={st.title}>Histórico de Corridas</Text>
        <View style={{ width: 32 }} />
      </View>

      <View style={st.earningsBanner}>
        <View style={st.earningsItem}>
          <Text style={st.earningsValue}>{RIDES.filter((r) => r.status === 'completed').length}</Text>
          <Text style={st.earningsLabel}>Concluídas</Text>
        </View>
        <View style={st.earningsSep} />
        <View style={st.earningsItem}>
          <Text style={[st.earningsValue, st.earningsValueGreen]}>
            {totalEarned.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
          </Text>
          <Text style={st.earningsLabel}>Total ganho</Text>
        </View>
        <View style={st.earningsSep} />
        <View style={st.earningsItem}>
          <Text style={st.earningsValue}>{RIDES.filter((r) => r.status === 'cancelled').length}</Text>
          <Text style={st.earningsLabel}>Canceladas</Text>
        </View>
      </View>

      <View style={st.filtersWrap}>
        {FILTERS.map((f) => (
          <TouchableOpacity
            key={f.key}
            style={[st.filterBtn, filter === f.key && st.filterBtnActive]}
            onPress={() => setFilter(f.key)}
            activeOpacity={0.8}
          >
            <Text style={[st.filterText, filter === f.key && st.filterTextActive]}>{f.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={st.list}>
        {filtered.length === 0 && (
          <View style={st.empty}>
            <View style={st.emptyIcon}><Text style={st.emptyIconText}>○</Text></View>
            <Text style={st.emptyTitle}>Nenhuma corrida encontrada</Text>
            <Text style={st.emptyBody}>Suas corridas aparecerão aqui.</Text>
          </View>
        )}

        {filtered.map((ride) => (
          <TouchableOpacity key={ride.id} style={st.card} activeOpacity={0.8}>
            <View style={st.cardHeader}>
              <View style={st.passengerAvatar}>
                <Text style={st.passengerAvatarText}>{ride.passengerInitial}</Text>
              </View>
              <View style={{ flex: 1, marginLeft: 10 }}>
                <Text style={st.passengerName}>{ride.passenger}</Text>
                <Stars rating={ride.rating} />
              </View>
              <View style={[st.statusBadge, { borderColor: STATUS_COLOR[ride.status] + '50', backgroundColor: STATUS_COLOR[ride.status] + '15' }]}>
                <View style={[st.statusDot, { backgroundColor: STATUS_COLOR[ride.status] }]} />
                <Text style={[st.statusText, { color: STATUS_COLOR[ride.status] }]}>
                  {STATUS_LABEL[ride.status]}
                </Text>
              </View>
            </View>

            <View style={st.routeWrap}>
              <View style={st.routeRow}>
                <View style={st.dotBlue} />
                <Text style={st.routeText} numberOfLines={1}>{ride.origin}</Text>
              </View>
              <View style={st.routeConnector} />
              <View style={st.routeRow}>
                <View style={st.dotTurq} />
                <Text style={st.routeText} numberOfLines={1}>{ride.destination}</Text>
              </View>
            </View>

            <View style={st.cardFooter}>
              <View style={st.categoryPill}>
                <Text style={st.categoryText}>{ride.category}</Text>
              </View>
              <Text style={st.kmText}>{ride.km}</Text>
              <Text style={st.dateText}>{ride.date}</Text>
              <Text style={[st.earnedText, ride.status === 'cancelled' && st.earnedCancel]}>
                {ride.earned}
              </Text>
            </View>
          </TouchableOpacity>
        ))}
      </ScrollView>
    </SafeAreaView>
    </ScreenBackground>
  );
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    container: { flex: 1 },

    header: {
      flexDirection: 'row', alignItems: 'center',
      paddingHorizontal: 20, paddingVertical: 14,
      borderBottomWidth: 1, borderBottomColor: c.authBorder,
      backgroundColor: c.authSurface,
    },
    backBtn: { padding: 4 },
    backText: { fontSize: 28, color: c.text, lineHeight: 32 },
    title: { flex: 1, fontSize: 17, fontWeight: '700', color: c.text, textAlign: 'center' },

    earningsBanner: {
      flexDirection: 'row', alignItems: 'center',
      backgroundColor: c.authSurface,
      paddingVertical: 16, paddingHorizontal: 20,
      borderBottomWidth: 1, borderBottomColor: c.authBorder,
    },
    earningsItem: { flex: 1, alignItems: 'center' },
    earningsValue: { fontSize: 17, fontWeight: '700', color: c.text, marginBottom: 3 },
    earningsValueGreen: { color: c.success },
    earningsLabel: { fontSize: 11, color: c.authPlaceholder },
    earningsSep: { width: 1, height: 32, backgroundColor: c.authBorder },

    filtersWrap: {
      flexDirection: 'row',
      paddingHorizontal: 20, paddingVertical: 12,
      gap: 8, borderBottomWidth: 1, borderBottomColor: c.authBorder,
    },
    filterBtn: {
      paddingHorizontal: 16, paddingVertical: 7,
      borderRadius: 20, borderWidth: 1, borderColor: c.authBorder,
      backgroundColor: c.authSurface,
    },
    filterBtnActive: { borderColor: c.turquoise, backgroundColor: c.turquoise + '15' },
    filterText: { fontSize: 13, color: c.authTextSecondary, fontWeight: '500' },
    filterTextActive: { color: c.turquoise, fontWeight: '700' },

    list: { paddingHorizontal: 20, paddingTop: 14, paddingBottom: 32, gap: 12 },

    empty: { alignItems: 'center', paddingTop: 60 },
    emptyIcon: {
      width: 56, height: 56, borderRadius: 28,
      backgroundColor: c.authSurface, borderWidth: 1, borderColor: c.authBorder,
      alignItems: 'center', justifyContent: 'center', marginBottom: 16,
    },
    emptyIconText: { fontSize: 22, color: c.authTextSecondary },
    emptyTitle: { fontSize: 16, fontWeight: '700', color: c.text, marginBottom: 6 },
    emptyBody: { fontSize: 13, color: c.authTextSecondary },

    card: {
      backgroundColor: c.authSurface,
      borderRadius: 14, borderWidth: 1, borderColor: c.authBorder, padding: 14,
    },
    cardHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
    passengerAvatar: {
      width: 36, height: 36, borderRadius: 18,
      backgroundColor: c.avatarPurple,
      alignItems: 'center', justifyContent: 'center',
    },
    passengerAvatarText: { fontSize: 14, fontWeight: '700', color: c.text },
    passengerName: { fontSize: 14, fontWeight: '600', color: c.text, marginBottom: 3 },
    starsRow: { flexDirection: 'row' },
    star: { fontSize: 11, color: c.authBorder, marginRight: 1 },
    starFilled: { color: c.starGold },
    statusBadge: {
      flexDirection: 'row', alignItems: 'center',
      borderRadius: 10, borderWidth: 1,
      paddingHorizontal: 8, paddingVertical: 3,
    },
    statusDot: { width: 6, height: 6, borderRadius: 3, marginRight: 5 },
    statusText: { fontSize: 11, fontWeight: '700' },

    routeWrap: {
      backgroundColor: c.authBg, borderRadius: 10,
      borderWidth: 1, borderColor: c.authBorder,
      padding: 12, marginBottom: 10,
    },
    routeRow: { flexDirection: 'row', alignItems: 'center' },
    routeConnector: { width: 1.5, height: 10, backgroundColor: c.authBorder, marginLeft: 4, marginVertical: 3 },
    dotBlue: { width: 8, height: 8, borderRadius: 4, backgroundColor: c.pinOrigin, marginRight: 8, flexShrink: 0 },
    dotTurq: { width: 8, height: 8, borderRadius: 4, backgroundColor: c.turquoise, marginRight: 8, flexShrink: 0 },
    routeText: { fontSize: 13, color: c.text, flex: 1 },

    cardFooter: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    categoryPill: {
      backgroundColor: c.authBg, borderRadius: 8,
      borderWidth: 1, borderColor: c.authBorder,
      paddingHorizontal: 8, paddingVertical: 3,
    },
    categoryText: { fontSize: 11, color: c.authTextSecondary },
    kmText: { fontSize: 12, color: c.authPlaceholder },
    dateText: { flex: 1, fontSize: 11, color: c.authPlaceholder, textAlign: 'right' },
    earnedText: { fontSize: 15, fontWeight: '700', color: c.success },
    earnedCancel: { color: c.authPlaceholder },
  });
}
