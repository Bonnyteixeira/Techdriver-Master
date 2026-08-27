import React, { useMemo, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useTheme, ThemeColors, ThemeMode } from '@shared/theme';
import { Routes } from '@navigation/routes';
import { usePassengerStore } from '../store/passenger.store';

const DRIVER = {
  name: 'Carlos Mendes',
  initial: 'C',
  rating: 4.8,
};

const RECEIPT = {
  origin: 'Shopping Vale Sul',
  distance: '4,2 km',
  duration: '17 min',
};

const TIPS = [
  { label: 'Nenhuma', value: null },
  { label: 'R$ 2',   value: 2 },
  { label: 'R$ 5',   value: 5 },
  { label: 'R$ 10',  value: 10 },
];

const PAYMENT_LABELS: Record<string, string> = {
  wallet: 'Carteira TechDriver',
  pix:    'Pix',
  card:   'Cartão de crédito',
};

export default function RideCompletedScreen() {
  const navigation = useNavigation<any>();
  const { colors, theme } = useTheme();
  // Gold: container é authBg (claro/creme), sem ScreenBackground — texto
  // dourado fica ilegível ali.
  const s = useMemo(() => createStyles(colors, theme), [colors, theme]);
  const { destination, selectedCategory, selectedPaymentMethod, resetRide } = usePassengerStore();

  const [rating, setRating] = useState(5);
  const [tip, setTip] = useState<number | null>(null);
  const [comment, setComment] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const destAddress = destination?.address ?? 'Aeroporto SJC';
  const category    = selectedCategory?.name ?? 'TechConfort';
  const fare        = selectedCategory?.estimatedFare
    ? `R$ ${selectedCategory.estimatedFare.toFixed(2).replace('.', ',')}`
    : 'R$ 22,50';
  const totalFare   = tip
    ? `R$ ${(parseFloat(fare.replace('R$ ', '').replace(',', '.')) + tip).toFixed(2).replace('.', ',')}`
    : fare;
  const payLabel    = PAYMENT_LABELS[selectedPaymentMethod] ?? 'Carteira TechDriver';

  const handleConfirm = () => {
    setSubmitted(true);
    setTimeout(() => {
      resetRide();
      navigation.replace(Routes.PASSENGER_HOME);
    }, 1200);
  };

  if (submitted) {
    return (
      <SafeAreaView style={[s.container, { justifyContent: 'center', alignItems: 'center' }]}>
        <View style={s.submittedBadge}>
          <Text style={s.submittedCheck}>✓</Text>
        </View>
        <Text style={s.submittedTitle}>Avaliação enviada!</Text>
        <Text style={s.submittedSub}>Obrigado por usar o TechDriver</Text>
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
          <Text style={s.heroSub}>Obrigado por viajar com o TechDriver</Text>
        </View>

        {/* Receipt card */}
        <View style={s.card}>
          <Text style={s.cardTitle}>Resumo da corrida</Text>

          <View style={s.receiptRow}>
            <View style={s.dotBlue} />
            <View style={{ flex: 1, marginLeft: 10 }}>
              <Text style={s.receiptLabel}>Origem</Text>
              <Text style={s.receiptValue}>{RECEIPT.origin}</Text>
            </View>
          </View>
          <View style={s.receiptConnector} />
          <View style={s.receiptRow}>
            <View style={s.dotTurq} />
            <View style={{ flex: 1, marginLeft: 10 }}>
              <Text style={s.receiptLabel}>Destino</Text>
              <Text style={s.receiptValue}>{destAddress}</Text>
            </View>
          </View>

          <View style={s.divider} />

          <View style={s.statsRow}>
            <View style={s.statItem}>
              <Text style={s.statValue}>{RECEIPT.distance}</Text>
              <Text style={s.statLabel}>Distância</Text>
            </View>
            <View style={s.statSep} />
            <View style={s.statItem}>
              <Text style={s.statValue}>{RECEIPT.duration}</Text>
              <Text style={s.statLabel}>Duração</Text>
            </View>
            <View style={s.statSep} />
            <View style={s.statItem}>
              <Text style={s.statValue}>{category}</Text>
              <Text style={s.statLabel}>Categoria</Text>
            </View>
          </View>

          <View style={s.divider} />

          <View style={s.fareRow}>
            <View style={{ flex: 1 }}>
              <Text style={s.fareLabel}>Total</Text>
              <Text style={s.farePayment}>{payLabel}</Text>
            </View>
            <Text style={s.fareValue}>{totalFare}</Text>
          </View>
        </View>

        {/* Rating card */}
        <View style={s.card}>
          <View style={s.ratingHeader}>
            <View style={s.driverAvatar}>
              <Text style={s.driverAvatarText}>{DRIVER.initial}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.ratingTitle}>Como foi a corrida com {DRIVER.name}?</Text>
              <View style={s.driverRatingRow}>
                <Text style={s.driverStar}>★</Text>
                <Text style={s.driverRating}> {DRIVER.rating} · motorista avaliado</Text>
              </View>
            </View>
          </View>

          <View style={s.starsRow}>
            {[1, 2, 3, 4, 5].map((n) => (
              <TouchableOpacity key={n} onPress={() => setRating(n)} activeOpacity={0.7}>
                <Text style={[s.starIcon, n <= rating && s.starIconFilled]}>★</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={s.ratingDesc}>
            {rating === 5 ? 'Excelente!' : rating === 4 ? 'Muito bom' : rating === 3 ? 'Ok' : rating === 2 ? 'Regular' : 'Ruim'}
          </Text>
        </View>

        {/* Tips card */}
        <View style={s.card}>
          <Text style={s.cardTitle}>Gorjeta (opcional)</Text>
          <View style={s.tipsRow}>
            {TIPS.map((t) => {
              const sel = tip === t.value;
              return (
                <TouchableOpacity
                  key={String(t.value)}
                  style={[s.tipBtn, sel && s.tipBtnSel]}
                  onPress={() => setTip(sel ? null : t.value)}
                  activeOpacity={0.75}
                >
                  <Text style={[s.tipText, sel && s.tipTextSel]}>{t.label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
          {tip !== null && (
            <Text style={s.tipNote}>
              Gorjeta de R$ {tip} adicionada ao total
            </Text>
          )}
        </View>

        {/* Comment */}
        <View style={s.card}>
          <Text style={s.cardTitle}>Comentário (opcional)</Text>
          <TextInput
            style={s.commentInput}
            placeholder="Deixe um recado para o motorista..."
            placeholderTextColor={colors.authPlaceholder}
            value={comment}
            onChangeText={setComment}
            multiline
            numberOfLines={3}
            textAlignVertical="top"
          />
        </View>

        {/* Confirm */}
        <TouchableOpacity style={s.confirmBtn} onPress={handleConfirm} activeOpacity={0.85}>
          <Text style={s.confirmBtnText}>Confirmar avaliação</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={s.skipBtn}
          onPress={() => { resetRide(); navigation.replace(Routes.PASSENGER_HOME); }}
          activeOpacity={0.7}
        >
          <Text style={s.skipBtnText}>Pular avaliação</Text>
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

  receiptRow: { flexDirection: 'row', alignItems: 'flex-start' },
  receiptConnector: { width: 1.5, height: 14, backgroundColor: colors.authBorder, marginLeft: 4.75, marginVertical: 3 },
  dotBlue: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.pinOrigin, flexShrink: 0, marginTop: 3 },
  dotTurq: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.turquoise, flexShrink: 0, marginTop: 3 },
  receiptLabel: { fontSize: 10, color: colors.authPlaceholder, marginBottom: 2 },
  receiptValue: { fontSize: 13, fontWeight: '600', color: textColor },

  divider: { height: 1, backgroundColor: colors.authBorder, marginVertical: 12 },

  statsRow: { flexDirection: 'row', alignItems: 'center' },
  statItem: { flex: 1, alignItems: 'center' },
  statValue: { fontSize: 14, fontWeight: '700', color: textColor, marginBottom: 3 },
  statLabel: { fontSize: 10, color: colors.authPlaceholder },
  statSep: { width: 1, height: 28, backgroundColor: colors.authBorder },

  fareRow: { flexDirection: 'row', alignItems: 'center' },
  fareLabel: { fontSize: 14, fontWeight: '700', color: textColor },
  farePayment: { fontSize: 11, color: colors.authTextSecondary, marginTop: 2 },
  fareValue: { fontSize: 24, fontWeight: '800', color: accentText },

  ratingHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 16 },
  driverAvatar: {
    width: 44, height: 44, borderRadius: 22,
    backgroundColor: colors.turquoise,
    alignItems: 'center', justifyContent: 'center',
    marginRight: 12, flexShrink: 0,
  },
  driverAvatarText: { fontSize: 18, fontWeight: '700', color: colors.black },
  ratingTitle: { fontSize: 14, fontWeight: '700', color: textColor, marginBottom: 3 },
  driverRatingRow: { flexDirection: 'row', alignItems: 'center' },
  driverStar: { fontSize: 12, color: accentStar },
  driverRating: { fontSize: 12, color: colors.authTextSecondary },
  starsRow: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginBottom: 10 },
  starIcon: { fontSize: 36, color: colors.authBorder },
  starIconFilled: { color: accentStar },
  ratingDesc: { textAlign: 'center', fontSize: 14, fontWeight: '600', color: textColor },

  tipsRow: { flexDirection: 'row', gap: 10 },
  tipBtn: {
    flex: 1, paddingVertical: 11, alignItems: 'center',
    backgroundColor: colors.authBg, borderRadius: 12,
    borderWidth: 1.5, borderColor: colors.authBorder,
  },
  tipBtnSel: { borderColor: colors.turquoise, backgroundColor: colors.turquoise + '12' },
  tipText: { fontSize: 13, fontWeight: '600', color: colors.authTextSecondary },
  tipTextSel: { color: accentText },
  tipNote: { fontSize: 12, color: accentText, marginTop: 10, textAlign: 'center' },

  commentInput: {
    backgroundColor: colors.authBg, borderRadius: 12,
    borderWidth: 1, borderColor: colors.authBorder,
    padding: 12, color: textColor, fontSize: 14,
    minHeight: 80,
  },

  confirmBtn: {
    backgroundColor: colors.turquoise, borderRadius: 14,
    paddingVertical: 16, alignItems: 'center',
    marginBottom: 12,
    shadowColor: colors.turquoise, shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35, shadowRadius: 12, elevation: 8,
  },
  confirmBtnText: { fontSize: 16, fontWeight: '700', color: colors.black },

  skipBtn: { paddingVertical: 12, alignItems: 'center' },
  skipBtnText: { fontSize: 14, color: colors.authTextSecondary },

  // Submitted state
  submittedBadge: {
    width: 80, height: 80, borderRadius: 40,
    backgroundColor: colors.success,
    alignItems: 'center', justifyContent: 'center',
    marginBottom: 20,
    shadowColor: colors.success, shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.5, shadowRadius: 16, elevation: 12,
  },
  submittedCheck: { fontSize: 40, color: textColor, fontWeight: '900' },
  submittedTitle: { fontSize: 22, fontWeight: '800', color: textColor, marginBottom: 8 },
  submittedSub: { fontSize: 14, color: colors.authTextSecondary },
  });
}
