import React, { useCallback, useMemo, useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, ScrollView, ActivityIndicator, RefreshControl, Alert, Modal, Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { Camera, Image as ImageIcon, X } from 'lucide-react-native';
import { useTheme, ThemeColors, ThemeMode } from '@shared/theme';
import { ScreenBackground, ScreenHeader, LOGO_SAFE_TOP } from '@shared/components';
import { useImagePicker } from '@modules/driver-registration/hooks/useImagePicker';
import { useHideStatusBarOnVisible } from '@shared/hooks/useHideStatusBarOnVisible';
import { vehiclePhotosService, montarSlots, resumoSlots, SlotFoto } from './vehiclePhotos.service';

// TELA-40 — DRIVER_VEHICLE_PHOTOS: fotos da galeria do veículo (traseira,
// laterais, interna — posições da plataforma). O motorista vê e envia ou
// substitui cada posição; a foto principal do cadastro e a remoção ficam com
// a administração. Erro de carga é estado próprio, nunca "sem fotos".
export default function VehiclePhotosScreen() {
  const navigation = useNavigation<any>();
  const { colors, theme } = useTheme();
  const s = useMemo(() => createStyles(colors, theme), [colors, theme]);
  const { pick } = useImagePicker({ variant: 'document', quality: 0.6 });

  const [slots, setSlots] = useState<SlotFoto[]>([]);
  const [loading, setLoading] = useState(true);
  const [erro, setErro] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [enviandoTipo, setEnviandoTipo] = useState<string | null>(null);
  const [abrindoId, setAbrindoId] = useState<string | null>(null);
  const [viewer, setViewer] = useState<{ rotulo: string; uri: string } | null>(null);
  useHideStatusBarOnVisible(!!viewer);

  const load = useCallback(async () => {
    try {
      const [posicoes, fotos] = await Promise.all([vehiclePhotosService.posicoes(), vehiclePhotosService.listar()]);
      setSlots(montarSlots(posicoes, fotos));
      setErro(false);
    } catch {
      setErro(true);
    }
  }, []);

  useFocusEffect(useCallback(() => { load().finally(() => setLoading(false)); }, [load]));

  const enviar = useCallback(async (slot: SlotFoto, source: 'camera' | 'gallery') => {
    const uri = await pick(source);
    if (!uri) return;
    setEnviandoTipo(slot.tipo);
    try {
      await vehiclePhotosService.enviar(slot.tipo, uri);
      await load();
    } catch (err: any) {
      Alert.alert('Foto do veículo', err?.response?.data?.message ?? 'Não foi possível enviar a foto agora. Tente novamente.');
    } finally {
      setEnviandoTipo(null);
    }
  }, [pick, load]);

  const escolherOrigem = useCallback((slot: SlotFoto) => {
    Alert.alert(slot.rotulo, slot.foto ? 'Substituir a foto desta posição' : 'Enviar a foto desta posição', [
      { text: 'Tirar foto', onPress: () => void enviar(slot, 'camera') },
      { text: 'Escolher da galeria', onPress: () => void enviar(slot, 'gallery') },
      { text: 'Cancelar', style: 'cancel' },
    ]);
  }, [enviar]);

  const abrir = useCallback(async (slot: SlotFoto) => {
    if (!slot.foto) return;
    setAbrindoId(slot.foto.id);
    try {
      setViewer({ rotulo: slot.rotulo, uri: await vehiclePhotosService.arquivo(slot.foto.id) });
    } catch {
      Alert.alert('Foto indisponível', 'Não foi possível abrir a foto agora.');
    } finally {
      setAbrindoId(null);
    }
  }, []);

  return (
    <ScreenBackground>
      <SafeAreaView style={s.container}>
        <ScrollView
          contentContainerStyle={s.scroll}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} tintColor={colors.turquoise} />}
        >
          <ScreenHeader
            title="Fotos do veículo"
            subtitle={loading || erro ? undefined : `${resumoSlots(slots)} posições com foto`}
            onBack={() => navigation.goBack()}
          />

          {loading ? (
            <ActivityIndicator color={colors.turquoise} style={{ marginTop: 40 }} />
          ) : erro ? (
            <View style={s.empty}>
              <Text style={s.emptyText}>Não foi possível carregar as fotos do veículo.</Text>
              <TouchableOpacity style={s.primaryBtn} onPress={() => { setLoading(true); load().finally(() => setLoading(false)); }}>
                <Text style={s.primaryBtnText}>Tentar novamente</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <>
              {slots.map((slot) => (
                <View key={slot.tipo} style={s.card}>
                  <TouchableOpacity style={s.thumb} onPress={() => void abrir(slot)} disabled={!slot.foto || abrindoId === slot.foto?.id} activeOpacity={0.8}>
                    {abrindoId && abrindoId === slot.foto?.id
                      ? <ActivityIndicator color={colors.turquoise} />
                      : <ImageIcon size={22} color={slot.foto ? colors.turquoise : colors.authTextSecondary} />}
                  </TouchableOpacity>
                  <View style={{ flex: 1 }}>
                    <Text style={s.cardTitle}>{slot.rotulo}</Text>
                    <Text style={s.cardHint}>
                      {slot.foto ? `Enviada em ${new Date(slot.foto.atualizadaEm).toLocaleDateString('pt-BR')}` : 'Sem foto'}
                    </Text>
                  </View>
                  <TouchableOpacity style={s.actionBtn} onPress={() => escolherOrigem(slot)} disabled={enviandoTipo !== null} activeOpacity={0.85}>
                    {enviandoTipo === slot.tipo
                      ? <ActivityIndicator color={colors.black} />
                      : (<><Camera size={15} color={colors.black} /><Text style={s.actionText}>{slot.foto ? 'Trocar' : 'Enviar'}</Text></>)}
                  </TouchableOpacity>
                </View>
              ))}
              <Text style={s.info}>A foto principal do cadastro é alterada pela sua franquia. Fotos em JPG, PNG ou WEBP, até 3 MB.</Text>
            </>
          )}
        </ScrollView>
      </SafeAreaView>

      <Modal visible={!!viewer} transparent animationType="fade" onRequestClose={() => setViewer(null)}>
        <View style={s.viewerBackdrop}>
          <TouchableOpacity style={s.viewerClose} onPress={() => setViewer(null)} activeOpacity={0.8}>
            <X size={22} color="#fff" />
          </TouchableOpacity>
          {viewer && <Image source={{ uri: viewer.uri }} style={s.viewerImage} resizeMode="contain" />}
          {viewer && <Text style={s.viewerLabel}>{viewer.rotulo}</Text>}
        </View>
      </Modal>
    </ScreenBackground>
  );
}

