import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useTheme, useThemedStyles, ThemeColors } from '@shared/theme';

type Status = 'completed' | 'cancelled';
type Filter = 'all' | Status;

const RIDES = [
  { id: '1', status: 'completed' as Status, origin: 'Univap', destination: 'Shopping Vale Sul', date: '28/06/2026', time: '14:32', fare: 'R$ 22,50', rating: 5, category: 'TechConfort' },
  { id: '2', status: 'completed' as Status, origin: 'INPE – Pesquisas Espaciais', destination: 'Hospital Regional', date: '27/06/2026', time: '09:15', fare: 'R$ 18,90', rating: 4, category: 'TechEco' },
  { id: '3', status: 'cancelled' as Status, origin: 'CTA', destination: 'Parque Vicentina Aranha', date: '26/06/2026', time: '18:45', fare: '—', rating: null, category: 'TechEco' },
  { id: '4', status: 'completed' as Status, origin: 'Shopping Vale Sul', destination: 'Aeroporto SJC', date: '25/06/2026', time: '07:20', fare: 'R$ 38,00', rating: 5, category: 'TechPremium' },
  { id: '5', status: 'completed' as Status, origin: 'Parque Vicentina Aranha', destination: 'Univap', date: '24/06/2026', time: '16:50', fare: 'R$ 14,90', rating: 5, category: 'TechEco' },
  { id: '6', status: 'cancelled' as Status, origin: 'Hospital Regional', destination: 'Shopping Vale Sul', date: '23/06/2026', time: '12:30', fare: '—', rating: null, category: 'TechConfort' },
  { id: '7', status: 'completed' as Status, origin: 'Aeroporto SJC', destination: 'CTA', date: '22/06/2026', time: '08:05', fare: 'R$ 28,00', rating: 4, category: 'TechConfort' },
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

  return (
    <SafeAreaView style={st.container}>
      {/* Header */}
      <View style={st.header}>
        <TouchableOpacity style={st.backBtn} onPress={() => navigation.goBack()}>
          <Text style={st.backText}>‹</Text>
        </TouchableOpacity>
        <Text style={st.title}>Histórico de Corridas</Text>
        <View style={{ width: 32 }} />
      </View>

      {/* Filters */}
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

      {/* Summary */}
      <View style={st.summaryRow}>
        <Text style={st.summaryText}>
          {filtered.length} {filtered.length === 1 ? 'corrida' : 'corridas'}
          {filter === 'completed' && (
            <Text style={st.summaryAccent}>
              {' '}· {RIDES.filter((r) => r.status === 'completed').reduce((acc, r) => {
                const n = parseFloat(r.fare.replace('R$ ', '').replace(',', '.'));
                return acc + (isNaN(n) ? 0 : n);
              }, 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
            </Text>
          )}
        </Text>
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
            {/* Status badge + date */}
            <View style={st.cardHeader}>
              <View style={[st.statusBadge, { borderColor: STATUS_COLOR[ride.status] + '50', backgroundColor: STATUS_COLOR[ride.status] + '15' }]}>
                <View style={[st.statusDot, { backgroundColor: STATUS_COLOR[ride.status] }]} />
                <Text style={[st.statusText, { color: STATUS_COLOR[ride.status] }]}>
                  {STATUS_LABEL[ride.status]}
                </Text>
              </View>
              <Text style={st.cardDate}>{ride.date} · {ride.time}</Text>
            </View>

            {/* Route */}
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

            {/* Footer */}
            <View style={st.cardFooter}>
              <View style={st.categoryPill}>
                <Text style={st.categoryText}>{ride.category}</Text>
              </View>
              <Stars rating={ride.rating} />
              <Text style={[st.fareText, ride.status === 'cancelled' && st.fareCancel]}>
                {ride.fare}
              </Text>
            </View>
          </TouchableOpacity>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: c.authBg },

    header: {
      flexDirection: 'row', alignItems: 'center',
      paddingHorizontal: 20, paddingVertical: 14,
      borderBottomWidth: 1, borderBottomColor: c.authBorder,
      backgroundColor: c.authSurface,
    },
    backBtn: { padding: 4 },
    backText: { fontSize: 28, color: c.text, lineHeight: 32 },
    title: { flex: 1, fontSize: 17, fontWeight: '700', color: c.text, textAlign: 'center' },

    filtersWrap: {
      flexDirection: 'row',
      paddingHorizontal: 20, paddingVertical: 14,
      gap: 8,
      borderBottomWidth: 1, borderBottomColor: c.authBorder,
    },
    filterBtn: {
      paddingHorizontal: 16, paddingVertical: 7,
      borderRadius: 20, borderWidth: 1, borderColor: c.authBorder,
      backgroundColor: c.authSurface,
    },
    filterBtnActive: { borderColor: c.turquoise, backgroundColor: c.turquoise + '15' },
    filterText: { fontSize: 13, color: c.authTextSecondary, fontWeight: '500' },
    filterTextActive: { color: c.turquoise, fontWeight: '700' },

    summaryRow: { paddingHorizontal: 20, paddingVertical: 10 },
    summaryText: { fontSize: 13, color: c.authTextSecondary },
    summaryAccent: { color: c.turquoise, fontWeight: '600' },

    list: { paddingHorizontal: 20, paddingBottom: 32, gap: 12 },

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
      borderRadius: 14, borderWidth: 1, borderColor: c.authBorder,
      padding: 14,
    },
    cardHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
    statusBadge: {
      flexDirection: 'row', alignItems: 'center',
      borderRadius: 10, borderWidth: 1,
      paddingHorizontal: 8, paddingVertical: 3,
      marginRight: 10,
    },
    statusDot: { width: 6, height: 6, borderRadius: 3, marginRight: 5 },
    statusText: { fontSize: 11, fontWeight: '700' },
    cardDate: { flex: 1, fontSize: 11, color: c.authPlaceholder, textAlign: 'right' },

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

    cardFooter: { flexDirection: 'row', alignItems: 'center' },
    categoryPill: {
      backgroundColor: c.authBg, borderRadius: 8,
      borderWidth: 1, borderColor: c.authBorder,
      paddingHorizontal: 8, paddingVertical: 3, marginRight: 10,
    },
    categoryText: { fontSize: 11, color: c.authTextSecondary },
    starsRow: { flexDirection: 'row', flex: 1 },
    star: { fontSize: 12, color: c.authBorder, marginRight: 1 },
    starFilled: { color: c.starGold },
    fareText: { fontSize: 15, fontWeight: '700', color: c.text },
    fareCancel: { color: c.authPlaceholder },
  });
}
