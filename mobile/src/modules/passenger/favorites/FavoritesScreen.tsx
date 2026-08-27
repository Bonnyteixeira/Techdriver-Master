import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, ActivityIndicator, TextInput, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { Search, X, MapPinOff, Plus } from 'lucide-react-native';
import { useTheme, ThemeColors, ThemeMode } from '@shared/theme';
import { ScreenBackground, ScreenHeader, LOGO_SAFE_TOP } from '@shared/components';
import { Routes } from '@navigation/routes';
import { favoritesService } from './favorites.service';
import { PassengerFavoritePlaceDto, FavoritePlaceTipo, CreateFavoritePlaceInput } from './favorites.types';
import { favoriteIcon, favoriteCategoriaLabel } from './favoriteMeta';
import AddFavoriteSheet from './AddFavoriteSheet';

type Ordenacao = 'USO' | 'RECENTES' | 'ALFABETICO';
const ORDENACAO_OPTIONS: { key: Ordenacao; label: string }[] = [
  { key: 'USO', label: 'Mais utilizados' },
  { key: 'RECENTES', label: 'Recentes' },
  { key: 'ALFABETICO', label: 'Alfabético' },
];

function relativeTime(iso: string | null): string {
  if (!iso) return 'Nunca utilizado';
  const min = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (min < 1) return 'agora mesmo';
  if (min < 60) return `há ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `há ${h}h`;
  const d = Math.round(h / 24);
  if (d === 1) return 'ontem';
  if (d < 30) return `há ${d} dias`;
  return new Date(iso).toLocaleDateString('pt-BR');
}

export default function FavoritesScreen() {
  const navigation = useNavigation<any>();
  const { colors, theme } = useTheme();
  const s = createStyles(colors, theme);

  const [favorites, setFavorites] = useState<PassengerFavoritePlaceDto[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [search, setSearch] = useState('');
  const [ordenacao, setOrdenacao] = useState<Ordenacao>('USO');
  const [sheetVisible, setSheetVisible] = useState(false);
  const [editing, setEditing] = useState<PassengerFavoritePlaceDto | null>(null);

  const load = useCallback(async () => {
    try {
      const data = await favoritesService.list();
      setFavorites(data);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => { load().finally(() => setLoading(false)); }, [load]);

  const casa = useMemo(() => favorites?.find((f) => f.tipo === 'CASA') ?? null, [favorites]);
  const trabalho = useMemo(() => favorites?.find((f) => f.tipo === 'TRABALHO') ?? null, [favorites]);
  const outros = useMemo(() => favorites?.filter((f) => f.tipo === 'OUTRO') ?? [], [favorites]);

  const tiposDisponiveis: FavoritePlaceTipo[] = useMemo(() => {
    const opts: FavoritePlaceTipo[] = [];
    if (!casa) opts.push('CASA');
    if (!trabalho) opts.push('TRABALHO');
    opts.push('OUTRO');
    return opts;
  }, [casa, trabalho]);

  const filteredSorted = useMemo(() => {
    const termo = search.trim().toLowerCase();
    let list = outros;
    if (termo) {
      list = list.filter((f) =>
        f.label.toLowerCase().includes(termo)
        || f.address.toLowerCase().includes(termo)
        || favoriteCategoriaLabel(f.tipo, f.categoria).toLowerCase().includes(termo));
    }
    const sorted = [...list];
    if (ordenacao === 'USO') sorted.sort((a, b) => b.usageCount - a.usageCount);
    else if (ordenacao === 'RECENTES') sorted.sort((a, b) => new Date(b.lastUsedAt ?? b.createdAt).getTime() - new Date(a.lastUsedAt ?? a.createdAt).getTime());
    else sorted.sort((a, b) => a.label.localeCompare(b.label, 'pt-BR'));
    return sorted;
  }, [outros, search, ordenacao]);

  const handleOpenDetail = useCallback((fav: PassengerFavoritePlaceDto) => {
    navigation.navigate(Routes.PASSENGER_FAVORITE_DETAIL, { id: fav.id });
  }, [navigation]);

  const handleSubmit = async (input: CreateFavoritePlaceInput) => {
    if (editing) await favoritesService.update(editing.id, input);
    else await favoritesService.create(input);
    setSheetVisible(false);
    setEditing(null);
    await load();
  };

  const semFavoritos = favorites && favorites.length === 0;

  return (
    <ScreenBackground>
      <SafeAreaView style={s.container}>
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={s.scroll}>
          <ScreenHeader title="Favoritos" subtitle="Seus destinos mais utilizados." onBack={() => navigation.goBack()} />

          {loading ? (
            <View style={s.centerBox}><ActivityIndicator color={colors.turquoise} /></View>
          ) : failed || !favorites ? (
            <View style={s.centerBox}>
              <Text style={s.stateTitle}>Não foi possível carregar seus favoritos</Text>
              <TouchableOpacity style={s.retryBtn} onPress={() => { setLoading(true); load().finally(() => setLoading(false)); }} activeOpacity={0.85}>
                <Text style={s.retryBtnText}>Tentar novamente</Text>
              </TouchableOpacity>
            </View>
          ) : semFavoritos ? (
            <View style={s.centerBox}>
              <View style={s.emptyIcon}><MapPinOff size={24} color={colors.authTextSecondary} /></View>
              <Text style={s.stateTitle}>Você ainda não possui locais favoritos cadastrados.</Text>
              <TouchableOpacity style={s.retryBtn} onPress={() => { setEditing(null); setSheetVisible(true); }} activeOpacity={0.85}>
                <Text style={s.retryBtnText}>Adicionar Primeiro Favorito</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <>
              <View style={s.searchWrap}>
                <Search size={18} color={colors.authPlaceholder} />
                <TextInput
                  style={s.searchInput}
                  placeholder="Buscar favorito"
                  placeholderTextColor={colors.authPlaceholder}
                  value={search}
                  onChangeText={setSearch}
                  autoCorrect={false}
                  autoCapitalize="none"
                  underlineColorAndroid="transparent"
                  selectionColor={colors.turquoise}
                />
                {search.length > 0 && (
                  <TouchableOpacity onPress={() => setSearch('')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                    <X size={14} color={colors.authTextSecondary} />
                  </TouchableOpacity>
                )}
              </View>

              {(casa || trabalho) && (
                <View style={s.quickRow}>
                  {casa && <QuickFavoriteCard fav={casa} onPress={() => handleOpenDetail(casa)} colors={colors} theme={theme} />}
                  {trabalho && <QuickFavoriteCard fav={trabalho} onPress={() => handleOpenDetail(trabalho)} colors={colors} theme={theme} />}
                </View>
              )}

              {outros.length > 0 && (
                <>
                  <View style={s.sectionHeaderRow}>
                    <Text style={s.sectionTitle}>Outros Favoritos</Text>
                  </View>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chipsRow}>
                    {ORDENACAO_OPTIONS.map((opt) => {
                      const active = ordenacao === opt.key;
                      return (
                        <TouchableOpacity
                          key={opt.key}
                          style={[s.chip, active && { backgroundColor: colors.turquoise }]}
                          onPress={() => setOrdenacao(opt.key)}
                          activeOpacity={0.8}
                        >
                          <Text style={[s.chipText, active && s.chipTextActive]}>{opt.label}</Text>
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>

                  {filteredSorted.length === 0 ? (
                    <Text style={s.emptyHint}>Nenhum favorito encontrado para essa busca.</Text>
                  ) : (
                    filteredSorted.map((fav) => (
                      <FavoriteRow key={fav.id} fav={fav} onPress={() => handleOpenDetail(fav)} colors={colors} theme={theme} />
                    ))
                  )}
                </>
              )}

              <TouchableOpacity
                style={s.addBtn}
                onPress={() => { setEditing(null); setSheetVisible(true); }}
                activeOpacity={0.85}
              >
                <Plus size={16} color={colors.turquoise} />
                <Text style={s.addBtnText}>Adicionar Favorito</Text>
              </TouchableOpacity>
            </>
          )}
        </ScrollView>
      </SafeAreaView>

      <AddFavoriteSheet
        visible={sheetVisible}
        initial={editing}
        tiposDisponiveis={tiposDisponiveis}
        onClose={() => { setSheetVisible(false); setEditing(null); }}
        onSubmit={handleSubmit}
      />
    </ScreenBackground>
  );
}

function QuickFavoriteCard({ fav, onPress, colors, theme }: { fav: PassengerFavoritePlaceDto; onPress: () => void; colors: ThemeColors; theme: ThemeMode }) {
  const s = createStyles(colors, theme);
  const Icon = favoriteIcon(fav.tipo, fav.categoria);
  return (
    <TouchableOpacity style={s.quickCard} onPress={onPress} activeOpacity={0.8}>
      <View style={s.quickIconBadge}><Icon size={20} color={colors.turquoise} /></View>
      <Text style={s.quickLabel}>{fav.label}</Text>
      <Text style={s.quickAddress} numberOfLines={1}>{fav.address}</Text>
    </TouchableOpacity>
  );
}

function FavoriteRow({ fav, onPress, colors, theme }: { fav: PassengerFavoritePlaceDto; onPress: () => void; colors: ThemeColors; theme: ThemeMode }) {
  const s = createStyles(colors, theme);
  const Icon = favoriteIcon(fav.tipo, fav.categoria);
  return (
    <TouchableOpacity style={s.row} onPress={onPress} activeOpacity={0.7}>
      <View style={s.rowIcon}><Icon size={17} color={colors.turquoise} /></View>
      <View style={{ flex: 1 }}>
        <Text style={s.rowTitle}>{fav.label}</Text>
        <Text style={s.rowSub} numberOfLines={1}>{fav.address}</Text>
        <View style={s.rowMetaRow}>
          <View style={s.categoriaBadge}><Text style={s.categoriaBadgeText}>{favoriteCategoriaLabel(fav.tipo, fav.categoria)}</Text></View>
          <Text style={s.rowMeta}>{relativeTime(fav.lastUsedAt)}</Text>
          {fav.usageCount > 0 && <Text style={s.rowMeta}>· {fav.usageCount}x</Text>}
        </View>
      </View>
    </TouchableOpacity>
  );
}

function createStyles(c: ThemeColors, theme: ThemeMode) {
  const textColor = theme === 'gold' ? c.authText : c.text;
  const accentText = theme === 'gold' ? c.authText : c.turquoiseText;
  return StyleSheet.create({
    container: { flex: 1 },
    scroll: { paddingHorizontal: 20, paddingTop: LOGO_SAFE_TOP + 28, paddingBottom: 48 },
    centerBox: { paddingVertical: 60, alignItems: 'center' },
    emptyIcon: { width: 56, height: 56, borderRadius: 28, backgroundColor: c.authSurface + 'B3', alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
    stateTitle: { fontSize: 15, fontWeight: '700', color: textColor, marginBottom: 16, textAlign: 'center', paddingHorizontal: 20 },
    retryBtn: { backgroundColor: c.turquoise, borderRadius: 14, paddingHorizontal: 24, paddingVertical: 14 },
    retryBtnText: { fontSize: 14, fontWeight: '700', color: c.black },

    searchWrap: {
      flexDirection: 'row', alignItems: 'center', gap: 12,
      backgroundColor: c.authSurface + 'B3', borderRadius: 999,
      paddingHorizontal: 18, paddingVertical: 14, marginTop: 6, marginBottom: 30,
      shadowColor: '#000', shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.12, shadowRadius: 12, elevation: 3,
    },
    searchInput: { flex: 1, fontSize: 14, color: textColor, padding: 0, includeFontPadding: false, textAlignVertical: 'center' },

    quickRow: { flexDirection: 'row', gap: 12, marginBottom: 32 },
    quickCard: {
      flex: 1, backgroundColor: c.authSurface + 'CC', borderRadius: 16, borderWidth: 1, borderColor: c.turquoise + '30',
      padding: 14,
    },
    quickIconBadge: { width: 36, height: 36, borderRadius: 18, backgroundColor: c.turquoise + '18', alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
    quickLabel: { fontSize: 13.5, fontWeight: '700', color: textColor, marginBottom: 3 },
    quickAddress: { fontSize: 11, color: c.authTextSecondary },

    sectionHeaderRow: { marginBottom: 14 },
    sectionTitle: { fontSize: 15, fontWeight: '700', color: textColor },

    chipsRow: { gap: 8, paddingRight: 4, marginBottom: 20 },
    chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: c.authSurface + 'A8' },
    chipText: { fontSize: 12, color: c.authTextSecondary, fontWeight: '600' },
    chipTextActive: { color: c.white, fontWeight: '700' },

    emptyHint: { fontSize: 12.5, color: c.authPlaceholder, fontStyle: 'italic', marginBottom: 16 },

    row: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 22 },
    rowIcon: { width: 38, height: 38, borderRadius: 12, backgroundColor: c.authSurface + 'A8', alignItems: 'center', justifyContent: 'center', marginRight: 12, flexShrink: 0 },
    rowTitle: { fontSize: 14.5, fontWeight: '700', color: textColor },
    rowSub: { fontSize: 12, color: c.authTextSecondary, marginTop: 3 },
    rowMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 },
    categoriaBadge: { backgroundColor: c.authSurface + 'A8', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 2 },
    categoriaBadgeText: { fontSize: 10, fontWeight: '700', color: c.authTextSecondary, textTransform: 'uppercase' },
    rowMeta: { fontSize: 11, color: c.authPlaceholder },

    addBtn: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
      borderWidth: 1.5, borderColor: c.turquoise + '50', borderStyle: 'dashed', borderRadius: 14,
      paddingVertical: 15, marginTop: 8,
    },
    addBtnText: { fontSize: 13.5, fontWeight: '700', color: accentText },
  });
}
