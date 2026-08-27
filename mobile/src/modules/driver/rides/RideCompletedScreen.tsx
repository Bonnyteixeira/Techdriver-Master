import React, { useMemo, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useTheme, ThemeColors, ThemeMode } from '@shared/theme';
import { Routes } from '@navigation/routes';

// ─── Ride data (mirrors DriverRideActiveScreen mock) ─────────────────────────
const RIDE = {
  passengerName: 'Ana Souza',
  passengerInitial: 'A',
  passengerRating: 4.9,
  origin: 'Univap – Universidade do Vale do Paraíba',
  destination: 'Shopping Vale Sul',
  distanceKm: '4,2 km',
  duration: '17 min',
  category: 'TechConfort',
  grossFare: 22.50,
  platformFeePct: 0.15,
};

const NET = RIDE.grossFare * (1 - RIDE.platformFeePct);
const FEE = RIDE.grossFare * RIDE.platformFeePct;
const fmt = (v: number) => `R$ ${v.toFixed(2).replace('.', ',')}`;

// Today's accumulated stats (mock — includes this completed ride)
const TODAY = { trips: 4, km: '16,8', earned: fmt(NET + 38.24) };

// ─── Screen ──────────────────────────────────────────────────────────────────
export default function DriverRideCompletedScreen() {
  const navigation = useNavigation<any>();
  const { colors, theme } = useTheme();
  // Gold: container é authBg (claro/creme), sem ScreenBackground — texto
  // dourado fica ilegível ali.
  const s = useMemo(() => createStyles(colors, theme), [colors, theme]);
  const accentText = theme === 'gold' ? colors.authText : colors.turquoiseText;

  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const handleNextRide = () => {
    setSubmitted(true);
    setTimeout(() => navigation.replace(Routes.DRIVER_RIDES), 1200);
  };

  const handleHome = () => {
    navigation.replace(Routes.DRIVER_HOME);
  };

  if (submitted) {
    return (
      <SafeAreaView style={[s.container, { justifyContent: 'center', alignItems: 'center' }]}>
        <View style={s.submittedBadge}>
          <Text style={s.submittedCheck}>✓</Text>
        </View>
        <Text style={s.submittedTitle}>Avaliação enviada!</Text>
        <Text style={s.submittedSub}>Aguardando próxima corrida...</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={s.container}>
      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>

        {/* Hero */}
        <View style={s.hero}>
          <View style={s.heroBadge}>
            <Text style={s.heroCheck}>✓</Text>
          </View>
          <Text style={s.heroTitle}>Corrida concluída!</Text>
          <Text style={s.heroSub}>Excelente trabalho, motorista!</Text>
        </View>

        {/* Earnings card */}
        <View style={s.card}>
          <Text style={s.cardTitle}>Seus ganhos</Text>

          <View style={s.earningsRow}>
            <Text style={s.earningsLabel}>Tarifa da corrida</Text>
            <Text style={s.earningsValue}>{fmt(RIDE.grossFare)}</Text>
          </View>
          <View style={s.earningsRow}>
            <Text style={s.earningsLabel}>Taxa da plataforma (15%)</Text>
            <Text style={[s.earningsValue, { color: colors.error }]}>− {fmt(FEE)}</Text>
          </View>

          <View style={s.earningsDivider} />

          <View style={s.netRow}>
            <Text style={s.netLabel}>Ganho líquido</Text>
            <Text style={s.netValue}>{fmt(NET)}</Text>
          </View>

          <View style={s.creditRow}>
            <View style={s.creditDot} />
            <Text style={s.creditText}>Creditado imediatamente na Carteira TechDriver</Text>
          </View>
        </View>

        {/* Trip summary */}
        <View style={s.card}>
          <Text style={s.cardTitle}>Resumo da corrida</Text>

          <View style={s.passengerRow}>
            <View style={s.passengerAvatar}>
              <Text style={s.passengerAvatarText}>{RIDE.passengerInitial}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.passengerName}>{RIDE.passengerName}</Text>
              <View style={s.passengerMeta}>
                <Text style={s.pStar}>★</Text>
                <Text style={s.pRating}> {RIDE.passengerRating} · passageiro avaliado</Text>
              </View>
            </View>
            <View style={s.catBadge}>
              <Text style={s.catText}>{RIDE.category}</Text>
            </View>
          </View>

          <View style={s.divider} />

          <View style={s.routeCard}>
            <View style={s.routeRow}>
              <View style={s.dotBlue} />
              <View style={{ flex: 1, marginLeft: 10 }}>
                <Text style={s.routeLabel}>Origem</Text>
                <Text style={s.routeAddr} numberOfLines={1}>{RIDE.origin}</Text>
              </View>
            </View>
            <View style={s.routeConnector} />
            <View style={s.routeRow}>
              <View style={s.dotTurq} />
              <View style={{ flex: 1, marginLeft: 10 }}>
                <Text style={s.routeLabel}>Destino</Text>
                <Text style={s.routeAddr} numberOfLines={1}>{RIDE.destination}</Text>
              </View>
            </View>
          </View>

          <View style={s.statsRow}>
            <View style={s.statItem}>
              <Text style={s.statValue}>{RIDE.distanceKm}</Text>
              <Text style={s.statLabel}>Distância</Text>
            </View>
            <View style={s.statSep} />
            <View style={s.statItem}>
              <Text style={s.statValue}>{RIDE.duration}</Text>
              <Text style={s.statLabel}>Duração</Text>
            </View>
            <View style={s.statSep} />
            <View style={s.statItem}>
              <Text style={[s.statValue, { color: accentText }]}>{fmt(NET)}</Text>
              <Text style={s.statLabel}>Ganho</Text>
            </View>
          </View>
        </View>

        {/* Rate passenger */}
        <View style={s.card}>
          <Text style={s.cardTitle}>Avaliar passageiro</Text>
          <Text style={s.ratingQuestion}>Como foi a corrida com {RIDE.passengerName}?</Text>
          <View style={s.starsRow}>
            {[1, 2, 3, 4, 5].map((n) => (
              <TouchableOpacity key={n} onPress={() => setRating(n)} activeOpacity={0.7}>
                <Text style={[s.starIcon, n <= rating && s.starIconFilled]}>★</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={s.ratingDesc}>
            {rating === 5 ? 'Excelente passageiro!' : rating === 4 ? 'Muito bom' : rating === 3 ? 'Ok' : rating === 2 ? 'Regular' : 'Ruim'}
          </Text>
          <TextInput
            style={s.commentInput}
            placeholder="Deixe um comentário sobre o passageiro (opcional)..."
            placeholderTextColor={colors.authPlaceholder}
            value={comment}
            onChangeText={setComment}
            multiline
            numberOfLines={2}
            textAlignVertical="top"
          />
        </View>

        {/* Today's stats */}
        <View style={s.todayCard}>
          <Text style={s.todayTitle}>Resumo de hoje</Text>
          <View style={s.todayRow}>
            <View style={s.todayItem}>
              <Text style={s.todayValue}>{TODAY.trips}</Text>
              <Text style={s.todayLabel}>Corridas</Text>
            </View>
            <View style={s.todaySep} />
            <View style={s.todayItem}>
              <Text style={s.todayValue}>{TODAY.km} km</Text>
              <Text style={s.todayLabel}>Percorridos</Text>
            </View>
            <View style={s.todaySep} />
            <View style={s.todayItem}>
              <Text style={[s.todayValue, { color: accentText }]}>{TODAY.earned}</Text>
              <Text style={s.todayLabel}>Ganhos</Text>
            </View>
          </View>
        </View>

        {/* Actions */}
        <TouchableOpacity style={s.nextBtn} onPress={handleNextRide} activeOpacity={0.85}>
          <Text style={s.nextBtnText}>Confirmar avaliação + Próxima corrida  →</Text>
        </TouchableOpacity>

        <TouchableOpacity style={s.homeBtn} onPress={handleHome} activeOpacity={0.75}>
          <Text style={s.homeBtnText}>Voltar ao início</Text>
        </TouchableOpacity>

      </ScrollView>


    </SafeAreaView>
  );
}

// ─── Styles ──────────────────────────────────────────────────────────────────
function createStyles(colors: ThemeColors, theme: ThemeMode) {
  const accentText = theme === 'gold' ? colors.authText : colors.turquoiseText;
  const accentStar = theme === 'gold' ? colors.authText : colors.starGoldText;
  const textColor = theme === 'gold' ? colors.authText : colors.text;
  return StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.authBg },
  scroll: { padding: 20, paddingBottom: 40 },

  hero: { alignItems: 'center', paddingVertical: 28 },
  heroBadge: {
    width: 72, height: 72, borderRadius: 36,
    backgroundColor: colors.success,
    alignItems: 'center', justifyContent: 'center',
    marginBottom: 16,
    shadowColor: colors.success, shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.5, shadowRadius: 16, elevation: 12,
  },
  heroCheck: { fontSize: 36, color: textColor, fontWeight: '900' },
  heroTitle: { fontSize: 24, fontWeight: '800', color: textColor, marginBottom: 6 },
  heroSub: { fontSize: 14, color: colors.authTextSecondary },

  card: {
    backgroundColor: colors.authSurface,
    borderRadius: 16, borderWidth: 1, borderColor: colors.authBorder,
    padding: 16, marginBottom: 14,
  },
  cardTitle: {
    fontSize: 11, fontWeight: '700', color: colors.authTextSecondary,
    textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 14,
  },

  // Earnings
  earningsRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  earningsLabel: { fontSize: 14, color: colors.authTextSecondary },
  earningsValue: { fontSize: 14, fontWeight: '600', color: textColor },
  earningsDivider: { height: 1, backgroundColor: colors.authBorder, marginVertical: 10 },
  netRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  netLabel: { fontSize: 16, fontWeight: '700', color: textColor },
  netValue: { fontSize: 28, fontWeight: '800', color: accentText },
  creditRow: { flexDirection: 'row', alignItems: 'center' },
  creditDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.success, marginRight: 8, flexShrink: 0 },
  creditText: { fontSize: 12, color: colors.authTextSecondary, flex: 1 },

  // Trip summary
  passengerRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  passengerAvatar: {
    width: 44, height: 44, borderRadius: 22,
    backgroundColor: colors.avatarPurple,
    alignItems: 'center', justifyContent: 'center',
    marginRight: 12, flexShrink: 0,
  },
  passengerAvatarText: { fontSize: 18, fontWeight: '700', color: textColor },
  passengerName: { fontSize: 15, fontWeight: '700', color: textColor, marginBottom: 3 },
  passengerMeta: { flexDirection: 'row', alignItems: 'center' },
  pStar: { fontSize: 12, color: accentStar },
  pRating: { fontSize: 12, color: colors.authTextSecondary },
  catBadge: {
    backgroundColor: colors.turquoise + '18',
    borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4,
    borderWidth: 1, borderColor: colors.turquoise + '30',
  },
  catText: { fontSize: 10, fontWeight: '700', color: accentText },

  divider: { height: 1, backgroundColor: colors.authBorder, marginBottom: 12 },

  routeCard: {
    backgroundColor: colors.authBg, borderRadius: 10,
    borderWidth: 1, borderColor: colors.authBorder,
    padding: 12, marginBottom: 12,
  },
  routeRow: { flexDirection: 'row', alignItems: 'flex-start' },
  routeConnector: { width: 1.5, height: 12, backgroundColor: colors.authBorder, marginLeft: 4.75, marginVertical: 3 },
  dotBlue: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.pinOrigin, flexShrink: 0, marginTop: 3 },
  dotTurq: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.turquoise, flexShrink: 0, marginTop: 3 },
  routeLabel: { fontSize: 10, color: colors.authPlaceholder, marginBottom: 2 },
  routeAddr: { fontSize: 13, fontWeight: '600', color: textColor },

  statsRow: { flexDirection: 'row', alignItems: 'center' },
  statItem: { flex: 1, alignItems: 'center' },
  statValue: { fontSize: 15, fontWeight: '700', color: textColor, marginBottom: 3 },
  statLabel: { fontSize: 10, color: colors.authPlaceholder },
  statSep: { width: 1, height: 28, backgroundColor: colors.authBorder },

  // Rate passenger
  ratingQuestion: { fontSize: 14, color: textColor, marginBottom: 14 },
  starsRow: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginBottom: 10 },
  starIcon: { fontSize: 36, color: colors.authBorder },
  starIconFilled: { color: accentStar },
  ratingDesc: { textAlign: 'center', fontSize: 14, fontWeight: '600', color: textColor, marginBottom: 14 },
  commentInput: {
    backgroundColor: colors.authBg, borderRadius: 12,
    borderWidth: 1, borderColor: colors.authBorder,
    padding: 12, color: textColor, fontSize: 14,
    minHeight: 64,
  },

  // Today stats
  todayCard: {
    backgroundColor: colors.authSurface,
    borderRadius: 16, borderWidth: 1, borderColor: colors.authBorder,
    padding: 16, marginBottom: 20,
  },
  todayTitle: {
    fontSize: 11, fontWeight: '700', color: colors.authTextSecondary,
    textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 14,
  },
  todayRow: { flexDirection: 'row', alignItems: 'center' },
  todayItem: { flex: 1, alignItems: 'center' },
  todayValue: { fontSize: 16, fontWeight: '800', color: textColor, marginBottom: 4 },
  todayLabel: { fontSize: 11, color: colors.authPlaceholder },
  todaySep: { width: 1, height: 32, backgroundColor: colors.authBorder },

  // Actions
  nextBtn: {
    backgroundColor: colors.turquoise, borderRadius: 14,
    paddingVertical: 16, alignItems: 'center', marginBottom: 12,
    shadowColor: colors.turquoise, shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35, shadowRadius: 12, elevation: 8,
  },
  nextBtnText: { fontSize: 15, fontWeight: '700', color: colors.black },
  homeBtn: {
    borderWidth: 1.5, borderColor: colors.authBorder,
    borderRadius: 14, paddingVertical: 14, alignItems: 'center',
  },
  homeBtnText: { fontSize: 14, fontWeight: '600', color: colors.authTextSecondary },

  // Submitted state
  submittedBadge: {
    width: 80, height: 80, borderRadius: 40,
    backgroundColor: colors.turquoise,
    alignItems: 'center', justifyContent: 'center',
    marginBottom: 20,
    shadowColor: colors.turquoise, shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.5, shadowRadius: 16, elevation: 12,
  },
  submittedCheck: { fontSize: 40, color: colors.black, fontWeight: '900' },
  submittedTitle: { fontSize: 22, fontWeight: '800', color: textColor, marginBottom: 8 },
  submittedSub: { fontSize: 14, color: colors.authTextSecondary },
  });
}
