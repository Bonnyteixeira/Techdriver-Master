import React, { useMemo } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useTheme, ThemeColors } from '@shared/theme';
import { ScreenBackground } from '@shared/components';
import { Routes } from '@navigation/routes';

const ACCOUNTS = [
  { id: '1', type: 'pix' as const,  label: 'Pix — CPF',  sub: '•••.•••.•••-80', isDefault: true  },
  { id: '2', type: 'bank' as const, label: 'Bradesco',    sub: 'Ag 1234-5 · CC ••••••-0', isDefault: false },
];

const HISTORY = [
  { id: '1', amount: 'R$ 300,00', method: 'Bradesco', date: '24 jun',  status: 'done'    },
  { id: '2', amount: 'R$ 150,00', method: 'Pix CPF',  date: '18 jun',  status: 'done'    },
  { id: '3', amount: 'R$ 500,00', method: 'Bradesco', date: '10 jun',  status: 'done'    },
  { id: '4', amount: 'R$ 200,00', method: 'Pix CPF',  date: '02 jun',  status: 'pending' },
];

const TYPE_LABEL = { pix: 'Chave Pix', bank: 'Conta bancária' };
const STATUS_LABEL = { done: 'Concluído', pending: 'Em processamento' };

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    container: { flex: 1 },
    scroll: { paddingBottom: 16 },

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
      margin: 20, marginBottom: 0,
      backgroundColor: c.authSurface,
      borderRadius: 18, borderWidth: 1, borderColor: c.authBorder,
      padding: 24, alignItems: 'center', overflow: 'hidden',
    },
    balanceRing1: {
      position: 'absolute', width: 160, height: 160, borderRadius: 80,
      borderWidth: 1, borderColor: c.success + '20',
      top: -60, right: -40,
    },
    balanceRing2: {
      position: 'absolute', width: 100, height: 100, borderRadius: 50,
      borderWidth: 1, borderColor: c.success + '15',
      bottom: -30, left: -20,
    },
    balanceLabel: { fontSize: 12, color: c.authTextSecondary, fontWeight: '600', marginBottom: 6, textTransform: 'uppercase', letterSpacing: 0.6 },
    balanceValue: { fontSize: 36, fontWeight: '800', color: c.text, marginBottom: 20 },
    withdrawBtn: {
      backgroundColor: c.success, borderRadius: 14,
      paddingVertical: 12, paddingHorizontal: 36,
    },
    withdrawBtnText: { fontSize: 15, fontWeight: '700', color: c.text },

    infoBanner: {
      flexDirection: 'row', alignItems: 'flex-start',
      margin: 20, marginBottom: 0,
      backgroundColor: c.turquoise + '10',
      borderRadius: 12, borderWidth: 1, borderColor: c.turquoise + '25',
      padding: 12,
    },
    infoDot: { width: 7, height: 7, borderRadius: 3.5, backgroundColor: c.turquoise, marginRight: 9, marginTop: 4, flexShrink: 0 },
    infoText: { flex: 1, fontSize: 12, color: c.authTextSecondary, lineHeight: 18 },

    section: { paddingHorizontal: 20, paddingTop: 24 },
    sectionTitle: {
      fontSize: 11, fontWeight: '700', color: c.authTextSecondary,
      textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 12,
    },

    accountsCard: {
      backgroundColor: c.authSurface,
      borderRadius: 14, borderWidth: 1, borderColor: c.authBorder, overflow: 'hidden',
    },
    accountRow: { flexDirection: 'row', alignItems: 'center', padding: 14 },
    accountBorder: { borderBottomWidth: 1, borderBottomColor: c.authBorder },
    accountIcon: {
      width: 40, height: 40, borderRadius: 12,
      borderWidth: 1, alignItems: 'center', justifyContent: 'center',
      marginRight: 12, flexShrink: 0,
    },
    accountIconDot: { width: 14, height: 14, borderRadius: 7 },
    accountTitleRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 2 },
    accountLabel: { fontSize: 14, fontWeight: '600', color: c.text, flex: 1 },
    defaultBadge: {
      backgroundColor: c.turquoise + '20', borderRadius: 8,
      paddingHorizontal: 7, paddingVertical: 2,
      borderWidth: 1, borderColor: c.turquoise + '40', marginLeft: 6,
    },
    defaultBadgeText: { fontSize: 10, fontWeight: '700', color: c.turquoise },
    accountSub: { fontSize: 12, color: c.authPlaceholder, marginBottom: 2 },
    accountType: { fontSize: 11, fontWeight: '700' },
    accountChevron: { fontSize: 20, color: c.authTextSecondary, lineHeight: 24, marginLeft: 8 },

    addCard: {
      backgroundColor: c.authSurface,
      borderRadius: 14, borderWidth: 1, borderColor: c.authBorder, overflow: 'hidden',
    },
    addRow: { flexDirection: 'row', alignItems: 'center', padding: 14 },
    addDivider: { height: 1, backgroundColor: c.authBorder, marginHorizontal: 14 },
    addIcon: {
      width: 36, height: 36, borderRadius: 10,
      borderWidth: 1, alignItems: 'center', justifyContent: 'center',
      marginRight: 12, gap: 4, flexShrink: 0,
    },
    addIconDot: { width: 14, height: 14, borderRadius: 7 },
    addIconBar: { width: 14, height: 2, borderRadius: 1, backgroundColor: c.pinOrigin },
    addLabel: { fontSize: 14, fontWeight: '600', color: c.text, marginBottom: 2 },
    addSub: { fontSize: 12, color: c.authPlaceholder },
    addChevron: { fontSize: 20, color: c.authTextSecondary, lineHeight: 24 },

    historyCard: {
      backgroundColor: c.authSurface,
      borderRadius: 14, borderWidth: 1, borderColor: c.authBorder, overflow: 'hidden',
    },
    historyRow: { flexDirection: 'row', alignItems: 'center', padding: 14 },
    historyBorder: { borderBottomWidth: 1, borderBottomColor: c.authBorder },
    historyDot: { width: 8, height: 8, borderRadius: 4, marginRight: 12, flexShrink: 0 },
    historyAmount: { fontSize: 14, fontWeight: '700', color: c.text, marginBottom: 2 },
    historySub: { fontSize: 12, color: c.authPlaceholder },
    statusPill: {
      borderWidth: 1, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3,
    },
    statusText: { fontSize: 10, fontWeight: '700' },
  });
}

