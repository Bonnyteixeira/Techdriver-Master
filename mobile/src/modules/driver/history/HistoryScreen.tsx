import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, TextInput, TouchableOpacity, FlatList, ScrollView,
  ActivityIndicator, LayoutAnimation, Platform, UIManager,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { Search, X, Inbox, Car, Wallet, Gauge, Clock } from 'lucide-react-native';
import { useTheme, ThemeColors, ThemeMode } from '@shared/theme';
import { ScreenBackground, ScreenHeader, LOGO_SAFE_TOP, PeriodPickerModal } from '@shared/components';
import { Routes } from '@navigation/routes';
import { historyService, HistoryFiltros, HistoryPeriodo, HistoryResumo } from '@modules/driver/services/history.service';
import RideCard from './RideCard';
import { RideCardData, mapCorridaToCard } from './history.types';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

const PAGE_SIZE = 15;
const SEARCH_DEBOUNCE_MS = 300;

type PeriodoChip = 'hoje' | 'semana' | 'mes' | 'personalizado';
type StatusChip = 'ALL' | 'FINALIZADA' | 'CANCELADA';

const PERIODO_CHIPS: { key: PeriodoChip; label: string }[] = [
  { key: 'hoje', label: 'Hoje' },
  { key: 'semana', label: 'Semana' },
  { key: 'mes', label: 'Mês' },
  { key: 'personalizado', label: 'Personalizado' },
];
const STATUS_CHIPS: { key: StatusChip; label: string }[] = [
  { key: 'ALL', label: 'Todas' },
  { key: 'FINALIZADA', label: 'Concluídas' },
  { key: 'CANCELADA', label: 'Canceladas' },
];

