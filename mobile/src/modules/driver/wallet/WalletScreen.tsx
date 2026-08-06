import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useTheme, useThemedStyles, ThemeColors } from '@shared/theme';
import { ScreenBackground } from '@shared/components';
import { Routes } from '@navigation/routes';

type TxType = 'earned' | 'withdrawal' | 'bonus';

const TRANSACTIONS: { id: string; type: TxType; label: string; sub: string; amount: string; sign: '+' | '-'; date: string }[] = [
  { id: '1', type: 'earned', label: 'Corrida concluída', sub: 'Ana Souza · TechConfort', amount: 'R$ 20,25', sign: '+', date: '28/06' },
  { id: '2', type: 'withdrawal', label: 'Saque via Pix', sub: 'Conta Bradesco', amount: 'R$ 300,00', sign: '-', date: '27/06' },
  { id: '3', type: 'earned', label: 'Corrida concluída', sub: 'João Pereira · TechEco', amount: 'R$ 17,01', sign: '+', date: '27/06' },
  { id: '4', type: 'earned', label: 'Corrida concluída', sub: 'Beatriz Nunes · TechConfort', amount: 'R$ 25,20', sign: '+', date: '26/06' },
  { id: '5', type: 'bonus', label: 'Bônus de desempenho', sub: 'Meta semanal atingida', amount: 'R$ 15,00', sign: '+', date: '25/06' },
  { id: '6', type: 'earned', label: 'Corrida concluída', sub: 'Roberto Alves · TechPremium', amount: 'R$ 34,20', sign: '+', date: '25/06' },
  { id: '7', type: 'withdrawal', label: 'Saque via Pix', sub: 'Conta Bradesco', amount: 'R$ 150,00', sign: '-', date: '23/06' },
  { id: '8', type: 'earned', label: 'Corrida concluída', sub: 'Fernanda Costa · TechEco', amount: 'R$ 13,41', sign: '+', date: '22/06' },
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

  const TX_DOT: Record<TxType, string> = {
    earned: colors.success,
    withdrawal: colors.warning,
    bonus: colors.turquoise,
  };

  return (
    <ScreenBackground>
    <SafeAreaView style={s.container}>
      <View style={s.header}>
        <TouchableOpacity style={s.backBtn} onPress={() => navigation.goBack()}>
          <Text style={s.backText}>‹</Text>
        </TouchableOpacity>
        <Text style={s.headerTitle}>Carteira TechDriver</Text>
        <View style={{ width: 32 }} />
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={s.scroll}>

        <View style={s.balanceCard}>
          <View style={s.balanceCardInner}>
            <Text style={s.balanceLabel}>Saldo disponível para saque</Text>
            <TouchableOpacity onPress={() => setBalanceVisible((v) => !v)} activeOpacity={0.7}>
              <Text style={s.balance}>
                {balanceVisible ? 'R$ 842,75' : 'R$ ••••••'}
              </Text>
            </TouchableOpacity>
            <View style={s.pendingRow}>
              <View style={s.pendingDot} />
              <Text style={s.pendingText}>+ R$ 245,20 a receber esta semana</Text>
            </View>
          </View>
          <View style={s.ring1} pointerEvents="none" />
          <View style={s.ring2} pointerEvents="none" />
        </View>

        <View style={s.quickRow}>
          <QuickAction label="Sacar" onPress={() => {}} />
          <QuickAction label="Pix" onPress={() => {}} />
          <QuickAction label="Ganhos" onPress={() => navigation.navigate(Routes.DRIVER_EARNINGS)} />
          <QuickAction label="Extrato" onPress={() => {}} />
        </View>

        <View style={s.weekCard}>
          <Text style={s.weekTitle}>Esta semana</Text>
          <View style={s.weekRow}>
            <View style={s.weekItem}>
              <Text style={s.weekValue}>R$ 245,20</Text>
              <Text style={s.weekLabel}>Ganhos</Text>
            </View>
            <View style={s.weekSep} />
            <View style={s.weekItem}>
              <Text style={s.weekValue}>18</Text>
              <Text style={s.weekLabel}>Corridas</Text>
            </View>
            <View style={s.weekSep} />
            <View style={s.weekItem}>
              <Text style={s.weekValue}>R$ 13,62</Text>
              <Text style={s.weekLabel}>Média/corrida</Text>
            </View>
          </View>
        </View>

        <View style={s.section}>
          <Text style={s.sectionTitle}>Últimas movimentações</Text>
          <View style={s.txCard}>
            {TRANSACTIONS.map((tx, i) => (
              <View key={tx.id} style={[s.txRow, i < TRANSACTIONS.length - 1 && s.txBorder]}>
                <View style={[s.txDot, { backgroundColor: TX_DOT[tx.type] }]} />
                <View style={s.txBody}>
                  <Text style={s.txLabel} numberOfLines={1}>{tx.label}</Text>
                  <Text style={s.txSub}>{tx.sub} · {tx.date}</Text>
                </View>
                <Text style={[s.txAmount, { color: tx.sign === '+' ? TX_DOT[tx.type] : colors.authTextSecondary }]}>
                  {tx.sign}{tx.amount}
                </Text>
              </View>
            ))}
          </View>
        </View>

      </ScrollView>
    </SafeAreaView>
    </ScreenBackground>
  );
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    container: { flex: 1 },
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
      borderRadius: 20, borderWidth: 1, borderColor: c.success + '30',
      padding: 28, overflow: 'hidden',
    },
    balanceCardInner: { position: 'relative', zIndex: 1 },
    balanceLabel: { fontSize: 13, color: c.authTextSecondary, marginBottom: 8 },
    balance: { fontSize: 40, fontWeight: '800', color: c.text, letterSpacing: -1, marginBottom: 10 },
    pendingRow: { flexDirection: 'row', alignItems: 'center' },
    pendingDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: c.success, marginRight: 6 },
    pendingText: { fontSize: 12, color: c.success, fontWeight: '600' },
    ring1: {
      position: 'absolute', right: -40, top: -40,
      width: 160, height: 160, borderRadius: 80,
      borderWidth: 1.5, borderColor: c.success + '18',
    },
    ring2: {
      position: 'absolute', right: -80, top: -70,
      width: 240, height: 240, borderRadius: 120,
      borderWidth: 1, borderColor: c.success + '10',
    },

    quickRow: { flexDirection: 'row', paddingHorizontal: 20, gap: 10, marginBottom: 20 },
    quickBtn: {
      flex: 1, alignItems: 'center',
      backgroundColor: c.authSurface,
      borderRadius: 14, borderWidth: 1, borderColor: c.authBorder,
      paddingVertical: 14, gap: 6,
    },
    quickDot: { width: 20, height: 20, borderRadius: 10, backgroundColor: c.turquoise + '20', borderWidth: 1.5, borderColor: c.turquoise },
    quickLabel: { fontSize: 11, fontWeight: '600', color: c.text },

    weekCard: {
      marginHorizontal: 20, marginBottom: 24,
      backgroundColor: c.authSurface,
      borderRadius: 14, borderWidth: 1, borderColor: c.authBorder, padding: 16,
    },
    weekTitle: { fontSize: 12, fontWeight: '700', color: c.authTextSecondary, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 12 },
    weekRow: { flexDirection: 'row', alignItems: 'center' },
    weekItem: { flex: 1, alignItems: 'center' },
    weekValue: { fontSize: 16, fontWeight: '700', color: c.text, marginBottom: 3 },
    weekLabel: { fontSize: 11, color: c.authPlaceholder },
    weekSep: { width: 1, height: 32, backgroundColor: c.authBorder },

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