function createStyles(c: ThemeColors, theme: ThemeMode) {
  const textColor = theme === 'gold' ? c.authText : c.text;
  return StyleSheet.create({
    container: { flex: 1 },
    scroll: { paddingHorizontal: 20, paddingTop: LOGO_SAFE_TOP + 28, paddingBottom: 40 },
    empty: { alignItems: 'center', paddingVertical: 48, gap: 16 },
    emptyText: { fontSize: 14, color: c.authTextSecondary, textAlign: 'center' },
    card: {
      flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 10,
      backgroundColor: c.authSurface + 'CC', borderRadius: 16, borderWidth: 1, borderColor: c.authBorder, padding: 14,
    },
    thumb: {
      width: 48, height: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center',
      borderWidth: 1, borderColor: c.authBorder,
    },
    cardTitle: { fontSize: 14, fontWeight: '700', color: textColor },
    cardHint: { fontSize: 12, color: c.authTextSecondary, marginTop: 2 },
    actionBtn: {
      flexDirection: 'row', alignItems: 'center', gap: 6, minWidth: 84, justifyContent: 'center',
      backgroundColor: c.turquoise, borderRadius: 12, paddingVertical: 9, paddingHorizontal: 12,
    },
    actionText: { fontSize: 13, fontWeight: '700', color: c.black },
    info: { fontSize: 12, color: c.authTextSecondary, marginTop: 8, lineHeight: 17 },
    primaryBtn: { backgroundColor: c.turquoise, borderRadius: 12, paddingVertical: 12, paddingHorizontal: 20, alignItems: 'center' },
    primaryBtnText: { fontSize: 14, fontWeight: '700', color: c.black },
    viewerBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.92)', alignItems: 'center', justifyContent: 'center', padding: 20 },
    viewerClose: { position: 'absolute', top: LOGO_SAFE_TOP, right: 20, padding: 8 },
    viewerImage: { width: '100%', height: '75%' },
    viewerLabel: { color: '#fff', marginTop: 12, fontSize: 14, fontWeight: '600' },
  });
}