export default function BankingScreen() {
  const navigation = useNavigation<any>();
  const { colors } = useTheme();
  const s = useMemo(() => createStyles(colors), [colors]);

  const TYPE_COLOR = { pix: colors.turquoise, bank: colors.pinOrigin };
  const STATUS_COLOR = { done: colors.success, pending: colors.warning };

  return (
    <ScreenBackground>
    <SafeAreaView style={s.container}>
      <View style={s.header}>
        <TouchableOpacity style={s.backBtn} onPress={() => navigation.goBack()}>
          <Text style={s.backText}>‹</Text>
        </TouchableOpacity>
        <Text style={s.headerTitle}>Informações Bancárias</Text>
        <View style={{ width: 32 }} />
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={s.scroll}>

        {/* Balance card */}
        <View style={s.balanceCard}>
          <View style={s.balanceRing1} />
          <View style={s.balanceRing2} />
          <Text style={s.balanceLabel}>Disponível para saque</Text>
          <Text style={s.balanceValue}>R$ 842,75</Text>
          <TouchableOpacity
            style={s.withdrawBtn}
            onPress={() => navigation.navigate(Routes.DRIVER_WITHDRAW)}
            activeOpacity={0.85}
          >
            <Text style={s.withdrawBtnText}>Sacar agora</Text>
          </TouchableOpacity>
        </View>

        {/* Info banner */}
        <View style={s.infoBanner}>
          <View style={s.infoDot} />
          <Text style={s.infoText}>
            Saques são processados em até 1 dia útil. Disponível de segunda a sexta, exceto feriados.
          </Text>
        </View>

        {/* Registered accounts */}
        <View style={s.section}>
          <Text style={s.sectionTitle}>Contas cadastradas</Text>
          <View style={s.accountsCard}>
            {ACCOUNTS.map((a, i) => (
              <View key={a.id} style={[s.accountRow, i < ACCOUNTS.length - 1 && s.accountBorder]}>
                <View style={[s.accountIcon, { backgroundColor: TYPE_COLOR[a.type] + '20', borderColor: TYPE_COLOR[a.type] + '40' }]}>
                  <View style={[s.accountIconDot, { backgroundColor: TYPE_COLOR[a.type] }]} />
                </View>
                <View style={{ flex: 1 }}>
                  <View style={s.accountTitleRow}>
                    <Text style={s.accountLabel}>{a.label}</Text>
                    {a.isDefault && (
                      <View style={s.defaultBadge}>
                        <Text style={s.defaultBadgeText}>Padrão</Text>
                      </View>
                    )}
                  </View>
                  <Text style={s.accountSub}>{a.sub}</Text>
                  <Text style={[s.accountType, { color: TYPE_COLOR[a.type] }]}>{TYPE_LABEL[a.type]}</Text>
                </View>
                <Text style={s.accountChevron}>›</Text>
              </View>
            ))}
          </View>
        </View>

        {/* Add accounts */}
        <View style={s.section}>
          <Text style={s.sectionTitle}>Adicionar conta</Text>
          <View style={s.addCard}>
            <TouchableOpacity
              style={s.addRow}
              onPress={() => navigation.navigate(Routes.DRIVER_PIX)}
              activeOpacity={0.8}
            >
              <View style={[s.addIcon, { borderColor: colors.turquoise + '40' }]}>
                <View style={[s.addIconDot, { backgroundColor: colors.turquoise }]} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.addLabel}>Adicionar chave Pix</Text>
                <Text style={s.addSub}>CPF, e-mail, telefone ou aleatória</Text>
              </View>
              <Text style={s.addChevron}>›</Text>
            </TouchableOpacity>
            <View style={s.addDivider} />
            <TouchableOpacity
              style={s.addRow}
              onPress={() => navigation.navigate(Routes.DRIVER_BANK_ACCOUNT)}
              activeOpacity={0.8}
            >
              <View style={[s.addIcon, { borderColor: colors.pinOrigin + '40' }]}>
                <View style={s.addIconBar} />
                <View style={[s.addIconBar, { width: 8 }]} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.addLabel}>Adicionar conta bancária</Text>
                <Text style={s.addSub}>TED — qualquer banco</Text>
              </View>
              <Text style={s.addChevron}>›</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Withdrawal history */}
        <View style={[s.section, { marginBottom: 40 }]}>
          <Text style={s.sectionTitle}>Histórico de saques</Text>
          <View style={s.historyCard}>
            {HISTORY.map((h, i) => (
              <View key={h.id} style={[s.historyRow, i < HISTORY.length - 1 && s.historyBorder]}>
                <View style={[s.historyDot, { backgroundColor: STATUS_COLOR[h.status as keyof typeof STATUS_COLOR] }]} />
                <View style={{ flex: 1 }}>
                  <Text style={s.historyAmount}>{h.amount}</Text>
                  <Text style={s.historySub}>{h.method} · {h.date}</Text>
                </View>
                <View style={[s.statusPill, { borderColor: STATUS_COLOR[h.status as keyof typeof STATUS_COLOR] + '40' }]}>
                  <Text style={[s.statusText, { color: STATUS_COLOR[h.status as keyof typeof STATUS_COLOR] }]}>
                    {STATUS_LABEL[h.status as keyof typeof STATUS_LABEL]}
                  </Text>
                </View>
              </View>
            ))}
          </View>
        </View>

      </ScrollView>
    </SafeAreaView>
    </ScreenBackground>
  );
}
