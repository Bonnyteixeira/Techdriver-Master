import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useTheme, useThemedStyles, ThemeColors } from '@shared/theme';

type TxType = 'ride' | 'deposit' | 'cashback' | 'withdrawal';

const TRANSACTIONS: { id: string; type: TxType; label: string; sub: string; amount: string; sign: '+' | '-'; date: string }[] = [
  { id: '1', type: 'ride', label: 'Corrida — Shopping Vale Sul', sub: 'TechConfort', amount: 'R$ 22,50', sign: '-', date: '28/06' },
  { id: '2', type: 'deposit', label: 'Recarga via Pix', sub: 'Aprovado em segundos', amount: 'R$ 50,00', sign: '+', date: '27/06' },
  { id: '3', type: 'ride', label: 'Corrida — Hospital Regional', sub: 'TechEco', amount: 'R$ 18,90', sign: '-', date: '27/06' },
  { id: '4', type: 'cashback', label: 'Cashback TechDriver', sub: 'Promoção relâmpago', amount: 'R$ 5,00', sign: '+', date: '25/06' },
  { id: '5', type: 'ride', label: 'Corrida — Aeroporto SJC', sub: 'TechPremium', amount: 'R$ 38,00', sign: '-', date: '25/06' },
  { id: '6', type: 'deposit', label: 'Recarga via Cartão', sub: 'Visa •••• 4231', amount: 'R$ 100,00', sign: '+', date: '24/06' },
  { id: '7', type: 'ride', label: 'Corrida — Univap', sub: 'TechEco', amount: 'R$ 14,90', sign: '-', date: '23/06' },
  { id: '8', type: 'withdrawal', label: 'Transferência Pix', sub: 'Para conta bancária', amount: 'R$ 30,00', sign: '-', date: '22/06' },
];

function QuickAction({ label, onPress }: { label: string; onPress: () => void }) {
  const s = useThemedStyles(createStyles);
  return (
    <TouchableOpacity style={s.quickBtn} onPress={onPress} activeOpacity={0.8}>
      <View style={s.quickDot} />
      <Text style={s.quickLabel}>{label}</Text>
    </TouchableOpacity>
  );
}

