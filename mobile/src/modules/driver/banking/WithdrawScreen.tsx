import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, ActivityIndicator, KeyboardAvoidingView, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { KeyRound, CheckCircle2 } from 'lucide-react-native';
import { useTheme, ThemeColors, ThemeMode } from '@shared/theme';
import { ScreenBackground, ScreenHeader, LOGO_SAFE_TOP, Input } from '@shared/components';
import { walletService } from '@modules/driver/services/wallet.service';

const QUICK_AMOUNTS = ['R$ 100', 'R$ 200', 'R$ 300', 'R$ 500'];
// Wallet.balance vem do Postgres como decimal — o driver pg devolve
// NUMERIC como STRING (não faz coerção automática pra number), então
// c.wallet.balance chega como "150.50", não 150.5. Number(v) garante que
// .toFixed nunca quebre, mesmo com o tipo TS "mentindo" que já é number.
const fmt = (v: number) => `R$ ${Number(v).toFixed(2).replace('.', ',')}`;

// Reescrita visual (extrato corporativo — mesmo padrão do Histórico/Carteira):
// sem Card, sem caixa com borda. Lógica real de saque (validação de saldo,
// walletService.solicitarSaque) mantida como já era.
//
// Chave Pix deixou de ser um campo editável aqui: já é coletada na Etapa 05
// do wizard de autocadastro (Motorista.pixKey) — pedir pro motorista digitar
// de novo era redundante. O saque usa a chave já cadastrada; sem chave
// nenhuma (caso raro, cadastro antigo), o saque fica bloqueado com aviso —
// não inventamos uma tela de edição só pra isso aqui.
export default function WithdrawScreen() {
  const navigation = useNavigation<any>();
  const { colors, theme } = useTheme();
  const s = useMemo(() => createStyles(colors, theme), [colors, theme]);
  const textColor = theme === 'gold' ? colors.authText : colors.text;

  const [loading, setLoading] = useState(true);
  const [balance, setBalance] = useState(0);
  const [amount, setAmount] = useState('');
  const [registeredPixKey, setRegisteredPixKey] = useState<string | null>(null);
  const [phase, setPhase] = useState<'form' | 'confirm' | 'submitting' | 'done' | 'error'>('form');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    walletService.getMinhaCarteira()
      .then((c) => {
        setBalance(Number(c.wallet.balance));
        setRegisteredPixKey(c.wallet.pixKey);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const numericAmount = parseFloat(amount.replace(',', '.')) || 0;
  const canWithdraw = numericAmount >= 10 && numericAmount <= balance && !!registeredPixKey;

  const setQuick = (label: string) => {
    setAmount(label.replace('R$ ', '').replace('.', ','));
  };

  const confirmar = async () => {
    setPhase('submitting');
    try {
      await walletService.solicitarSaque(numericAmount);
      setPhase('done');
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message ?? 'Não foi possível solicitar o saque. Tente novamente.');
      setPhase('error');
    }
  };

  if (loading) {
    return (
      <ScreenBackground>
      <SafeAreaView style={[s.container, { alignItems: 'center', justifyContent: 'center' }]}>
        <ActivityIndicator color={colors.turquoise} />
      </SafeAreaView>
      </ScreenBackground>
    );
  }

  if (phase === 'done') {
    return (
      <ScreenBackground>
      <SafeAreaView style={s.container}>
        <View style={s.doneWrap}>
          <View style={s.doneCheck}>
            <CheckCircle2 size={40} color={colors.black} />
          </View>
          <Text style={s.doneTitle}>Saque solicitado!</Text>
          <Text style={s.doneSub}>
            {fmt(numericAmount)} foi enviado para análise.{'\n'}Você será notificado assim que for aprovado e pago via Pix.
          </Text>
          <TouchableOpacity style={s.primaryBtn} onPress={() => navigation.goBack()} activeOpacity={0.85}>
            <Text style={s.primaryBtnText}>Voltar pra Carteira</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
      </ScreenBackground>
    );
  }

  if (phase === 'confirm' || phase === 'submitting' || phase === 'error') {
    return (
      <ScreenBackground>
      <SafeAreaView style={s.container}>
        <ScrollView contentContainerStyle={s.scroll}>
          <ScreenHeader title="Confirmar saque" onBack={() => phase !== 'submitting' && setPhase('form')} />

          <View style={s.confirmHero}>
            <Text style={s.confirmLabel}>Valor do saque</Text>
            <Text style={s.confirmAmount}>{fmt(numericAmount)}</Text>
          </View>

          <Text style={s.sectionLabel}>Destino</Text>
          <View style={s.destRow}>
            <View style={s.destIcon}>
              <KeyRound size={17} color={colors.turquoise} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.destLabel}>Chave Pix</Text>
              <Text style={s.destSub} numberOfLines={1}>{registeredPixKey}</Text>
            </View>
          </View>

          <View style={s.detailWrap}>
            <View style={s.detailRow}>
              <Text style={s.detailKey}>Saldo antes</Text>
              <Text style={s.detailVal}>{fmt(balance)}</Text>
            </View>
            <View style={s.detailRow}>
              <Text style={s.detailKey}>Valor sacado</Text>
              <Text style={[s.detailVal, { color: colors.error }]}>− {fmt(numericAmount)}</Text>
            </View>
            <View style={s.detailRow}>
              <Text style={[s.detailKey, { fontWeight: '700', color: textColor }]}>Saldo após</Text>
              <Text style={[s.detailVal, { fontWeight: '700', color: textColor }]}>{fmt(balance - numericAmount)}</Text>
            </View>
          </View>

          {phase === 'error' && (
            <Text style={s.errorBanner}>{errorMsg}</Text>
          )}

          <View style={s.warningBox}>
            <View style={s.warningDot} />
            <Text style={s.warningText}>
              O saque entra em análise e é pago via Pix após aprovação — acompanhe o status na Carteira.
            </Text>
          </View>

          <TouchableOpacity
            style={[s.primaryBtn, phase === 'submitting' && { opacity: 0.6 }]}
            onPress={confirmar}
            activeOpacity={0.85}
            disabled={phase === 'submitting'}
          >
            {phase === 'submitting' ? <ActivityIndicator color={colors.black} /> : <Text style={s.primaryBtnText}>Confirmar saque</Text>}
          </TouchableOpacity>
        </ScrollView>
      </SafeAreaView>
      </ScreenBackground>
    );
  }

  return (
    <ScreenBackground>
    <SafeAreaView style={s.container}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">
          <ScreenHeader title="Sacar" subtitle={`Disponível: ${fmt(balance)}`} onBack={() => navigation.goBack()} />

          <Text style={s.sectionLabel}>Valor</Text>
          <Input
            dark
            value={amount}
            onChangeText={setAmount}
            placeholder="R$ 0,00"
            keyboardType="decimal-pad"
            style={s.amountInput}
          />
          <Text style={s.hint}>Mínimo: R$ 10,00</Text>

          <View style={s.quickRow}>
            {QUICK_AMOUNTS.map((q) => (
              <TouchableOpacity key={q} style={s.quickBtn} onPress={() => setQuick(q)} activeOpacity={0.8}>
                <Text style={s.quickBtnText}>{q}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={[s.sectionLabel, { marginTop: 28 }]}>Destino</Text>
          {registeredPixKey ? (
            <View style={s.destRow}>
              <View style={s.destIcon}>
                <KeyRound size={17} color={colors.turquoise} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.destLabel}>Chave Pix</Text>
                <Text style={s.destSub} numberOfLines={1}>{registeredPixKey}</Text>
              </View>
            </View>
          ) : (
            <Text style={s.errorBanner}>
              Nenhuma chave Pix cadastrada. Atualize seus dados bancários no cadastro pra poder sacar.
            </Text>
          )}

          <TouchableOpacity
            style={[s.primaryBtn, !canWithdraw && s.primaryBtnDisabled, { marginTop: 32 }]}
            onPress={() => canWithdraw && setPhase('confirm')}
            activeOpacity={0.85}
          >
            <Text style={s.primaryBtnText}>
              {numericAmount > balance ? 'Saldo insuficiente' : 'Continuar'}
            </Text>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
    </ScreenBackground>
  );
}

function createStyles(colors: ThemeColors, theme: ThemeMode) {
  const textColor = theme === 'gold' ? colors.authText : colors.text;
  const accentText = theme === 'gold' ? colors.authText : colors.turquoiseText;
  return StyleSheet.create({
  container: { flex: 1 },
  scroll: { paddingHorizontal: 20, paddingTop: LOGO_SAFE_TOP + 28, paddingBottom: 40 },

  sectionLabel: { fontSize: 12, fontWeight: '700', color: colors.authTextSecondary, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 10 },

  amountInput: { fontSize: 22, fontWeight: '700' },
  hint: { fontSize: 11, color: colors.authPlaceholder, marginTop: 6 },

  quickRow: { flexDirection: 'row', gap: 8, marginTop: 14 },
  quickBtn: {
    flex: 1, paddingVertical: 9, borderRadius: 12,
    backgroundColor: colors.authSurface + 'A8', alignItems: 'center',
  },
  quickBtnText: { fontSize: 13, color: accentText, fontWeight: '600' },

  primaryBtn: {
    backgroundColor: colors.turquoise, borderRadius: 16,
    paddingVertical: 16, alignItems: 'center', marginBottom: 16,
    shadowColor: colors.turquoise, shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.4, shadowRadius: 16, elevation: 6,
  },
  primaryBtnDisabled: { opacity: 0.4 },
  primaryBtnText: { fontSize: 15, fontWeight: '700', color: colors.black },

  confirmHero: { alignItems: 'center', marginTop: 16, marginBottom: 32 },
  confirmLabel: { fontSize: 12, color: colors.authTextSecondary, fontWeight: '600', marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.6 },
  confirmAmount: { fontSize: 36, fontWeight: '800', color: textColor },

  destRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 28 },
  destIcon: {
    width: 44, height: 44, borderRadius: 14,
    backgroundColor: colors.turquoise + '18',
    alignItems: 'center', justifyContent: 'center',
    marginRight: 12, flexShrink: 0,
  },
  destLabel: { fontSize: 15, fontWeight: '700', color: textColor, marginBottom: 2 },
  destSub: { fontSize: 12, color: colors.authPlaceholder },

  detailWrap: { marginBottom: 20 },
  detailRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 7 },
  detailKey: { fontSize: 13, color: colors.authTextSecondary },
  detailVal: { fontSize: 14, color: colors.authTextSecondary, fontWeight: '600' },

  errorBanner: { color: colors.error, fontSize: 13, marginBottom: 16, textAlign: 'center' },

  warningBox: {
    flexDirection: 'row', alignItems: 'flex-start',
    backgroundColor: colors.warning + '12',
    borderRadius: 16,
    padding: 14, marginBottom: 24,
  },
  warningDot: { width: 7, height: 7, borderRadius: 3.5, backgroundColor: colors.warning, marginRight: 9, marginTop: 4, flexShrink: 0 },
  warningText: { flex: 1, fontSize: 12, color: colors.authTextSecondary, lineHeight: 18 },

  doneWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
  doneCheck: {
    width: 84, height: 84, borderRadius: 42,
    backgroundColor: colors.success,
    alignItems: 'center', justifyContent: 'center',
    marginBottom: 24,
    shadowColor: colors.success, shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.45, shadowRadius: 18, elevation: 12,
  },
  doneTitle: { fontSize: 22, fontWeight: '800', color: textColor, marginBottom: 12 },
  doneSub: { fontSize: 14, color: colors.authTextSecondary, textAlign: 'center', lineHeight: 22, marginBottom: 32 },
  });
}
