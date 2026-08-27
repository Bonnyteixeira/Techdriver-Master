import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput, ActivityIndicator, Modal, Image, Alert, Switch,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import * as Clipboard from 'expo-clipboard';
import { useTheme, ThemeColors, ThemeMode } from '@shared/theme';
import { ScreenBackground, ScreenHeader, LOGO_SAFE_TOP } from '@shared/components';
import { walletService } from './wallet.service';
import { WalletBalanceDto, WalletTransactionDto, WalletTopupDto, WalletCouponDto, WalletTransactionType } from './wallet.types';

const fmtBRL = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const fmtData = (iso: string) => new Date(iso).toLocaleDateString('pt-BR');

const TX_LABEL: Record<WalletTransactionType, string> = {
  CREDITO: 'Crédito', DEBITO: 'Uso em corrida', SAQUE: 'Saque', ESTORNO: 'Reembolso',
  COMISSAO: 'Pagamento de corrida', ROYALTY: 'Royalty', BONUS: 'Bônus', CASHBACK: 'Cashback',
};
// Entradas: tudo que aumenta o saldo. Saídas: tudo que consome. CASHBACK e
// BONUS são entradas por natureza (crédito automático), nunca cobrança.
const TX_IS_CREDIT: Record<WalletTransactionType, boolean> = {
  CREDITO: true, DEBITO: false, SAQUE: false, ESTORNO: true, COMISSAO: false, ROYALTY: false, BONUS: true, CASHBACK: true,
};

type Filtro = 'TODOS' | 'ENTRADAS' | 'SAIDAS' | 'CASHBACK' | 'REEMBOLSOS' | 'PROMOCOES';
const FILTROS: { id: Filtro; label: string }[] = [
  { id: 'TODOS', label: 'Todos' },
  { id: 'ENTRADAS', label: 'Entradas' },
  { id: 'SAIDAS', label: 'Saídas' },
  { id: 'CASHBACK', label: 'Cashback' },
  { id: 'REEMBOLSOS', label: 'Reembolsos' },
  { id: 'PROMOCOES', label: 'Promoções' },
];
function passaNoFiltro(tx: WalletTransactionDto, filtro: Filtro): boolean {
  switch (filtro) {
    case 'TODOS': return true;
    case 'ENTRADAS': return TX_IS_CREDIT[tx.type];
    case 'SAIDAS': return !TX_IS_CREDIT[tx.type];
    case 'CASHBACK': return tx.type === 'CASHBACK';
    case 'REEMBOLSOS': return tx.type === 'ESTORNO';
    case 'PROMOCOES': return tx.type === 'BONUS';
    default: return true;
  }
}

const PAGE_SIZE = 20;

