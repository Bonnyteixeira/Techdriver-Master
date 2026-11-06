import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, FlatList, ActivityIndicator, RefreshControl, ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import {
  ArrowDownToLine, Send, ReceiptText, TrendingUp, Wallet as WalletIconGanhos,
  BarChart3, Car, Clock, RefreshCw, Percent, Inbox, EyeOff, Eye,
} from 'lucide-react-native';
import { useTheme, ThemeColors, ThemeMode } from '@shared/theme';
import { ScreenBackground, ScreenHeader, LOGO_SAFE_TOP, PeriodPickerModal } from '@shared/components';
import { Routes } from '@navigation/routes';
import { walletService, ModalidadeOperacional } from '@modules/driver/services/wallet.service';
import { historyService } from '@modules/driver/services/history.service';
import TransactionDetailSheet from './TransactionDetailSheet';
import { mensagemDeFalhaDeCarga } from '@shared/utils/falhaDeCarga';

const PAGE_SIZE = 20;

type PeriodoChip = 'hoje' | 'semana' | 'mes' | 'personalizado';
const PERIODO_CHIPS: { key: PeriodoChip; label: string }[] = [
  { key: 'hoje', label: 'Hoje' },
  { key: 'semana', label: 'Semana' },
  { key: 'mes', label: 'Mês' },
  { key: 'personalizado', label: 'Personalizado' },
];

const TX_TYPE_LABEL: Record<string, string> = {
  CREDITO: 'Crédito', DEBITO: 'Débito', SAQUE: 'Saque', ESTORNO: 'Estorno',
  COMISSAO: 'Corrida', ROYALTY: 'Royalty',
};
const TX_STATUS_LABEL: Record<string, string> = {
  PENDENTE: 'Processando', CONCLUIDO: 'Concluído', FALHA: 'Cancelado', CANCELADO: 'Cancelado',
};
const TX_NEGATIVE = new Set(['DEBITO', 'SAQUE', 'ROYALTY']);

const MODELO_LABEL: Record<string, string> = {
  ASSINATURA: 'Mensalidade', PERCENTUAL: 'Porcentagem', DIARIA: 'Diária', HIBRIDO: 'Híbrido',
};
const TIMING_LABEL: Record<string, string> = {
  IMEDIATO: 'Repasse imediato a cada corrida', DIARIO: 'Repasse diário',
  SEMANAL: 'Repasse semanal', MENSAL: 'Repasse mensal',
};

const fmt = (v: number) => Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const fmtDataHora = (iso: string) => new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

function minutosDesde(data: Date | null): string {
  if (!data) return '';
  const min = Math.max(0, Math.round((Date.now() - data.getTime()) / 60000));
  if (min < 1) return 'agora mesmo';
  if (min === 1) return 'há 1 minuto';
  if (min < 60) return `há ${min} minutos`;
  const h = Math.round(min / 60);
  return h === 1 ? 'há 1 hora' : `há ${h} horas`;
}

