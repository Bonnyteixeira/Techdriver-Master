import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput, ActivityIndicator, Modal, Image, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import * as Clipboard from 'expo-clipboard';
import { useTheme, ThemeColors } from '@shared/theme';
import { walletService } from './wallet.service';
import { WalletTransactionDto, WalletTopupDto } from './wallet.types';

const fmtBRL = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

const TX_LABEL: Record<WalletTransactionDto['type'], string> = {
  CREDITO: 'Recarga', DEBITO: 'Ajuste', SAQUE: 'Saque', ESTORNO: 'Estorno',
  COMISSAO: 'Pagamento de corrida', ROYALTY: 'Royalty', BONUS: 'Bônus',
};
const TX_IS_CREDIT: Record<WalletTransactionDto['type'], boolean> = {
  CREDITO: true, DEBITO: false, SAQUE: false, ESTORNO: true, COMISSAO: false, ROYALTY: false, BONUS: true,
};

export default function WalletScreen() {
  const navigation = useNavigation<any>();
  const { colors } = useTheme();
  const s = createStyles(colors);

  const [balanceVisible, setBalanceVisible] = useState(true);
  const [balance, setBalance] = useState<number | null>(null);
  const [transactions, setTransactions] = useState<WalletTransactionDto[]>([]);
  const [loading, setLoading] = useState(true);

  const [topupModalOpen, setTopupModalOpen] = useState(false);
  const [topupAmount, setTopupAmount] = useState('');
  const [topup, setTopup] = useState<WalletTopupDto | null>(null);
  const [topupLoading, setTopupLoading] = useState(false);
  const [topupChecking, setTopupChecking] = useState(false);

  const load = useCallback(async () => {
    const [w, tx] = await Promise.all([
      walletService.getWallet().catch(() => null),
      walletService.getTransactions().catch(() => null),
    ]);
    if (w) setBalance(Number(w.wallet.balance));
    if (tx) setTransactions(tx.data);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const openTopupModal = () => {
    setTopup(null);
    setTopupAmount('');
    setTopupModalOpen(true);
  };

  const handleGerarRecarga = async () => {
    const amount = Number(topupAmount.replace(',', '.'));
    if (!(amount > 0)) return;
    setTopupLoading(true);
    try {
      const result = await walletService.criarRecargaPix(amount);
      setTopup(result);
    } catch (err: any) {
      Alert.alert('Recarga', err?.response?.data?.message ?? 'Não foi possível gerar a cobrança Pix agora.');
    } finally {
      setTopupLoading(false);
    }
  };

  const handleCopiarPix = async () => {
    if (!topup?.pixPayload) return;
    await Clipboard.setStringAsync(topup.pixPayload);
  };

  // Confirmação de saldo é sempre via webhook do gateway (nunca instantânea
  // no app) — este botão só reconsulta o saldo real, não "finge" que pagou.
  const handleConferirPagamento = async () => {
    setTopupChecking(true);
    const saldoAntes = balance ?? 0;
    const w = await walletService.getWallet().catch(() => null);
    const novoSaldo = w ? Number(w.wallet.balance) : null;
    await load();
    setTopupChecking(false);
    if (novoSaldo != null && novoSaldo > saldoAntes) {
      setTopupModalOpen(false);
      setTopup(null);
    } else {
      Alert.alert('Recarga', 'Pagamento ainda não confirmado. Se você já pagou, aguarde alguns segundos e tente de novo.');
    }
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
                {loading ? '—' : balanceVisible ? fmtBRL(balance ?? 0) : 'R$ ••••••'}
              </Text>
            </TouchableOpacity>
            <Text style={s.balanceSub}>Toque no saldo para ocultar</Text>
          </View>
          <View style={s.ring1} pointerEvents="none" />
          <View style={s.ring2} pointerEvents="none" />
        </View>

        <TouchableOpacity style={s.addBtn} onPress={openTopupModal} activeOpacity={0.85}>
          <Text style={s.addBtnText}>Adicionar saldo via Pix</Text>
        </TouchableOpacity>

        {/* Transactions */}
        <View style={s.section}>
          <Text style={s.sectionTitle}>Últimas transações</Text>
          {loading ? (
            <ActivityIndicator color={colors.turquoise} style={{ marginTop: 20 }} />
          ) : transactions.length === 0 ? (
            <Text style={s.emptyHint}>Nenhuma movimentação ainda.</Text>
          ) : (
            <View style={s.txCard}>
              {transactions.map((tx, i) => (
                <View key={tx.id} style={[s.txRow, i < transactions.length - 1 && s.txBorder]}>
                  <View style={[s.txDot, { backgroundColor: TX_IS_CREDIT[tx.type] ? colors.success : colors.authTextSecondary }]} />
                  <View style={s.txBody}>
                    <Text style={s.txLabel} numberOfLines={1}>{tx.description || TX_LABEL[tx.type]}</Text>
                    <Text style={s.txSub}>{new Date(tx.createdAt).toLocaleDateString('pt-BR')}</Text>
                  </View>
                  <Text style={[s.txAmount, { color: TX_IS_CREDIT[tx.type] ? colors.success : colors.authTextSecondary }]}>
                    {TX_IS_CREDIT[tx.type] ? '+' : '-'}{fmtBRL(Number(tx.amount))}
                  </Text>
                </View>
              ))}
            </View>
          )}
        </View>

      </ScrollView>

      <Modal visible={topupModalOpen} animationType="slide" transparent onRequestClose={() => setTopupModalOpen(false)}>
        <View style={s.modalOverlay}>
          <View style={s.modalCard}>
            <Text style={s.headerTitle}>Adicionar saldo</Text>
            <Text style={[s.balanceSub, { textAlign: 'center', marginBottom: 16 }]}>Saldo atual: {balance != null ? fmtBRL(balance) : '—'}</Text>

            {!topup ? (
              <>
                <TextInput
                  style={s.amountInput}
                  placeholder="Valor a recarregar (ex.: 50,00)"
                  placeholderTextColor={colors.authPlaceholder}
                  value={topupAmount}
                  onChangeText={setTopupAmount}
                  keyboardType="numeric"
                />
                <TouchableOpacity
                  style={[s.addBtn, (!topupAmount.trim() || topupLoading) && s.addBtnDisabled]}
                  onPress={handleGerarRecarga}
                  disabled={!topupAmount.trim() || topupLoading}
                  activeOpacity={0.85}
                >
                  {topupLoading ? <ActivityIndicator color={colors.black} /> : <Text style={s.addBtnText}>Gerar Pix</Text>}
                </TouchableOpacity>
              </>
            ) : (
              <>
                {topup.pixQrCode && (
                  <Image source={{ uri: `data:image/png;base64,${topup.pixQrCode}` }} style={s.pixQr} resizeMode="contain" />
                )}
                <Text style={[s.balanceSub, { textAlign: 'center', marginBottom: 10 }]}>
                  Escaneie o QR Code ou copie o código Pix — o saldo é creditado assim que o pagamento for confirmado.
                </Text>
                <TouchableOpacity style={s.secondaryBtn} onPress={handleCopiarPix} activeOpacity={0.8}>
                  <Text style={s.secondaryBtnText}>Copiar código Pix</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[s.addBtn, { marginTop: 12 }]}
                  onPress={handleConferirPagamento}
                  disabled={topupChecking}
                  activeOpacity={0.85}
                >
                  {topupChecking ? <ActivityIndicator color={colors.black} /> : <Text style={s.addBtnText}>Já paguei, conferir saldo</Text>}
                </TouchableOpacity>
              </>
            )}

            <TouchableOpacity onPress={() => setTopupModalOpen(false)} activeOpacity={0.7} style={{ marginTop: 14, alignItems: 'center' }}>
              <Text style={{ color: colors.authTextSecondary, fontSize: 13, fontWeight: '600' }}>Fechar</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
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

    addBtn: {
      marginHorizontal: 20, marginBottom: 24, backgroundColor: c.turquoise,
      borderRadius: 14, paddingVertical: 15, alignItems: 'center',
    },
    addBtnDisabled: { opacity: 0.4 },
    addBtnText: { fontSize: 15, fontWeight: '700', color: c.black },

    section: { paddingHorizontal: 20 },
    sectionTitle: {
      fontSize: 11, fontWeight: '700', color: c.authTextSecondary,
      textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 10,
    },
    emptyHint: { fontSize: 13, color: c.authTextSecondary, textAlign: 'center', marginTop: 20 },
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

    modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'flex-end' },
    modalCard: {
      backgroundColor: c.authBg, borderTopLeftRadius: 24, borderTopRightRadius: 24,
      padding: 20, paddingBottom: 32, borderWidth: 1, borderColor: c.authBorder,
    },
    amountInput: {
      marginHorizontal: 0, marginBottom: 14, fontSize: 15, color: c.text,
      backgroundColor: c.authSurface, borderRadius: 12, borderWidth: 1, borderColor: c.authBorder,
      paddingHorizontal: 14, paddingVertical: 12,
    },
    secondaryBtn: {
      backgroundColor: c.authSurface, borderRadius: 12, borderWidth: 1, borderColor: c.authBorder,
      paddingVertical: 13, alignItems: 'center',
    },
    secondaryBtnText: { fontSize: 14, fontWeight: '700', color: c.text },
    pixQr: { width: 220, height: 220, alignSelf: 'center', marginBottom: 14, borderRadius: 12 },
  });
}
