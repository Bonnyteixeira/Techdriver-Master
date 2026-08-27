import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, ActivityIndicator, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import { Navigation, Pencil, Trash2, CalendarClock, History, Hash } from 'lucide-react-native';
import { useTheme, ThemeColors, ThemeMode } from '@shared/theme';
import { ScreenBackground, ScreenHeader, LOGO_SAFE_TOP } from '@shared/components';
import { Routes } from '@navigation/routes';
import { favoritesService } from './favorites.service';
import { PassengerFavoritePlaceDto, CreateFavoritePlaceInput } from './favorites.types';
import { favoriteIcon, favoriteCategoriaLabel } from './favoriteMeta';
import FavoritePinMap from './FavoritePinMap';
import AddFavoriteSheet from './AddFavoriteSheet';
import { RideRequestPrefillParams } from '../rides/RideRequestScreen';

const fmtDataCompleta = (iso: string) => new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' });
const fmtDataHora = (iso: string) => `${new Date(iso).toLocaleDateString('pt-BR')} às ${new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;

export default function FavoriteDetailScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const favoriteId: string = route.params?.id;
  const { colors, theme } = useTheme();
  const s = createStyles(colors, theme);
  const textColor = theme === 'gold' ? colors.authText : colors.text;

  const [fav, setFav] = useState<PassengerFavoritePlaceDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [editSheetVisible, setEditSheetVisible] = useState(false);
  const [requesting, setRequesting] = useState(false);

  const load = useCallback(async () => {
    try {
      const list = await favoritesService.list();
      const found = list.find((f) => f.id === favoriteId) ?? null;
      setFav(found);
      setFailed(!found);
    } catch {
      setFailed(true);
    }
  }, [favoriteId]);

  useEffect(() => { load().finally(() => setLoading(false)); }, [load]);

  const handleSolicitarCorrida = async () => {
    if (!fav) return;
    setRequesting(true);
    favoritesService.registrarUso(fav.id).catch(() => {});
    const prefill: RideRequestPrefillParams = {
      prefillDestination: { address: fav.address, lat: fav.lat, lng: fav.lng },
    };
    navigation.navigate(Routes.PASSENGER_RIDE_REQUEST, prefill);
    setRequesting(false);
  };

  const handleEditSubmit = async (input: CreateFavoritePlaceInput) => {
    if (!fav) return;
    await favoritesService.update(fav.id, input);
    setEditSheetVisible(false);
    await load();
  };

  const handleDelete = () => {
    if (!fav) return;
    Alert.alert('Excluir favorito', `Remover "${fav.label}" dos seus favoritos?`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Excluir', style: 'destructive', onPress: async () => {
          try { await favoritesService.remove(fav.id); navigation.goBack(); }
          catch (e: any) { Alert.alert('Não foi possível excluir', e?.response?.data?.message ?? 'Tente novamente.'); }
        },
      },
    ]);
  };

  if (loading) {
    return (
      <ScreenBackground>
        <SafeAreaView style={s.container}>
          <View style={s.centerBox}><ActivityIndicator color={colors.turquoise} /></View>
        </SafeAreaView>
      </ScreenBackground>
    );
  }

  if (failed || !fav) {
    return (
      <ScreenBackground>
        <SafeAreaView style={s.container}>
          <ScreenHeader title="Favorito" onBack={() => navigation.goBack()} />
          <View style={s.centerBox}>
            <Text style={s.stateTitle}>Não foi possível carregar este favorito</Text>
            <TouchableOpacity style={s.retryBtn} onPress={() => { setLoading(true); load().finally(() => setLoading(false)); }} activeOpacity={0.85}>
              <Text style={s.retryBtnText}>Tentar novamente</Text>
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </ScreenBackground>
    );
  }

  const Icon = favoriteIcon(fav.tipo, fav.categoria);

  return (
    <ScreenBackground>
      <SafeAreaView style={s.container}>
        <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
          <ScreenHeader title={fav.label} subtitle={favoriteCategoriaLabel(fav.tipo, fav.categoria)} onBack={() => navigation.goBack()} />

          <View style={s.heroRow}>
            <View style={s.heroIcon}><Icon size={22} color={colors.turquoise} /></View>
            <View style={{ flex: 1 }}>
              <Text style={s.heroLabel}>{fav.label}</Text>
              <Text style={s.heroAddress}>{fav.address}</Text>
            </View>
          </View>

          <FavoritePinMap lat={fav.lat} lng={fav.lng} />

          {!!fav.observacoes && (
            <View style={s.notesCard}>
              <Text style={s.notesTitle}>Observações</Text>
              <Text style={s.notesText}>{fav.observacoes}</Text>
            </View>
          )}

          <View style={s.detailGrid}>
            <DetailItem icon={Hash} label="Coordenadas" value={`${fav.lat.toFixed(6)}, ${fav.lng.toFixed(6)}`} colors={colors} textColor={textColor} />
            <DetailItem icon={CalendarClock} label="Criado em" value={fmtDataCompleta(fav.createdAt)} colors={colors} textColor={textColor} />
            <DetailItem icon={History} label="Última utilização" value={fav.lastUsedAt ? fmtDataHora(fav.lastUsedAt) : 'Nunca utilizado'} colors={colors} textColor={textColor} />
            <DetailItem icon={Navigation} label="Utilizações" value={`${fav.usageCount}x`} colors={colors} textColor={textColor} />
          </View>

          <TouchableOpacity style={s.primaryBtn} onPress={handleSolicitarCorrida} disabled={requesting} activeOpacity={0.85}>
            {requesting ? <ActivityIndicator color={colors.black} /> : (
              <>
                <Navigation size={16} color={colors.black} />
                <Text style={s.primaryBtnText}>Solicitar Corrida</Text>
              </>
            )}
          </TouchableOpacity>

          <View style={s.actionsRow}>
            <TouchableOpacity style={s.actionCard} onPress={() => setEditSheetVisible(true)} activeOpacity={0.8}>
              <Pencil size={16} color={colors.turquoise} />
              <Text style={s.actionCardText}>Editar</Text>
            </TouchableOpacity>
            <TouchableOpacity style={s.actionCard} onPress={handleDelete} activeOpacity={0.8}>
              <Trash2 size={16} color={colors.error} />
              <Text style={[s.actionCardText, { color: colors.error }]}>Excluir</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </SafeAreaView>

      <AddFavoriteSheet
        visible={editSheetVisible}
        initial={fav}
        tiposDisponiveis={[fav.tipo]}
        onClose={() => setEditSheetVisible(false)}
        onSubmit={handleEditSubmit}
      />
    </ScreenBackground>
  );
}

function DetailItem({ icon: Icon, label, value, colors, textColor }: { icon: any; label: string; value: string; colors: ThemeColors; textColor?: string }) {
  return (
    <View style={{ width: '50%', flexDirection: 'row', alignItems: 'center', marginBottom: 14, paddingRight: 8 }}>
      <Icon size={13} color={colors.authTextSecondary} style={{ marginRight: 7 }} />
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 10, color: colors.authPlaceholder }}>{label}</Text>
        <Text style={{ fontSize: 12.5, fontWeight: '600', color: textColor ?? colors.text }} numberOfLines={1}>{value}</Text>
      </View>
    </View>
  );
}

function createStyles(c: ThemeColors, theme: ThemeMode) {
  const textColor = theme === 'gold' ? c.authText : c.text;
  return StyleSheet.create({
    container: { flex: 1 },
    scroll: { paddingHorizontal: 20, paddingTop: LOGO_SAFE_TOP + 28, paddingBottom: 40 },
    centerBox: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24 },
    stateTitle: { fontSize: 15, fontWeight: '700', color: textColor, marginBottom: 16, textAlign: 'center' },
    retryBtn: { backgroundColor: c.turquoise, borderRadius: 12, paddingHorizontal: 20, paddingVertical: 11 },
    retryBtnText: { fontSize: 13, fontWeight: '700', color: c.black },

    heroRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 18 },
    heroIcon: { width: 46, height: 46, borderRadius: 16, backgroundColor: c.turquoise + '18', alignItems: 'center', justifyContent: 'center', marginRight: 14, flexShrink: 0 },
    heroLabel: { fontSize: 17, fontWeight: '800', color: textColor, marginBottom: 3 },
    heroAddress: { fontSize: 12.5, color: c.authTextSecondary },

    notesCard: {
      backgroundColor: c.authSurface + 'A8', borderRadius: 14, borderWidth: 1, borderColor: c.authBorder,
      padding: 14, marginTop: 16,
    },
    notesTitle: { fontSize: 10.5, fontWeight: '700', color: c.authTextSecondary, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 6 },
    notesText: { fontSize: 13, color: textColor, lineHeight: 19 },

    detailGrid: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 22 },

    primaryBtn: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
      backgroundColor: c.turquoise, borderRadius: 14, paddingVertical: 16, marginTop: 8,
      shadowColor: c.turquoise, shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.35, shadowRadius: 12, elevation: 8,
    },
    primaryBtnText: { fontSize: 15, fontWeight: '700', color: c.black },

    actionsRow: { flexDirection: 'row', gap: 10, marginTop: 14 },
    actionCard: {
      flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
      backgroundColor: c.authSurface + 'A8', borderRadius: 14, borderWidth: 1, borderColor: c.authBorder,
      paddingVertical: 14,
    },
    actionCardText: { fontSize: 13, fontWeight: '700', color: textColor },
  });
}