export default function WalletScreen() {
  const navigation = useNavigation<any>();
  const { colors } = useTheme();
  const s = createStyles(colors);
  const [balanceVisible, setBalanceVisible] = useState(true);

  const TX_COLOR: Record<TxType, string> = {
    ride: colors.authTextSecondary,
    deposit: colors.success,
    cashback: colors.turquoise,
    withdrawal: colors.warning,
  };

  const TX_DOT: Record<TxType, string> = {
    ride: colors.pinOrigin,
    deposit: colors.success,
    cashback: colors.turquoise,
    withdrawal: colors.warning,
  };

  return (
    <SafeAreaView style={s.container}>
      <View style={s.header}>
        <TouchableOpacity style={s.backBtn} onPress={() => navigation.goBack()}>
          <Text style={s.backText}>‹</Text>
        </TouchableOpacity>
        <Text style={s.headerTitle}>Carteira TechDriver</Text>
        <View style={{ width: 32 }} />
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={s.scroll}>

        {/* Balance card */}
        <View style={s.balanceCard}>
          <View style={s.balanceCardInner}>
            <Text style={s.balanceLabel}>Saldo disponível</Text>
            <TouchableOpacity onPress={() => setBalanceVisible((v) => !v)} activeOpacity={0.7}>
              <Text style={s.balance}>
                {balanceVisible ? 'R$ 127,50' : 'R$ ••••••'}
              </Text>
            </TouchableOpacity>
            <Text style={s.balanceSub}>Toque no saldo para ocultar</Text>
          </View>

          {/* Decorative rings */}
          <View style={s.ring1} pointerEvents="none" />
          <View style={s.ring2} pointerEvents="none" />
        </View>

        {/* Quick actions */}
        <View style={s.quickRow}>
          <QuickAction label="Adicionar" onPress={() => {}} />
          <QuickAction label="Sacar" onPress={() => {}} />
          <QuickAction label="Pix" onPress={() => {}} />
          <QuickAction label="Extrato" onPress={() => {}} />
        </View>

        {/* Promo banner */}
        <View style={s.promoBanner}>
          <View style={s.promoDot} />
          <View style={{ flex: 1 }}>
            <Text style={s.promoTitle}>Ganhe R$ 10,00 de bônus!</Text>
            <Text style={s.promoSub}>Adicione R$ 50,00 ou mais e ganhe cashback.</Text>
          </View>
          <TouchableOpacity style={s.promoBtn} activeOpacity={0.85}>
            <Text style={s.promoBtnText}>Ver oferta</Text>
          </TouchableOpacity>
        </View>

        {/* Transactions */}
        <View style={s.section}>
          <Text style={s.sectionTitle}>Últimas transações</Text>
          <View style={s.txCard}>
            {TRANSACTIONS.map((tx, i) => (
              <View key={tx.id} style={[s.txRow, i < TRANSACTIONS.length - 1 && s.txBorder]}>
                <View style={[s.txDot, { backgroundColor: TX_DOT[tx.type] }]} />
                <View style={s.txBody}>
                  <Text style={s.txLabel} numberOfLines={1}>{tx.label}</Text>
                  <Text style={s.txSub}>{tx.sub} · {tx.date}</Text>
                </View>
                <Text style={[s.txAmount, { color: tx.sign === '+' ? TX_COLOR[tx.type] : colors.authTextSecondary }]}>
                  {tx.sign}{tx.amount}
                </Text>
              </View>
            ))}
          </View>
        </View>

      </ScrollView>
    </SafeAreaView>
  );
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: c.authBg },
    scroll: { paddingBottom: 40 },

    header: {
      flexDirection: 'row', alignItems: 'center',
      paddingHorizontal: 20, paddingVertical: 14,
      borderBottomWidth: 1, borderBottomColor: c.authBorder,
      backgroundColor: c.authSurface,
    },
    backBtn: { padding: 4 },
    backText: { fontSize: 28, color: c.text, lineHeight: 32 },
    headerTitle: { flex: 1, fontSize: 17, fontWeight: '700', color: c.text, textAlign: 'center' },

    balanceCard: {
      margin: 20,
      backgroundColor: c.authSurface,
      borderRadius: 20,
      borderWidth: 1, borderColor: c.turquoise + '30',
      padding: 28,
      overflow: 'hidden',
    },
    balanceCardInner: { position: 'relative', zIndex: 1 },
    balanceLabel: { fontSize: 13, color: c.authTextSecondary, marginBottom: 8 },
    balance: { fontSize: 40, fontWeight: '800', color: c.text, letterSpacing: -1, marginBottom: 6 },
    balanceSub: { fontSize: 11, color: c.authPlaceholder },
    ring1: {
      position: 'absolute', right: -40, top: -40,
      width: 160, height: 160, borderRadius: 80,
      borderWidth: 1.5, borderColor: c.turquoise + '18',
    },
    ring2: {
      position: 'absolute', right: -80, top: -70,
      width: 240, height: 240, borderRadius: 120,
      borderWidth: 1, borderColor: c.turquoise + '10',
    },

    quickRow: { flexDirection: 'row', paddingHorizontal: 20, gap: 10, marginBottom: 20 },
    quickBtn: {
      flex: 1, alignItems: 'center',
      backgroundColor: c.authSurface,
      borderRadius: 14, borderWidth: 1, borderColor: c.authBorder,
      paddingVertical: 14, gap: 6,
    },
    quickDot: { width: 20, height: 20, borderRadius: 10, backgroundColor: c.turquoise + '30', borderWidth: 1.5, borderColor: c.turquoise },
    quickLabel: { fontSize: 11, fontWeight: '600', color: c.text },

    promoBanner: {
      flexDirection: 'row', alignItems: 'center',
      marginHorizontal: 20, marginBottom: 24,
      backgroundColor: c.turquoise + '12',
      borderRadius: 14, borderWidth: 1, borderColor: c.turquoise + '30',
      padding: 14, gap: 12,
    },
    promoDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: c.turquoise, flexShrink: 0 },
    promoTitle: { fontSize: 13, fontWeight: '700', color: c.text, marginBottom: 2 },
    promoSub: { fontSize: 12, color: c.authTextSecondary },
    promoBtn: {
      backgroundColor: c.turquoise, borderRadius: 10,
      paddingHorizontal: 12, paddingVertical: 7, flexShrink: 0,
    },
    promoBtnText: { fontSize: 12, fontWeight: '700', color: c.black },

    section: { paddingHorizontal: 20 },
    sectionTitle: {
      fontSize: 11, fontWeight: '700', color: c.authTextSecondary,
      textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 10,
    },
    txCard: {
      backgroundColor: c.authSurface,
      borderRadius: 14, borderWidth: 1, borderColor: c.authBorder, overflow: 'hidden',
    },
    txRow: { flexDirection: 'row', alignItems: 'center', padding: 14 },
    txBorder: { borderBottomWidth: 1, borderBottomColor: c.authBorder },
    txDot: { width: 8, height: 8, borderRadius: 4, marginRight: 12, flexShrink: 0 },
    txBody: { flex: 1, marginRight: 10 },
    txLabel: { fontSize: 14, color: c.text, fontWeight: '500', marginBottom: 2 },
    txSub: { fontSize: 11, color: c.authPlaceholder },
    txAmount: { fontSize: 14, fontWeight: '700', flexShrink: 0 },
  });
}