export default function WalletScreen() {
  const navigation = useNavigation<any>();
  const { colors, theme } = useTheme();
  const s = useMemo(() => createStyles(colors, theme), [colors, theme]);
  const textColor = theme === 'gold' ? colors.authText : colors.text;
  const listRef = useRef<FlatList>(null);
  const [headerHeight, setHeaderHeight] = useState(0);

  const [balanceVisible, setBalanceVisible] = useState(true);
  const [carteira, setCarteira] = useState<{ wallet: { balance: number; balanceBlocked: number }; totalRecebido: number; totalSacado: number } | null>(null);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<Date | null>(null);
  const [, forceTick] = useState(0);

  const [modalidade, setModalidade] = useState<ModalidadeOperacional | null>(null);
  const [ganhosHoje, setGanhosHoje] = useState<{ corridas: number; ganho: number } | null>(null);
  const [ganhosSemana, setGanhosSemana] = useState<{ corridas: number; ganho: number } | null>(null);
  const [ganhosMes, setGanhosMes] = useState<{ corridas: number; ganho: number } | null>(null);

  const [periodo, setPeriodo] = useState<PeriodoChip | undefined>(undefined);
  const [customRange, setCustomRange] = useState<{ dataInicial: string; dataFinal: string } | null>(null);
  const [periodModalVisible, setPeriodModalVisible] = useState(false);

  const [transacoes, setTransacoes] = useState<any[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [loadingInitial, setLoadingInitial] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  // T-02 — falha de carga não é "nenhuma movimentação".
  const [erroExtrato, setErroExtrato] = useState<string | null>(null);
  const [erroResumo, setErroResumo] = useState<string | null>(null);

  const [selectedTx, setSelectedTx] = useState<any | null>(null);

  // "Última atualização há Xmin" precisa re-renderizar mesmo sem novo dado.
  useEffect(() => {
    const t = setInterval(() => forceTick((n) => n + 1), 30000);
    return () => clearInterval(t);
  }, []);

  const filtrosExtrato = useMemo(() => ({
    periodo: periodo && periodo !== 'personalizado' ? periodo : undefined,
    dataInicial: periodo === 'personalizado' ? customRange?.dataInicial : undefined,
    dataFinal: periodo === 'personalizado' ? customRange?.dataFinal : undefined,
  }), [periodo, customRange]);

  const requestIdRef = useRef(0);

  const loadHero = useCallback(async () => {
    try {
      const [c, mod, hoje, semana, mes] = await Promise.all([
        walletService.getMinhaCarteira(),
        walletService.getModalidade(),
        historyService.getResumo({ periodo: 'hoje' }),
        historyService.getResumo({ periodo: 'semana' }),
        historyService.getResumo({ periodo: 'mes' }),
      ]);
      setCarteira(c);
      setModalidade(mod);
      setGanhosHoje({ corridas: hoje.corridas, ganho: hoje.ganho });
      setGanhosSemana({ corridas: semana.corridas, ganho: semana.ganho });
      setGanhosMes({ corridas: mes.corridas, ganho: mes.ganho });
      setLastUpdatedAt(new Date());
      setErroResumo(null);
    } catch (err) {
      // Falha isolada não derruba a tela — cada bloco já trata seu próprio
      // null; o aviso diz que os valores podem estar desatualizados.
      setErroResumo(mensagemDeFalhaDeCarga(err, 'o saldo e os ganhos'));
    }
  }, []);

  const loadExtratoPage = useCallback(async (pageToLoad: number, replace: boolean) => {
    const myRequestId = ++requestIdRef.current;
    if (replace) setLoadingInitial(true); else setLoadingMore(true);
    if (replace) setErroExtrato(null);
    try {
      const { data, meta } = await walletService.getExtrato(pageToLoad, PAGE_SIZE, filtrosExtrato);
      if (myRequestId !== requestIdRef.current) return;
      setTransacoes((prev) => (replace ? data : [...prev, ...data]));
      setPage(meta.page);
      setHasMore(meta.page < meta.totalPages);
    } catch (err) {
      if (myRequestId === requestIdRef.current && replace) {
        setTransacoes([]); setHasMore(false);
        setErroExtrato(mensagemDeFalhaDeCarga(err, 'o extrato'));
      }
    } finally {
      if (myRequestId === requestIdRef.current) { setLoadingInitial(false); setLoadingMore(false); }
    }
  }, [filtrosExtrato]);

  useEffect(() => { loadHero(); }, [loadHero]);
  useEffect(() => { loadExtratoPage(1, true); }, [filtrosExtrato, loadExtratoPage]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    await Promise.all([loadHero(), loadExtratoPage(1, true)]);
    setRefreshing(false);
  }, [loadHero, loadExtratoPage]);

  const handleEndReached = useCallback(() => {
    if (loadingInitial || loadingMore || !hasMore) return;
    loadExtratoPage(page + 1, false);
  }, [loadingInitial, loadingMore, hasMore, page, loadExtratoPage]);

  const handlePeriodoChipPress = useCallback((key: PeriodoChip) => {
    if (key === 'personalizado') { setPeriodModalVisible(true); return; }
    setPeriodo((prev) => (prev === key ? undefined : key));
    setCustomRange(null);
  }, []);

  const handleCustomRangeConfirm = useCallback((range: { dataInicial: string; dataFinal: string }) => {
    setCustomRange(range);
    setPeriodo('personalizado');
    setPeriodModalVisible(false);
  }, []);

  const goExtrato = useCallback(() => {
    if (headerHeight > 0) listRef.current?.scrollToOffset({ offset: headerHeight, animated: true });
  }, [headerHeight]);

  const saldo = carteira?.wallet.balance ?? 0;
  const bloqueado = carteira?.wallet.balanceBlocked ?? 0;

  const renderItem = useCallback(({ item }: { item: any }) => {
    const negative = TX_NEGATIVE.has(item.type);
    return (
      <TouchableOpacity activeOpacity={0.6} onPress={() => setSelectedTx(item)}>
        <View style={s.txRow}>
          <View style={{ flex: 1, marginRight: 12 }}>
            <Text style={s.txLabel} numberOfLines={1}>{item.description || TX_TYPE_LABEL[item.type] || item.type}</Text>
            <Text style={s.txSub}>{fmtDataHora(item.createdAt)}  ·  {TX_STATUS_LABEL[item.status] ?? item.status}</Text>
          </View>
          <Text style={[s.txAmount, { color: negative ? textColor : colors.success }]}>
            {negative ? '−' : '+'}{fmt(item.amount)}
          </Text>
        </View>
      </TouchableOpacity>
    );
  }, [colors, s, textColor]);

  const listHeader = (
    <View onLayout={(e) => setHeaderHeight(e.nativeEvent.layout.height)}>
      <ScreenHeader title="Carteira" subtitle="Gerencie seus ganhos e movimentações financeiras." onBack={() => navigation.goBack()} />

      {/* Saldo Principal — hero flat, sem container */}
      <View style={s.heroWrap}>
        <Text style={s.heroLabel}>Saldo Disponível</Text>
        <View style={s.heroRow}>
          <Text style={s.heroValue}>{balanceVisible ? fmt(saldo) : 'R$ ••••••'}</Text>
          <TouchableOpacity onPress={() => setBalanceVisible((v) => !v)} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
            {balanceVisible ? <Eye size={18} color={colors.authTextSecondary} /> : <EyeOff size={18} color={colors.authTextSecondary} />}
          </TouchableOpacity>
        </View>
        <Text style={s.heroSub}>
          {erroResumo ?? (lastUpdatedAt ? `Última atualização ${minutosDesde(lastUpdatedAt)}` : 'Carregando…')}
        </Text>
      </View>

      {/* Ações Rápidas — "Pix" mostra a chave já cadastrada na Etapa 05 do
          wizard de autocadastro (Motorista.pixKey), somente leitura — o
          motorista não precisa (re)digitar a chave, só ver que está lá. */}
      <View style={s.actionsRow}>
        <QuickAction icon={ArrowDownToLine} label="Sacar" onPress={() => navigation.navigate(Routes.DRIVER_WITHDRAW)} colors={colors} theme={theme} />
        <QuickAction icon={Send} label="Pix" onPress={() => navigation.navigate(Routes.DRIVER_PAYMENT_METHODS)} colors={colors} theme={theme} />
        <QuickAction icon={ReceiptText} label="Extrato" onPress={goExtrato} colors={colors} theme={theme} />
        <QuickAction icon={TrendingUp} label="Ganhos" onPress={() => navigation.navigate(Routes.DRIVER_EARNINGS)} colors={colors} theme={theme} />
      </View>

      {/* Resumo Financeiro */}
      <View style={s.resumoWrap}>
        <ResumoTile icon={WalletIconGanhos} color={colors.turquoise} label="Ganhos Hoje" value={ganhosHoje ? fmt(ganhosHoje.ganho) : '—'} colors={colors} theme={theme} />
        <ResumoTile icon={TrendingUp} color={colors.success} label="Ganhos Semana" value={ganhosSemana ? fmt(ganhosSemana.ganho) : '—'} colors={colors} theme={theme} />
        <ResumoTile icon={BarChart3} color={colors.avatarPurple} label="Ganhos Mês" value={ganhosMes ? fmt(ganhosMes.ganho) : '—'} colors={colors} theme={theme} />
        <ResumoTile icon={Car} color={colors.starGold} label="Corridas Realizadas" value={ganhosMes ? String(ganhosMes.corridas) : '—'} colors={colors} theme={theme} />
      </View>

      {/* Ganhos Pendentes */}
      {bloqueado > 0 && (
        <View style={s.infoBlock}>
          <View style={s.infoBlockRow}>
            <Clock size={15} color={colors.warning} />
            <Text style={s.infoBlockLabel}>Ganhos em Processamento</Text>
          </View>
          <Text style={[s.infoBlockValue, { color: colors.warning }]}>{fmt(bloqueado)}</Text>
          <Text style={s.infoBlockSub}>Valores aguardando liberação.</Text>
        </View>
      )}

      {/* Repasse Programado + Modalidade Operacional */}
      {modalidade && (
        <View style={s.infoBlock}>
          <View style={s.infoBlockRow}>
            <RefreshCw size={15} color={colors.turquoise} />
            <Text style={s.infoBlockLabel}>Próximo Repasse</Text>
          </View>
          <Text style={s.infoBlockValue}>{TIMING_LABEL[modalidade.timingRepasse] ?? modalidade.timingRepasse}</Text>

          <View style={[s.infoBlockRow, { marginTop: 16 }]}>
            <Percent size={15} color={colors.avatarPurple} />
            <Text style={s.infoBlockLabel}>Modalidade Operacional</Text>
          </View>
          <Text style={s.infoBlockValue}>{MODELO_LABEL[modalidade.modeloOperacao] ?? modalidade.modeloOperacao}</Text>
          <Text style={s.infoBlockSub}>
            Você fica com {modalidade.percentualMotorista.toFixed(0)}% de cada corrida — taxa aplicada de {(100 - modalidade.percentualMotorista).toFixed(0)}%.
          </Text>
        </View>
      )}

      {/* Extrato — cabeçalho + filtros */}
      <Text style={s.sectionTitle}>Extrato Financeiro</Text>
      {/* Scroll horizontal (não flexWrap) — "Personalizado" fica sempre na
          mesma linha, colado ao lado de "Mês", nunca cai pra linha debaixo. */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chipsRow} style={s.chipsScroll}>
        {PERIODO_CHIPS.map((chip) => {
          const active = periodo === chip.key;
          return (
            <TouchableOpacity
              key={chip.key}
              style={[s.chip, active && { backgroundColor: colors.turquoise }]}
              onPress={() => handlePeriodoChipPress(chip.key)}
              activeOpacity={0.8}
            >
              <Text style={[s.chipText, active && s.chipTextActive]}>{chip.label}</Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );

  return (
    <ScreenBackground>
      <SafeAreaView style={s.container}>
        <FlatList
          ref={listRef}
          data={transacoes}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          ItemSeparatorComponent={() => <View style={{ height: 22 }} />}
          ListHeaderComponent={listHeader}
          ListEmptyComponent={!loadingInitial && erroExtrato ? (
            <View style={s.empty}>
              <Text style={s.emptyTitle}>Extrato indisponível</Text>
              <Text style={s.emptyBody}>{erroExtrato}</Text>
              <TouchableOpacity onPress={() => loadExtratoPage(1, true)} activeOpacity={0.8} accessibilityRole="button">
                <Text style={[s.emptyBody, { color: colors.turquoise, fontWeight: '700', marginTop: 10 }]}>Tentar de novo</Text>
              </TouchableOpacity>
            </View>
          ) : !loadingInitial ? (
            <View style={s.empty}>
              <View style={s.emptyIcon}><Inbox size={26} color={colors.authTextSecondary} /></View>
              <Text style={s.emptyTitle}>Nenhuma movimentação encontrada</Text>
              <Text style={s.emptyBody}>Suas movimentações financeiras aparecerão aqui.</Text>
            </View>
          ) : null}
          ListFooterComponent={loadingInitial || loadingMore ? (
            <View style={{ paddingVertical: 24 }}><ActivityIndicator color={colors.turquoise} /></View>
          ) : null}
          onEndReached={handleEndReached}
          onEndReachedThreshold={0.4}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={colors.turquoise} />}
          removeClippedSubviews
          initialNumToRender={8}
          maxToRenderPerBatch={8}
          windowSize={7}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={s.listContent}
        />
      </SafeAreaView>

      <PeriodPickerModal
        visible={periodModalVisible}
        onClose={() => setPeriodModalVisible(false)}
        onConfirm={handleCustomRangeConfirm}
      />
      <TransactionDetailSheet
        visible={!!selectedTx}
        transaction={selectedTx}
        onClose={() => setSelectedTx(null)}
      />
    </ScreenBackground>
  );
}

function QuickAction({ icon: Icon, label, onPress, colors, theme }: { icon: any; label: string; onPress: () => void; colors: ThemeColors; theme: ThemeMode }) {
  const s = createStyles(colors, theme);
  return (
    <TouchableOpacity style={s.quickAction} onPress={onPress} activeOpacity={0.75}>
      <View style={s.quickIconBadge}><Icon size={19} color={colors.turquoise} /></View>
      <Text style={s.quickLabel}>{label}</Text>
    </TouchableOpacity>
  );
}

function ResumoTile({ icon: Icon, color, label, value, colors, theme }: { icon: any; color: string; label: string; value: string; colors: ThemeColors; theme: ThemeMode }) {
  const s = createStyles(colors, theme);
  return (
    <View style={s.resumoTile}>
      <View style={[s.resumoIconBadge, { backgroundColor: color + '20' }]}>
        <Icon size={16} color={color} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={s.resumoValue} numberOfLines={1}>{value}</Text>
        <Text style={s.resumoLabel}>{label}</Text>
      </View>
    </View>
  );
}

function createStyles(c: ThemeColors, theme: ThemeMode) {
  const textColor = theme === 'gold' ? c.authText : c.text;
  return StyleSheet.create({
    container: { flex: 1 },
    listContent: { paddingHorizontal: 20, paddingTop: LOGO_SAFE_TOP + 28, paddingBottom: 40, flexGrow: 1 },

    heroWrap: { marginTop: 30, marginBottom: 38 },
    heroLabel: { fontSize: 13, color: c.authTextSecondary, marginBottom: 8 },
    heroRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    heroValue: { fontSize: 40, fontWeight: '800', color: textColor, letterSpacing: -1 },
    heroSub: { fontSize: 11.5, color: c.authPlaceholder, marginTop: 8 },

    actionsRow: { flexDirection: 'row', marginBottom: 42 },
    quickAction: { flex: 1, alignItems: 'center', gap: 8 },
    quickIconBadge: {
      width: 48, height: 48, borderRadius: 24,
      backgroundColor: c.turquoise + '18', alignItems: 'center', justifyContent: 'center',
    },
    quickLabel: { fontSize: 11.5, fontWeight: '600', color: textColor },

    resumoWrap: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 30, columnGap: 28, marginBottom: 42 },
    resumoTile: { width: '43%', flexGrow: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
    resumoIconBadge: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
    resumoLabel: { fontSize: 10.5, color: c.authPlaceholder, marginTop: 2 },
    resumoValue: { fontSize: 14.5, fontWeight: '700', color: textColor },

    infoBlock: { marginBottom: 38 },
    infoBlockRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    infoBlockLabel: { fontSize: 12.5, color: c.authTextSecondary, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.4 },
    infoBlockValue: { fontSize: 17, fontWeight: '700', color: textColor, marginTop: 6 },
    infoBlockSub: { fontSize: 12, color: c.authPlaceholder, marginTop: 4, lineHeight: 17 },

    sectionTitle: { fontSize: 15, fontWeight: '700', color: textColor, marginBottom: 16 },
    chipsScroll: { marginBottom: 34 },
    chipsRow: { flexDirection: 'row', gap: 8, paddingRight: 4 },
    chip: { paddingHorizontal: 16, paddingVertical: 9, borderRadius: 999, backgroundColor: c.authSurface + 'A8' },
    chipText: { fontSize: 12.5, color: c.authTextSecondary, fontWeight: '600' },
    chipTextActive: { color: c.white, fontWeight: '700' },

    txRow: { flexDirection: 'row', alignItems: 'center' },
    txLabel: { fontSize: 13.5, fontWeight: '700', color: textColor, marginBottom: 4 },
    txSub: { fontSize: 11.5, color: c.authTextSecondary },
    txAmount: { fontSize: 15, fontWeight: '800' },

    empty: { alignItems: 'center', paddingTop: 40, paddingBottom: 20 },
    emptyIcon: {
      width: 56, height: 56, borderRadius: 28, backgroundColor: c.authSurface + 'B3',
      alignItems: 'center', justifyContent: 'center', marginBottom: 16,
    },
    emptyTitle: { fontSize: 16, fontWeight: '700', color: textColor, marginBottom: 6 },
    emptyBody: { fontSize: 13, color: c.authTextSecondary },
  });
}