export default function WalletScreen() {
  const navigation = useNavigation<any>();
  const { colors, theme } = useTheme();
  const s = createStyles(colors, theme);
  const accentText = theme === 'gold' ? colors.authText : colors.turquoiseText;

  const [balanceVisible, setBalanceVisible] = useState(true);
  const [wallet, setWallet] = useState<WalletBalanceDto | null>(null);
  const [transactions, setTransactions] = useState<WalletTransactionDto[]>([]);
  const [coupons, setCoupons] = useState<WalletCouponDto[]>([]);
  const [txPage, setTxPage] = useState(1);
  const [txTotalPages, setTxTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [failed, setFailed] = useState(false);
  const [filtro, setFiltro] = useState<Filtro>('TODOS');
  const [autoUseSaving, setAutoUseSaving] = useState(false);

  const [topupModalOpen, setTopupModalOpen] = useState(false);
  const [topupAmount, setTopupAmount] = useState('');
  const [topup, setTopup] = useState<WalletTopupDto | null>(null);
  const [topupLoading, setTopupLoading] = useState(false);
  const [topupChecking, setTopupChecking] = useState(false);

  const load = useCallback(async () => {
    try {
      const [w, tx, cp] = await Promise.all([
        walletService.getWallet(),
        walletService.getTransactions(1, PAGE_SIZE),
        walletService.getCoupons().catch(() => []),
      ]);
      setWallet(w);
      setTransactions(tx.data);
      setTxPage(1);
      setTxTotalPages(tx.meta.totalPages);
      setCoupons(cp);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => { load().finally(() => setLoading(false)); }, [load]);

  const handleVerExtratoCompleto = async () => {
    if (loadingMore || txPage >= txTotalPages) return;
    setLoadingMore(true);
    try {
      const proxima = txPage + 1;
      const tx = await walletService.getTransactions(proxima, PAGE_SIZE);
      setTransactions((prev) => [...prev, ...tx.data]);
      setTxPage(proxima);
    } catch {
      // extrato adicional é best-effort — não bloqueia a tela
    } finally {
      setLoadingMore(false);
    }
  };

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
    const saldoAntes = wallet?.wallet.balance ?? 0;
    const w = await walletService.getWallet().catch(() => null);
    await load();
    setTopupChecking(false);
    if (w && w.wallet.balance > saldoAntes) {
      setTopupModalOpen(false);
      setTopup(null);
    } else {
      Alert.alert('Recarga', 'Pagamento ainda não confirmado. Se você já pagou, aguarde alguns segundos e tente de novo.');
    }
  };

  const handleToggleAutoUse = async (ativo: boolean) => {
    if (!wallet) return;
    setAutoUseSaving(true);
    setWallet({ ...wallet, usarCarteiraAutomaticamente: ativo });
    try {
      await walletService.setUsoAutomatico(ativo);
    } catch {
      setWallet((prev) => (prev ? { ...prev, usarCarteiraAutomaticamente: !ativo } : prev));
      Alert.alert('Carteira', 'Não foi possível salvar essa preferência agora. Tente novamente.');
    } finally {
      setAutoUseSaving(false);
    }
  };

  const filtradas = useMemo(() => transactions.filter((tx) => passaNoFiltro(tx, filtro)), [transactions, filtro]);

  // "Bônus Recebidos" é somado a partir do histórico já carregado (mesmo
  // espírito da aproximação de Cashback Disponível/Utilizado — sem um
  // agregado dedicado no backend pra bônus, evita fingir um total vitalício
  // que a tela não tem como garantir sem escanear a tabela inteira).
  const bonusRecebidos = useMemo(
    () => transactions.filter((tx) => tx.type === 'BONUS').reduce((soma, tx) => soma + Number(tx.amount), 0),
    [transactions],
  );
  const creditosDisponiveis = wallet ? Math.max(0, Number(wallet.wallet.balance) - wallet.cashback.disponivel) : 0;

  return (
    <ScreenBackground>
      <SafeAreaView style={s.container}>
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={s.scroll}>
          <ScreenHeader title="Carteira" subtitle="Gerencie seus créditos e benefícios." onBack={() => navigation.goBack()} />

          {loading ? (
            <View style={s.centerBox}><ActivityIndicator color={colors.turquoise} /></View>
          ) : failed || !wallet ? (
            <View style={s.centerBox}>
              <Text style={s.stateTitle}>Não foi possível carregar sua carteira</Text>
              <TouchableOpacity style={s.retryBtn} onPress={() => { setLoading(true); load().finally(() => setLoading(false)); }} activeOpacity={0.85}>
                <Text style={s.retryBtnText}>Tentar novamente</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <>
              {/* Saldo Disponível */}
              <View style={s.balanceCard}>
                <Text style={s.balanceLabel}>Saldo Disponível</Text>
                <TouchableOpacity onPress={() => setBalanceVisible((v) => !v)} activeOpacity={0.7}>
                  <Text style={s.balance}>{balanceVisible ? fmtBRL(Number(wallet.wallet.balance)) : 'R$ ••••••'}</Text>
                </TouchableOpacity>
                <Text style={s.balanceSub}>Toque no saldo para ocultar</Text>
                <TouchableOpacity style={s.addBtn} onPress={openTopupModal} activeOpacity={0.85}>
                  <Text style={s.addBtnText}>Adicionar saldo via Pix</Text>
                </TouchableOpacity>
              </View>

              {/* Resumo financeiro */}
              <View style={s.summaryRow}>
                <View style={s.summaryItem}>
                  <Text style={s.summaryValue}>{fmtBRL(creditosDisponiveis)}</Text>
                  <Text style={s.summaryLabel}>Créditos Disponíveis</Text>
                </View>
                <View style={s.summaryDivider} />
                <View style={s.summaryItem}>
                  <Text style={s.summaryValue}>{fmtBRL(wallet.cashback.acumulado)}</Text>
                  <Text style={s.summaryLabel}>Cashback Acumulado</Text>
                </View>
                <View style={s.summaryDivider} />
                <View style={s.summaryItem}>
                  <Text style={s.summaryValue}>{fmtBRL(bonusRecebidos)}</Text>
                  <Text style={s.summaryLabel}>Bônus Recebidos</Text>
                </View>
              </View>

              {/* Cashback dedicado */}
              <Text style={s.sectionTitle}>Cashback</Text>
              <View style={s.card}>
                <View style={s.row}>
                  <Text style={s.rowLabel}>Acumulado</Text>
                  <Text style={s.rowValue}>{fmtBRL(wallet.cashback.acumulado)}</Text>
                </View>
                <View style={s.row}>
                  <Text style={s.rowLabel}>Utilizado</Text>
                  <Text style={s.rowValue}>{fmtBRL(wallet.cashback.utilizado)}</Text>
                </View>
                <View style={[s.row, s.rowLast]}>
                  <Text style={s.rowLabel}>Disponível</Text>
                  <Text style={[s.rowValue, { color: accentText }]}>{fmtBRL(wallet.cashback.disponivel)}</Text>
                </View>
              </View>

              {/* Cupons Disponíveis */}
              <Text style={s.sectionTitle}>Cupons Disponíveis</Text>
              {coupons.length === 0 ? (
                <Text style={s.emptyHint}>Nenhum cupom disponível no momento.</Text>
              ) : (
                <View style={{ gap: 10, marginBottom: 8 }}>
                  {coupons.map((c) => (
                    <View key={c.id} style={s.couponCard}>
                      <View style={{ flex: 1 }}>
                        <Text style={s.couponCode}>{c.codigo}</Text>
                        {!!c.descricao && <Text style={s.couponDesc} numberOfLines={2}>{c.descricao}</Text>}
                        {!!c.validoAte && <Text style={s.couponValidity}>Válido até {fmtData(c.validoAte)}</Text>}
                      </View>
                      <Text style={s.couponValue}>
                        {c.tipoDesconto === 'PERCENTUAL' ? `${Number(c.valorDesconto)}% OFF` : fmtBRL(Number(c.valorDesconto))}
                      </Text>
                    </View>
                  ))}
                </View>
              )}

              {/* Usar saldo automaticamente */}
              <Text style={s.sectionTitle}>Pagamento de Corridas</Text>
              <View style={[s.card, s.autoUseRow]}>
                <View style={{ flex: 1, marginRight: 12 }}>
                  <Text style={s.rowLabel}>Usar saldo da carteira automaticamente</Text>
                  <Text style={s.autoUseHint}>Quando ativado, o saldo da carteira é consumido antes das demais formas de pagamento na próxima corrida.</Text>
                </View>
                <Switch
                  value={wallet.usarCarteiraAutomaticamente}
                  onValueChange={handleToggleAutoUse}
                  disabled={autoUseSaving}
                  trackColor={{ false: colors.authBorder, true: colors.turquoise + '88' }}
                  thumbColor={wallet.usarCarteiraAutomaticamente ? colors.turquoise : colors.authSurface}
                />
              </View>

              {/* Histórico Financeiro */}
              <Text style={s.sectionTitle}>Histórico Financeiro</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.filterScroll} contentContainerStyle={s.filterScrollContent}>
                {FILTROS.map((f) => (
                  <TouchableOpacity
                    key={f.id}
                    style={[s.filterChip, filtro === f.id && s.filterChipActive]}
                    onPress={() => setFiltro(f.id)}
                    activeOpacity={0.8}
                  >
                    <Text style={[s.filterChipText, filtro === f.id && s.filterChipTextActive]}>{f.label}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>

              {filtradas.length === 0 ? (
                <Text style={s.emptyHint}>Nenhuma movimentação {filtro === 'TODOS' ? 'ainda' : 'nesse filtro'}.</Text>
              ) : (
                <View style={s.txCard}>
                  {filtradas.map((tx, i) => (
                    <View key={tx.id} style={[s.txRow, i < filtradas.length - 1 && s.txBorder]}>
                      <View style={[s.txDot, { backgroundColor: TX_IS_CREDIT[tx.type] ? colors.success : colors.authTextSecondary }]} />
                      <View style={s.txBody}>
                        <Text style={s.txLabel} numberOfLines={1}>{tx.description || TX_LABEL[tx.type]}</Text>
                        <Text style={s.txSub}>{fmtData(tx.createdAt)}</Text>
                      </View>
                      <Text style={[s.txAmount, { color: TX_IS_CREDIT[tx.type] ? colors.success : colors.authTextSecondary }]}>
                        {TX_IS_CREDIT[tx.type] ? '+' : '-'}{fmtBRL(Number(tx.amount))}
                      </Text>
                    </View>
                  ))}
                </View>
              )}

              {txPage < txTotalPages && (
                <TouchableOpacity style={s.secondaryBtn} onPress={handleVerExtratoCompleto} disabled={loadingMore} activeOpacity={0.85}>
                  {loadingMore ? <ActivityIndicator size="small" color={colors.turquoise} /> : <Text style={s.secondaryBtnText}>Ver Extrato Completo</Text>}
                </TouchableOpacity>
              )}
            </>
          )}
        </ScrollView>
      </SafeAreaView>

      <Modal visible={topupModalOpen} animationType="slide" transparent onRequestClose={() => setTopupModalOpen(false)}>
        <View style={s.modalOverlay}>
          <View style={s.modalCard}>
            <Text style={s.modalTitle}>Adicionar saldo</Text>
            <Text style={s.modalSub}>Saldo atual: {wallet ? fmtBRL(Number(wallet.wallet.balance)) : '—'}</Text>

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
                <Text style={s.modalSub}>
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
              <Text style={s.modalClose}>Fechar</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </ScreenBackground>
  );
}

function createStyles(c: ThemeColors, theme: ThemeMode) {
  const textColor = theme === 'gold' ? c.authText : c.text;
  const accentText = theme === 'gold' ? c.authText : c.turquoiseText;
  return StyleSheet.create({
    container: { flex: 1 },
    scroll: { paddingHorizontal: 20, paddingTop: LOGO_SAFE_TOP + 28, paddingBottom: 40 },
    centerBox: { paddingVertical: 60, alignItems: 'center' },
    stateTitle: { fontSize: 15, fontWeight: '700', color: textColor, marginBottom: 16, textAlign: 'center' },
    retryBtn: { backgroundColor: c.turquoise, borderRadius: 12, paddingHorizontal: 20, paddingVertical: 11 },
    retryBtnText: { fontSize: 13, fontWeight: '700', color: c.black },

    balanceCard: {
      backgroundColor: c.authSurface + 'CC', borderRadius: 20, borderWidth: 1, borderColor: c.turquoise + '30',
      padding: 22, marginBottom: 18, alignItems: 'center',
    },
    balanceLabel: { fontSize: 12, color: c.authTextSecondary, marginBottom: 8 },
    balance: { fontSize: 36, fontWeight: '800', color: textColor, letterSpacing: -1, marginBottom: 4 },
    balanceSub: { fontSize: 11, color: c.authPlaceholder, marginBottom: 18 },

    addBtn: { alignSelf: 'stretch', backgroundColor: c.turquoise, borderRadius: 14, paddingVertical: 15, alignItems: 'center' },
    addBtnDisabled: { opacity: 0.4 },
    addBtnText: { fontSize: 15, fontWeight: '700', color: c.black },

    summaryRow: {
      flexDirection: 'row', backgroundColor: c.authSurface + 'A8', borderRadius: 16, borderWidth: 1, borderColor: c.authBorder,
      paddingVertical: 16, marginBottom: 22,
    },
    summaryItem: { flex: 1, alignItems: 'center', paddingHorizontal: 4 },
    summaryDivider: { width: 1, backgroundColor: c.authBorder },
    summaryValue: { fontSize: 14, fontWeight: '800', color: textColor, marginBottom: 4, textAlign: 'center' },
    summaryLabel: { fontSize: 10, color: c.authTextSecondary, textAlign: 'center', lineHeight: 13 },

    sectionTitle: {
      fontSize: 11, fontWeight: '700', color: c.authTextSecondary,
      textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 10, marginTop: 4,
    },
    emptyHint: { fontSize: 13, color: c.authTextSecondary, marginBottom: 20 },

    card: {
      backgroundColor: c.authSurface + 'CC', borderRadius: 16, borderWidth: 1, borderColor: c.authBorder,
      padding: 16, marginBottom: 22,
    },
    row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.authBorder },
    rowLast: { borderBottomWidth: 0 },
    rowLabel: { fontSize: 13.5, color: c.authTextSecondary, flexShrink: 1 },
    rowValue: { fontSize: 14, fontWeight: '700', color: textColor },

    couponCard: {
      flexDirection: 'row', alignItems: 'center',
      backgroundColor: c.authSurface + 'CC', borderRadius: 14, borderWidth: 1, borderColor: c.authBorder, padding: 14,
    },
    couponCode: { fontSize: 14, fontWeight: '800', color: accentText, letterSpacing: 1 },
    couponDesc: { fontSize: 12, color: textColor, marginTop: 3 },
    couponValidity: { fontSize: 11, color: c.authPlaceholder, marginTop: 4 },
    couponValue: { fontSize: 13, fontWeight: '700', color: textColor, marginLeft: 10 },

    autoUseRow: { flexDirection: 'row', alignItems: 'center' },
    autoUseHint: { fontSize: 11.5, color: c.authPlaceholder, marginTop: 4, lineHeight: 16 },

    filterScroll: { marginBottom: 14 },
    filterScrollContent: { gap: 8, paddingRight: 8 },
    filterChip: {
      paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999,
      backgroundColor: c.authSurface + 'CC', borderWidth: 1, borderColor: c.authBorder, marginRight: 8,
    },
    filterChipActive: { backgroundColor: c.turquoise, borderColor: c.turquoise },
    filterChipText: { fontSize: 12, fontWeight: '700', color: c.authTextSecondary },
    filterChipTextActive: { color: c.black },

    txCard: {
      backgroundColor: c.authSurface + 'CC', borderRadius: 16, borderWidth: 1, borderColor: c.authBorder, overflow: 'hidden', marginBottom: 14,
    },
    txRow: { flexDirection: 'row', alignItems: 'center', padding: 14 },
    txBorder: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.authBorder },
    txDot: { width: 8, height: 8, borderRadius: 4, marginRight: 12, flexShrink: 0 },
    txBody: { flex: 1, marginRight: 10 },
    txLabel: { fontSize: 14, color: textColor, fontWeight: '500', marginBottom: 2 },
    txSub: { fontSize: 11, color: c.authPlaceholder },
    txAmount: { fontSize: 14, fontWeight: '700', flexShrink: 0 },

    secondaryBtn: {
      backgroundColor: c.authSurface + 'CC', borderRadius: 12, borderWidth: 1, borderColor: c.authBorder,
      paddingVertical: 13, alignItems: 'center',
    },
    secondaryBtnText: { fontSize: 14, fontWeight: '700', color: textColor },

    modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'flex-end' },
    modalCard: {
      backgroundColor: c.authBg, borderTopLeftRadius: 24, borderTopRightRadius: 24,
      padding: 20, paddingBottom: 32, borderWidth: 1, borderColor: c.authBorder,
    },
    modalTitle: { fontSize: 17, fontWeight: '800', color: textColor, textAlign: 'center', marginBottom: 6 },
    modalSub: { fontSize: 12, color: c.authTextSecondary, textAlign: 'center', marginBottom: 16, lineHeight: 18 },
    modalClose: { color: c.authTextSecondary, fontSize: 13, fontWeight: '600' },
    amountInput: {
      marginBottom: 14, fontSize: 15, color: textColor,
      backgroundColor: c.authSurface, borderRadius: 12, borderWidth: 1, borderColor: c.authBorder,
      paddingHorizontal: 14, paddingVertical: 12,
    },
    pixQr: { width: 220, height: 220, alignSelf: 'center', marginBottom: 14, borderRadius: 12 },
  });
}
