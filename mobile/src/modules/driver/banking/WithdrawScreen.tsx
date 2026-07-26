import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, TextInput, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useTheme, useThemedStyles, ThemeColors } from '@shared/theme';
import DevNavBar from '@shared/components/DevNavBar/DevNavBar';
import { Routes } from '@navigation/routes';

const BALANCE = 842.75;

const ACCOUNTS = [
  { id: '1', type: 'pix' as const,  label: 'Pix — CPF',  sub: '•••.•••.•••-80' },
  { id: '2', type: 'bank' as const, label: 'Bradesco',    sub: 'Ag 1234-5 · CC ••••••-0' },
];

const QUICK_AMOUNTS = ['R$ 100', 'R$ 200', 'R$ 300', 'R$ 500'];

const TYPE_LABEL = { pix: 'Chave Pix', bank: 'Conta TED' };

export default function WithdrawScreen() {
  const navigation = useNavigation<any>();
  const { colors } = useTheme();
  const s = useThemedStyles(createStyles);
  const TYPE_COLOR = { pix: colors.turquoise, bank: colors.pinOrigin };
  const [amount, setAmount] = useState('');
  const [selectedAccount, setSelectedAccount] = useState('1');
  const [phase, setPhase] = useState<'form' | 'confirm' | 'done'>('form');

  const numericAmount = parseFloat(amount.replace(',', '.')) || 0;
  const canWithdraw = numericAmount >= 10 && numericAmount <= BALANCE;
  const account = ACCOUNTS.find((a) => a.id === selectedAccount)!;

  const setQuick = (label: string) => {
    setAmount(label.replace('R$ ', '').replace('.', ','));
  };

  if (phase === 'done') {
    return (
      <SafeAreaView style={s.container}>
        <View style={s.header}>
          <TouchableOpacity style={s.backBtn} onPress={() => navigation.goBack()}>
            <Text style={s.backText}>‹</Text>
          </TouchableOpacity>
          <Text style={s.headerTitle}>Saque</Text>
          <View style={{ width: 32 }} />
        </View>
        <View style={s.doneWrap}>
          <View style={s.doneCheck}>
            <Text style={s.doneCheckText}>✓</Text>
          </View>
          <Text style={s.doneTitle}>Saque solicitado!</Text>
          <Text style={s.doneSub}>
            R$ {numericAmount.toFixed(2).replace('.', ',')} será transferido para{'\n'}
            {account.label} em até 1 dia útil.
          </Text>
          <TouchableOpacity
            style={s.doneBtn}
            onPress={() => navigation.goBack()}
            activeOpacity={0.85}
          >
            <Text style={s.doneBtnText}>Voltar</Text>
          </TouchableOpacity>
        </View>
        <DevNavBar
          label="Saque"
          onPrev={() => navigation.navigate(Routes.DRIVER_BANKING)}
          onNext={() => navigation.navigate(Routes.DRIVER_BANKING)}
        />
      </SafeAreaView>
    );
  }

  if (phase === 'confirm') {
    return (
      <SafeAreaView style={s.container}>
        <View style={s.header}>
          <TouchableOpacity style={s.backBtn} onPress={() => setPhase('form')}>
            <Text style={s.backText}>‹</Text>
          </TouchableOpacity>
          <Text style={s.headerTitle}>Confirmar saque</Text>
          <View style={{ width: 32 }} />
        </View>
        <ScrollView contentContainerStyle={s.scroll}>
          <View style={s.confirmCard}>
            <Text style={s.confirmLabel}>Valor do saque</Text>
            <Text style={s.confirmAmount}>R$ {numericAmount.toFixed(2).replace('.', ',')}</Text>
          </View>

          <View style={s.section}>
            <Text style={s.sectionTitle}>Destino</Text>
            <View style={s.destCard}>
              <View style={[s.destIcon, { backgroundColor: TYPE_COLOR[account.type] + '20', borderColor: TYPE_COLOR[account.type] + '40' }]}>
                <View style={[s.destIconDot, { backgroundColor: TYPE_COLOR[account.type] }]} />
              </View>
              <View>
                <Text style={s.destLabel}>{account.label}</Text>
                <Text style={s.destSub}>{account.sub}</Text>
                <Text style={[s.destType, { color: TYPE_COLOR[account.type] }]}>{TYPE_LABEL[account.type]}</Text>
              </View>
            </View>
          </View>

          <View style={s.section}>
            <View style={s.detailCard}>
              <View style={s.detailRow}>
                <Text style={s.detailKey}>Saldo antes</Text>
                <Text style={s.detailVal}>R$ {BALANCE.toFixed(2).replace('.', ',')}</Text>
              </View>
              <View style={[s.detailRow, s.detailBorder]}>
                <Text style={s.detailKey}>Valor sacado</Text>
                <Text style={[s.detailVal, { color: colors.error }]}>− R$ {numericAmount.toFixed(2).replace('.', ',')}</Text>
              </View>
              <View style={s.detailRow}>
                <Text style={[s.detailKey, { fontWeight: '700', color: colors.text }]}>Saldo após</Text>
                <Text style={[s.detailVal, { fontWeight: '700', color: colors.text }]}>
                  R$ {(BALANCE - numericAmount).toFixed(2).replace('.', ',')}
                </Text>
              </View>
            </View>
          </View>

          <View style={[s.section, { marginBottom: 40 }]}>
            <View style={s.warningBox}>
              <View style={s.warningDot} />
              <Text style={s.warningText}>
                Após confirmar, o saque não pode ser cancelado. Verifique os dados antes de prosseguir.
              </Text>
            </View>
            <TouchableOpacity
              style={s.confirmBtn}
              onPress={() => setPhase('done')}
              activeOpacity={0.85}
            >
              <Text style={s.confirmBtnText}>Confirmar saque</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
        <DevNavBar
          label="Saque"
          onPrev={() => navigation.navigate(Routes.DRIVER_BANKING)}
          onNext={() => navigation.navigate(Routes.DRIVER_BANKING)}
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={s.container}>
      <View style={s.header}>
        <TouchableOpacity style={s.backBtn} onPress={() => navigation.goBack()}>
          <Text style={s.backText}>‹</Text>
        </TouchableOpacity>
        <Text style={s.headerTitle}>Sacar</Text>
        <View style={{ width: 32 }} />
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={s.scroll}>

        {/* Balance */}
        <View style={s.balanceRow}>
          <Text style={s.balanceLabel}>Disponível para saque</Text>
          <Text style={s.balanceValue}>R$ {BALANCE.toFixed(2).replace('.', ',')}</Text>
        </View>

        {/* Amount input */}
        <View style={s.section}>
          <Text style={s.sectionTitle}>Valor</Text>
          <View style={s.amountWrap}>
            <Text style={s.amountPrefix}>R$</Text>
            <TextInput
              style={s.amountInput}
              value={amount}
              onChangeText={setAmount}
              placeholder="0,00"
              placeholderTextColor={colors.authPlaceholder}
              keyboardType="decimal-pad"
            />
          </View>
          <Text style={s.amountHint}>Mínimo: R$ 10,00</Text>

          <View style={s.quickRow}>
            {QUICK_AMOUNTS.map((q) => (
              <TouchableOpacity
                key={q}
                style={s.quickBtn}
                onPress={() => setQuick(q)}
                activeOpacity={0.8}
              >
                <Text style={s.quickBtnText}>{q}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Account selector */}
        <View style={s.section}>
          <Text style={s.sectionTitle}>Para qual conta?</Text>
          <View style={s.accountsCard}>
            {ACCOUNTS.map((a, i) => (
              <TouchableOpacity
                key={a.id}
                style={[s.accountRow, i < ACCOUNTS.length - 1 && s.accountBorder]}
                onPress={() => setSelectedAccount(a.id)}
                activeOpacity={0.8}
              >
                <View style={[s.accountIcon, { backgroundColor: TYPE_COLOR[a.type] + '20', borderColor: TYPE_COLOR[a.type] + '40' }]}>
                  <View style={[s.accountIconDot, { backgroundColor: TYPE_COLOR[a.type] }]} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={s.accountLabel}>{a.label}</Text>
                  <Text style={s.accountSub}>{a.sub}</Text>
                </View>
                <View style={[s.radioOuter, selectedAccount === a.id && s.radioOuterActive]}>
                  {selectedAccount === a.id && <View style={s.radioInner} />}
                </View>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* CTA */}
        <View style={[s.section, { marginBottom: 40 }]}>
          <TouchableOpacity
            style={[s.withdrawBtn, !canWithdraw && s.withdrawBtnDisabled]}
            onPress={() => canWithdraw && setPhase('confirm')}
            activeOpacity={0.85}
          >
            <Text style={s.withdrawBtnText}>
              {numericAmount > BALANCE ? 'Saldo insuficiente' : 'Continuar'}
            </Text>
          </TouchableOpacity>
        </View>

      </ScrollView>
      <DevNavBar
        label="Saque"
        onPrev={() => navigation.navigate(Routes.DRIVER_BANKING)}
        onNext={() => navigation.navigate(Routes.DRIVER_BANKING)}
      />
    </SafeAreaView>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.authBg },
  scroll: { paddingBottom: 16 },

  header: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 20, paddingVertical: 14,
    borderBottomWidth: 1, borderBottomColor: colors.authBorder,
    backgroundColor: colors.authSurface,
  },
  backBtn: { padding: 4 },
  backText: { fontSize: 28, color: colors.text, lineHeight: 32 },
  headerTitle: { flex: 1, fontSize: 17, fontWeight: '700', color: colors.text, textAlign: 'center' },

  balanceRow: {
    alignItems: 'center',
    paddingVertical: 24, paddingHorizontal: 20,
    borderBottomWidth: 1, borderBottomColor: colors.authBorder,
  },
  balanceLabel: { fontSize: 12, color: colors.authTextSecondary, fontWeight: '600', marginBottom: 6, textTransform: 'uppercase', letterSpacing: 0.6 },
  balanceValue: { fontSize: 28, fontWeight: '800', color: colors.text },

  section: { paddingHorizontal: 20, paddingTop: 24 },
  sectionTitle: {
    fontSize: 11, fontWeight: '700', color: colors.authTextSecondary,
    textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 12,
  },

  amountWrap: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: colors.authSurface,
    borderRadius: 14, borderWidth: 1, borderColor: colors.authBorder,
    paddingHorizontal: 16,
  },
  amountPrefix: { fontSize: 20, fontWeight: '700', color: colors.authTextSecondary, marginRight: 8 },
  amountInput: { flex: 1, height: 56, fontSize: 24, fontWeight: '700', color: colors.text },
  amountHint: { fontSize: 11, color: colors.authPlaceholder, marginTop: 6 },

  quickRow: { flexDirection: 'row', gap: 8, marginTop: 14 },
  quickBtn: {
    flex: 1, paddingVertical: 9, borderRadius: 10,
    borderWidth: 1, borderColor: colors.authBorder,
    backgroundColor: colors.authSurface, alignItems: 'center',
  },
  quickBtnText: { fontSize: 13, color: colors.turquoise, fontWeight: '600' },

  accountsCard: {
    backgroundColor: colors.authSurface,
    borderRadius: 14, borderWidth: 1, borderColor: colors.authBorder, overflow: 'hidden',
  },
  accountRow: { flexDirection: 'row', alignItems: 'center', padding: 14 },
  accountBorder: { borderBottomWidth: 1, borderBottomColor: colors.authBorder },
  accountIcon: {
    width: 40, height: 40, borderRadius: 12,
    borderWidth: 1, alignItems: 'center', justifyContent: 'center',
    marginRight: 12, flexShrink: 0,
  },
  accountIconDot: { width: 14, height: 14, borderRadius: 7 },
  accountLabel: { fontSize: 14, fontWeight: '600', color: colors.text, marginBottom: 2 },
  accountSub: { fontSize: 12, color: colors.authPlaceholder },
  radioOuter: {
    width: 20, height: 20, borderRadius: 10,
    borderWidth: 2, borderColor: colors.authBorder,
    alignItems: 'center', justifyContent: 'center',
  },
  radioOuterActive: { borderColor: colors.turquoise },
  radioInner: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.turquoise },

  withdrawBtn: {
    backgroundColor: colors.success, borderRadius: 14,
    paddingVertical: 15, alignItems: 'center',
  },
  withdrawBtnDisabled: { opacity: 0.4 },
  withdrawBtnText: { fontSize: 15, fontWeight: '700', color: colors.text },

  // Confirm phase
  confirmCard: {
    margin: 20, marginBottom: 0,
    backgroundColor: colors.authSurface,
    borderRadius: 18, borderWidth: 1, borderColor: colors.authBorder,
    padding: 28, alignItems: 'center',
  },
  confirmLabel: { fontSize: 12, color: colors.authTextSecondary, fontWeight: '600', marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.6 },
  confirmAmount: { fontSize: 36, fontWeight: '800', color: colors.text },

  destCard: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: colors.authSurface,
    borderRadius: 14, borderWidth: 1, borderColor: colors.authBorder,
    padding: 14,
  },
  destIcon: {
    width: 44, height: 44, borderRadius: 12,
    borderWidth: 1, alignItems: 'center', justifyContent: 'center',
    marginRight: 12, flexShrink: 0,
  },
  destIconDot: { width: 16, height: 16, borderRadius: 8 },
  destLabel: { fontSize: 15, fontWeight: '700', color: colors.text, marginBottom: 2 },
  destSub: { fontSize: 12, color: colors.authPlaceholder, marginBottom: 3 },
  destType: { fontSize: 11, fontWeight: '700' },

  detailCard: {
    backgroundColor: colors.authSurface,
    borderRadius: 14, borderWidth: 1, borderColor: colors.authBorder, overflow: 'hidden',
  },
  detailRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 14 },
  detailBorder: { borderTopWidth: 1, borderTopColor: colors.authBorder, borderBottomWidth: 1, borderBottomColor: colors.authBorder },
  detailKey: { fontSize: 13, color: colors.authTextSecondary },
  detailVal: { fontSize: 14, color: colors.authTextSecondary, fontWeight: '600' },

  warningBox: {
    flexDirection: 'row', alignItems: 'flex-start',
    backgroundColor: colors.warning + '10',
    borderRadius: 12, borderWidth: 1, borderColor: colors.warning + '25',
    padding: 12, marginBottom: 16,
  },
  warningDot: { width: 7, height: 7, borderRadius: 3.5, backgroundColor: colors.warning, marginRight: 9, marginTop: 4, flexShrink: 0 },
  warningText: { flex: 1, fontSize: 12, color: colors.authTextSecondary, lineHeight: 18 },

  confirmBtn: {
    backgroundColor: colors.success, borderRadius: 14,
    paddingVertical: 15, alignItems: 'center',
  },
  confirmBtnText: { fontSize: 15, fontWeight: '700', color: colors.text },

  // Done phase
  doneWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
  doneCheck: {
    width: 80, height: 80, borderRadius: 40,
    backgroundColor: colors.success,
    alignItems: 'center', justifyContent: 'center',
    marginBottom: 24,
    shadowColor: colors.success, shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.45, shadowRadius: 16, elevation: 12,
  },
  doneCheckText: { fontSize: 36, color: colors.text, fontWeight: '900' },
  doneTitle: { fontSize: 22, fontWeight: '800', color: colors.text, marginBottom: 12 },
  doneSub: { fontSize: 14, color: colors.authTextSecondary, textAlign: 'center', lineHeight: 22, marginBottom: 32 },
  doneBtn: {
    backgroundColor: colors.authSurface,
    borderRadius: 14, borderWidth: 1, borderColor: colors.authBorder,
    paddingVertical: 13, paddingHorizontal: 40,
  },
  doneBtnText: { fontSize: 15, fontWeight: '700', color: colors.text },
  });
}