function fmtMoeda(v: number) {
  return v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function fmtTempoOnline(minutos: number): string {
  const h = Math.floor(minutos / 60);
  const m = Math.round(minutos % 60);
  if (h === 0) return `${m}min`;
  if (m === 0) return `${h}h`;
  return `${h}h${m}min`;
}

function fmtDataBR(iso: string): string {
  return new Date(iso).toLocaleDateString('pt-BR');
}

export default function HistoryScreen() {
  const navigation = useNavigation<any>();
  const { colors, theme } = useTheme();
  const s = useMemo(() => createStyles(colors, theme), [colors, theme]);

  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [periodo, setPeriodo] = useState<PeriodoChip | undefined>(undefined);
  const [customRange, setCustomRange] = useState<{ dataInicial: string; dataFinal: string } | null>(null);
  const [statusFiltro, setStatusFiltro] = useState<StatusChip>('ALL');
  const [periodModalVisible, setPeriodModalVisible] = useState(false);

  const [rides, setRides] = useState<RideCardData[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [loadingInitial, setLoadingInitial] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());

  const [resumo, setResumo] = useState<HistoryResumo | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchInput.trim()), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [searchInput]);

  const filtros: HistoryFiltros = useMemo(() => ({
    status: statusFiltro === 'ALL' ? undefined : statusFiltro,
    periodo: periodo && periodo !== 'personalizado' ? (periodo as HistoryPeriodo) : undefined,
    dataInicial: periodo === 'personalizado' ? customRange?.dataInicial : undefined,
    dataFinal: periodo === 'personalizado' ? customRange?.dataFinal : undefined,
    search: debouncedSearch || undefined,
  }), [statusFiltro, periodo, customRange, debouncedSearch]);

  // "Latest request wins" — troca rápida de filtro não deixa uma resposta
  // antiga sobrescrever uma mais nova.
  const requestIdRef = useRef(0);

  const loadPage = useCallback(async (pageToLoad: number, replace: boolean) => {
    const myRequestId = ++requestIdRef.current;
    if (replace) setLoadingInitial(true); else setLoadingMore(true);
    try {
      const { data, meta } = await historyService.getMinhas(filtros, pageToLoad, PAGE_SIZE);
      if (myRequestId !== requestIdRef.current) return;
      const mapped = data.map(mapCorridaToCard);
      setRides((prev) => (replace ? mapped : [...prev, ...mapped]));
      setPage(meta.page);
      setHasMore(meta.page < meta.totalPages);
    } catch {
      if (myRequestId === requestIdRef.current && replace) { setRides([]); setHasMore(false); }
    } finally {
      if (myRequestId === requestIdRef.current) { setLoadingInitial(false); setLoadingMore(false); }
    }
  }, [filtros]);

  useEffect(() => { loadPage(1, true); }, [filtros, loadPage]);

  useEffect(() => {
    let cancelado = false;
    historyService.getResumo(filtros)
      .then((r) => { if (!cancelado) setResumo(r); })
      .catch(() => { if (!cancelado) setResumo(null); });
    return () => { cancelado = true; };
  }, [filtros]);

  const handleEndReached = useCallback(() => {
    if (loadingInitial || loadingMore || !hasMore) return;
    loadPage(page + 1, false);
  }, [loadingInitial, loadingMore, hasMore, page, loadPage]);

  const toggleExpand = useCallback((id: string) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }, []);

  const handlePeriodoChipPress = useCallback((key: PeriodoChip) => {
    if (key === 'personalizado') {
      setPeriodModalVisible(true);
      return;
    }
    setPeriodo((prev) => (prev === key ? undefined : key));
    setCustomRange(null);
  }, []);

  const handleCustomRangeConfirm = useCallback((range: { dataInicial: string; dataFinal: string }) => {
    setCustomRange(range);
    setPeriodo('personalizado');
    setPeriodModalVisible(false);
  }, []);

  const handleStatusChipPress = useCallback((key: StatusChip) => {
    setStatusFiltro(key);
  }, []);

  const handleReportar = useCallback((id: string) => {
    navigation.navigate(Routes.DRIVER_COMPLAINTS, { prefillCorridaId: id });
  }, [navigation]);

  const renderItem = useCallback(({ item }: { item: RideCardData }) => (
    <RideCard ride={item} isExpanded={expandedIds.has(item.id)} onToggle={toggleExpand} onReportar={handleReportar} onVerResumo={(id) => navigation.navigate(Routes.DRIVER_RIDE_SUMMARY, { corridaId: id })} />
  ), [expandedIds, toggleExpand, handleReportar, navigation]);

  // Números tratados com Number(... ?? 0) mesmo já vindo de HistoryResumo —
  // blindagem contra uma resposta antiga/parcial em cache (backend não
  // reiniciado após a troca de contrato) nunca derrubar a tela com
  // "toLocaleString of undefined".
  const resumoTiles = [
    { key: 'corridas', label: 'Corridas', value: resumo ? String(Number(resumo.corridas ?? 0)) : '—', icon: Car, color: colors.turquoiseText },
    { key: 'ganhos', label: 'Ganhos', value: resumo ? fmtMoeda(Number(resumo.ganho ?? 0)) : '—', icon: Wallet, color: colors.success },
    { key: 'km', label: 'Km Rodados', value: resumo ? `${Number(resumo.km ?? 0).toLocaleString('pt-BR', { maximumFractionDigits: 0 })} km` : '—', icon: Gauge, color: colors.avatarPurple },
    { key: 'tempo', label: 'Tempo Online', value: resumo ? fmtTempoOnline(Number(resumo.tempoOnlineMinutos ?? 0)) : '—', icon: Clock, color: colors.starGoldText },
  ];

  const listHeader = (
    <View>
      <ScreenHeader title="Histórico" subtitle="Acompanhe todas as corridas realizadas." onBack={() => navigation.goBack()} />

      {/* Busca inteligente */}
      <View style={s.searchWrap}>
        <Search size={18} color={colors.authPlaceholder} />
        <TextInput
          style={s.searchInput}
          placeholder="Buscar corrida, passageiro, endereço ou data"
          placeholderTextColor={colors.authPlaceholder}
          value={searchInput}
          onChangeText={setSearchInput}
          returnKeyType="search"
          autoCorrect={false}
          autoCapitalize="none"
          underlineColorAndroid="transparent"
          selectionColor={colors.turquoise}
        />
        {searchInput.length > 0 && (
          <TouchableOpacity onPress={() => setSearchInput('')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} style={s.searchClear}>
            <X size={14} color={colors.authTextSecondary} />
          </TouchableOpacity>
        )}
      </View>

      {/* Filtros avançados */}
      <View style={s.filterGroup}>
        <Text style={s.filterGroupLabel}>Período</Text>
        {/* Scroll horizontal (não flexWrap) — "Personalizado" fica sempre na
            mesma linha, colado ao lado de "Mês", nunca cai pra linha debaixo. */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chipsRow}>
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
        {periodo === 'personalizado' && customRange && (
          <Text style={s.customRangeLabel}>{fmtDataBR(customRange.dataInicial)} – {fmtDataBR(customRange.dataFinal)}</Text>
        )}
      </View>

      <View style={s.filterGroup}>
        <Text style={s.filterGroupLabel}>Situação</Text>
        <View style={s.chipsRow}>
          {STATUS_CHIPS.map((chip) => {
            const active = statusFiltro === chip.key;
            const activeColor = chip.key === 'FINALIZADA' ? colors.success : chip.key === 'CANCELADA' ? colors.error : colors.turquoise;
            return (
              <TouchableOpacity
                key={chip.key}
                style={[s.chip, active && { backgroundColor: activeColor }]}
                onPress={() => handleStatusChipPress(chip.key)}
                activeOpacity={0.8}
              >
                <Text style={[s.chipText, active && s.chipTextActive]}>{chip.label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* Resumo financeiro — exposto direto no fundo, sem card/caixa ao redor */}
      <View style={s.resumoWrap}>
        {resumoTiles.map((tile) => (
          <View key={tile.key} style={s.resumoTile}>
            <View style={[s.resumoIconBadge, { backgroundColor: tile.color + '20' }]}>
              <tile.icon size={16} color={tile.color} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.resumoValue} numberOfLines={1}>{tile.value}</Text>
              <Text style={s.resumoLabel}>{tile.label}</Text>
            </View>
          </View>
        ))}
      </View>
    </View>
  );

  return (
    <ScreenBackground>
      <SafeAreaView style={s.container}>
        <FlatList
          data={rides}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          extraData={expandedIds}
          // RideCard não tem container/caixa própria (extrato corporativo,
          // sem card) — o espaçamento entre linhas vem só daqui.
          ItemSeparatorComponent={() => <View style={{ height: 36 }} />}
          ListHeaderComponent={listHeader}
          ListEmptyComponent={!loadingInitial ? (
            <View style={s.empty}>
              <View style={s.emptyIcon}><Inbox size={26} color={colors.authTextSecondary} /></View>
              <Text style={s.emptyTitle}>Nenhuma corrida encontrada</Text>
              <Text style={s.emptyBody}>As corridas realizadas aparecerão aqui.</Text>
            </View>
          ) : null}
          ListFooterComponent={loadingInitial || loadingMore ? (
            <View style={{ paddingVertical: 24 }}><ActivityIndicator color={colors.turquoise} /></View>
          ) : null}
          onEndReached={handleEndReached}
          onEndReachedThreshold={0.4}
          removeClippedSubviews
          initialNumToRender={6}
          maxToRenderPerBatch={6}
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
    </ScreenBackground>
  );
}

function createStyles(c: ThemeColors, theme: ThemeMode) {
  const textColor = theme === 'gold' ? c.authText : c.text;
  return StyleSheet.create({
    container: { flex: 1 },
    listContent: { paddingHorizontal: 20, paddingTop: LOGO_SAFE_TOP + 28, paddingBottom: 40, flexGrow: 1 },

    searchWrap: {
      flexDirection: 'row', alignItems: 'center', gap: 12,
      backgroundColor: c.authSurface + 'B3', borderRadius: 999,
      paddingHorizontal: 18, paddingVertical: 14, marginTop: 22,
      shadowColor: '#000', shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.12, shadowRadius: 12, elevation: 3,
    },
    searchInput: {
      flex: 1, fontSize: 14, color: textColor, padding: 0,
      includeFontPadding: false, textAlignVertical: 'center',
    },
    searchClear: {
      width: 22, height: 22, borderRadius: 11,
      backgroundColor: c.authBg + '90', alignItems: 'center', justifyContent: 'center',
    },

    filterGroup: { marginTop: 18 },
    filterGroupLabel: {
      fontSize: 11, fontWeight: '700', color: c.authPlaceholder,
      textTransform: 'uppercase', letterSpacing: 0.6, marginBottom: 8,
    },
    chipsRow: { flexDirection: 'row', gap: 8, paddingRight: 4 },
    chip: {
      paddingHorizontal: 16, paddingVertical: 9, borderRadius: 999,
      backgroundColor: c.authSurface + 'A8',
    },
    chipText: { fontSize: 12.5, color: c.authTextSecondary, fontWeight: '600' },
    chipTextActive: { color: c.white, fontWeight: '700' },

    customRangeLabel: { fontSize: 11.5, color: c.authPlaceholder, marginTop: 8 },

    // Exposto direto no fundo — sem card, sem sombra, sem preenchimento ao
    // redor (pedido explícito do usuário depois de rejeitar a caixa).
    resumoWrap: {
      flexDirection: 'row', flexWrap: 'wrap',
      marginTop: 22, marginBottom: 48, rowGap: 18, columnGap: 16,
    },
    resumoTile: { width: '43%', flexGrow: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
    resumoIconBadge: {
      width: 36, height: 36, borderRadius: 18,
      alignItems: 'center', justifyContent: 'center', flexShrink: 0,
    },
    resumoLabel: { fontSize: 10.5, color: c.authPlaceholder, marginTop: 2 },
    resumoValue: { fontSize: 14.5, fontWeight: '700', color: textColor },

    empty: { alignItems: 'center', paddingTop: 40, paddingBottom: 20 },
    emptyIcon: {
      width: 56, height: 56, borderRadius: 28, backgroundColor: c.authSurface + 'B3',
      alignItems: 'center', justifyContent: 'center', marginBottom: 16,
    },
    emptyTitle: { fontSize: 16, fontWeight: '700', color: textColor, marginBottom: 6 },
    emptyBody: { fontSize: 13, color: c.authTextSecondary },
  });
}
