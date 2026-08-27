import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, TextInput, TouchableOpacity, FlatList, ScrollView, ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { Search, X, Inbox, Car, Wallet, Gauge, PiggyBank } from 'lucide-react-native';
import { useTheme, ThemeColors, ThemeMode } from '@shared/theme';
import { ScreenBackground, ScreenHeader, LOGO_SAFE_TOP, PeriodPickerModal } from '@shared/components';
import { Routes } from '@navigation/routes';
import { historyService, HistoryFiltros, HistoryResumo } from './history.service';
import { rideRequestService } from '../services/ride-request.service';
import { walletService } from '../wallet/wallet.service';
import { RideServiceCategoryDto } from '../types/rideRequest.types';
import { useAppStore } from '@store/app.store';
import RideCard from './RideCard';
import { RideCardData, mapCorridaToCard } from './history.types';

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
function fmtDataBR(iso: string): string {
  return new Date(iso).toLocaleDateString('pt-BR');
}

export default function HistoryScreen() {
  const navigation = useNavigation<any>();
  const { colors, theme } = useTheme();
  const s = createStyles(colors, theme);
  const tenantId = useAppStore((st) => st.tenantId);

  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [periodo, setPeriodo] = useState<PeriodoChip | undefined>(undefined);
  const [customRange, setCustomRange] = useState<{ dataInicial: string; dataFinal: string } | null>(null);
  const [statusFiltro, setStatusFiltro] = useState<StatusChip>('ALL');
  const [periodModalVisible, setPeriodModalVisible] = useState(false);
  const [categorias, setCategorias] = useState<RideServiceCategoryDto[]>([]);
  const [categoriaId, setCategoriaId] = useState<string | undefined>(undefined);

  const [rides, setRides] = useState<RideCardData[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [loadingInitial, setLoadingInitial] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  const [resumo, setResumo] = useState<HistoryResumo | null>(null);
  const [economiaCashback, setEconomiaCashback] = useState<number | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchInput.trim()), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    if (!tenantId) return;
    rideRequestService.getServiceCategories(tenantId).then(setCategorias).catch(() => {});
  }, [tenantId]);

  // Economia real = cashback acumulado da Carteira (não existe valor de
  // desconto de cupom persistido na corrida — ver comentário em
  // cupomCodigo no backend — então usa o dado real de economia que já
  // existe em vez de inventar um número).
  useEffect(() => {
    walletService.getWallet().then((w) => setEconomiaCashback(Number(w.cashback.acumulado))).catch(() => setEconomiaCashback(null));
  }, []);

  const filtros: HistoryFiltros = useMemo(() => ({
    status: statusFiltro === 'ALL' ? undefined : statusFiltro,
    categoriaId,
    periodo: periodo && periodo !== 'personalizado' ? periodo : undefined,
    dataInicial: periodo === 'personalizado' ? customRange?.dataInicial : undefined,
    dataFinal: periodo === 'personalizado' ? customRange?.dataFinal : undefined,
    search: debouncedSearch || undefined,
  }), [statusFiltro, categoriaId, periodo, customRange, debouncedSearch]);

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

  const handleRidePress = useCallback((id: string) => {
    navigation.navigate(Routes.PASSENGER_RIDE_DETAIL, { id });
  }, [navigation]);

  // "Excluir do histórico" — soft-hide no backend (nunca apaga o registro
  // real); some da lista local de imediato e o resumo é recalculado sobre o
  // que restou, sem esperar um novo GET completo.
  const handleDeleteRide = useCallback(async (id: string) => {
    setRides((prev) => prev.filter((r) => r.id !== id));
    try {
      await historyService.ocultar(id);
      historyService.getResumo(filtros).then(setResumo).catch(() => {});
    } catch {
      loadPage(1, true);
    }
  }, [filtros, loadPage]);

  const renderItem = useCallback(({ item }: { item: RideCardData }) => (
    <RideCard ride={item} onPress={handleRidePress} onDelete={handleDeleteRide} />
  ), [handleRidePress, handleDeleteRide]);

  const resumoTiles = [
    { key: 'corridas', label: 'Viagens realizadas', value: resumo ? String(Number(resumo.corridas ?? 0)) : '—', icon: Car, color: colors.turquoiseText },
    { key: 'gasto', label: 'Valor total gasto', value: resumo ? fmtMoeda(Number(resumo.valorGasto ?? 0)) : '—', icon: Wallet, color: colors.success },
    { key: 'km', label: 'Distância percorrida', value: resumo ? `${Number(resumo.km ?? 0).toLocaleString('pt-BR', { maximumFractionDigits: 0 })} km` : '—', icon: Gauge, color: colors.avatarPurple },
    { key: 'economia', label: 'Economia (cashback)', value: economiaCashback != null ? fmtMoeda(economiaCashback) : '—', icon: PiggyBank, color: colors.starGoldText },
  ];

  const listHeader = (
    <View>
      <ScreenHeader title="Histórico" subtitle="Consulte todas as suas viagens." onBack={() => navigation.goBack()} />

      <View style={s.searchWrap}>
        <Search size={18} color={colors.authPlaceholder} />
        <TextInput
          style={s.searchInput}
          placeholder="Buscar por origem, destino, motorista ou código"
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

      <View style={s.filterGroup}>
        <Text style={s.filterGroupLabel}>Período</Text>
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
                onPress={() => setStatusFiltro(chip.key)}
                activeOpacity={0.8}
              >
                <Text style={[s.chipText, active && s.chipTextActive]}>{chip.label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {categorias.length > 0 && (
        <View style={s.filterGroup}>
          <Text style={s.filterGroupLabel}>Categoria</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chipsRow}>
            <TouchableOpacity
              style={[s.chip, !categoriaId && { backgroundColor: colors.turquoise }]}
              onPress={() => setCategoriaId(undefined)}
              activeOpacity={0.8}
            >
              <Text style={[s.chipText, !categoriaId && s.chipTextActive]}>Todas</Text>
            </TouchableOpacity>
            {categorias.map((cat) => {
              const active = categoriaId === cat.id;
              return (
                <TouchableOpacity
                  key={cat.id}
                  style={[s.chip, active && { backgroundColor: colors.turquoise }]}
                  onPress={() => setCategoriaId((prev) => (prev === cat.id ? undefined : cat.id))}
                  activeOpacity={0.8}
                >
                  <Text style={[s.chipText, active && s.chipTextActive]}>{cat.name}</Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      )}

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
          ItemSeparatorComponent={() => <View style={{ height: 22 }} />}
          ListHeaderComponent={listHeader}
          ListEmptyComponent={!loadingInitial ? (
            <View style={s.empty}>
              <View style={s.emptyIcon}><Inbox size={26} color={colors.authTextSecondary} /></View>
              <Text style={s.emptyTitle}>Você ainda não realizou nenhuma viagem.</Text>
              <TouchableOpacity
                style={s.emptyBtn}
                onPress={() => navigation.navigate(Routes.PASSENGER_RIDE_REQUEST)}
                activeOpacity={0.85}
              >
                <Text style={s.emptyBtnText}>Solicitar primeira corrida</Text>
              </TouchableOpacity>
            </View>
          ) : null}
          ListFooterComponent={loadingInitial || loadingMore ? (
            <View style={{ paddingVertical: 24 }}><ActivityIndicator color={colors.turquoise} /></View>
          ) : null}
          onEndReached={handleEndReached}
          onEndReachedThreshold={0.4}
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
    searchInput: { flex: 1, fontSize: 14, color: textColor, padding: 0, includeFontPadding: false, textAlignVertical: 'center' },
    searchClear: { width: 22, height: 22, borderRadius: 11, backgroundColor: c.authBg + '90', alignItems: 'center', justifyContent: 'center' },

    filterGroup: { marginTop: 30 },
    filterGroupLabel: { fontSize: 11, fontWeight: '700', color: c.authPlaceholder, textTransform: 'uppercase', letterSpacing: 0.6, marginBottom: 10 },
    chipsRow: { flexDirection: 'row', gap: 8, paddingRight: 4 },
    chip: { paddingHorizontal: 16, paddingVertical: 9, borderRadius: 999, backgroundColor: c.authSurface + 'A8' },
    chipText: { fontSize: 12.5, color: c.authTextSecondary, fontWeight: '600' },
    chipTextActive: { color: c.white, fontWeight: '700' },

    customRangeLabel: { fontSize: 11.5, color: c.authPlaceholder, marginTop: 8 },

    resumoWrap: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 36, marginBottom: 40, rowGap: 20, columnGap: 16 },
    resumoTile: { width: '43%', flexGrow: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
    resumoIconBadge: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
    resumoLabel: { fontSize: 10.5, color: c.authPlaceholder, marginTop: 2 },
    resumoValue: { fontSize: 14.5, fontWeight: '700', color: textColor },

    empty: { alignItems: 'center', paddingTop: 40, paddingBottom: 20 },
    emptyIcon: { width: 56, height: 56, borderRadius: 28, backgroundColor: c.authSurface + 'B3', alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
    emptyTitle: { fontSize: 15, fontWeight: '700', color: textColor, marginBottom: 20, textAlign: 'center', paddingHorizontal: 24 },
    emptyBtn: { backgroundColor: c.turquoise, borderRadius: 14, paddingVertical: 14, paddingHorizontal: 28 },
    emptyBtnText: { fontSize: 14, fontWeight: '700', color: c.black },
  });
}
