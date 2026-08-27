import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, TextInput, ActivityIndicator, Alert, Image } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import * as ImagePicker from 'expo-image-picker';
import { File } from 'expo-file-system';
import { Camera, ImagePlus, Video as VideoIcon, X, CheckCircle2 } from 'lucide-react-native';
import { useTheme, ThemeColors, ThemeMode } from '@shared/theme';
import { ScreenBackground, ScreenHeader, LOGO_SAFE_TOP } from '@shared/components';
import { Routes } from '@navigation/routes';
import { useAuth } from '@core/auth/AuthContext';
import { createSosService, OccurrenceType, OCCURRENCE_TYPE_LABEL } from './sos.service';
import { driverLocationService } from '@modules/driver/services/driverLocation.service';

const TIPOS = Object.keys(OCCURRENCE_TYPE_LABEL) as OccurrenceType[];

async function toDataUri(uri: string, mime: string): Promise<string> {
  const base64 = await new File(uri).base64();
  return `data:${mime};base64,${base64}`;
}

export default function ReportOccurrenceScreen() {
  const navigation = useNavigation<any>();
  const { colors, theme } = useTheme();
  const s = createStyles(colors, theme);
  const { user } = useAuth();
  const isDriver = user?.role === 'driver';
  const sosService = useMemo(() => createSosService(isDriver ? 'motoristas' : 'passengers'), [isDriver]);
  const historyRoute = isDriver ? Routes.DRIVER_SOS_HISTORY : Routes.PASSENGER_SOS_HISTORY;

  const [tipo, setTipo] = useState<OccurrenceType | null>(null);
  const [descricao, setDescricao] = useState('');
  const [fotos, setFotos] = useState<string[]>([]);
  const [videos, setVideos] = useState<string[]>([]);
  const [enviando, setEnviando] = useState(false);
  const [protocolo, setProtocolo] = useState<string | null>(null);

  const adicionarFoto = async () => {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (permission.status !== 'granted') return Alert.alert('Permissão necessária', 'Autorize a câmera para anexar uma foto.');
    const result = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.8 });
    if (result.canceled || !result.assets[0]) return;
    const uri = await toDataUri(result.assets[0].uri, 'image/jpeg');
    setFotos((prev) => [...prev, uri]);
  };

  const adicionarVideo = async () => {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (permission.status !== 'granted') return Alert.alert('Permissão necessária', 'Autorize a câmera para anexar um vídeo.');
    const result = await ImagePicker.launchCameraAsync({ mediaTypes: ['videos'], quality: 0.6, videoMaxDuration: 30 });
    if (result.canceled || !result.assets[0]) return;
    const uri = await toDataUri(result.assets[0].uri, 'video/mp4');
    setVideos((prev) => [...prev, uri]);
  };

  const enviar = async () => {
    if (!tipo || !descricao.trim()) return;
    setEnviando(true);
    try {
      const coords = await driverLocationService.getCurrentPositionSafe();
      const occ = await sosService.createOccurrence({
        tipo, descricao: descricao.trim(),
        lat: coords?.latitude, lng: coords?.longitude,
        fotos, videos,
      });
      setProtocolo(occ.numero);
    } catch (err: any) {
      Alert.alert('Não foi possível registrar', err?.response?.data?.message ?? 'Tente novamente em instantes.');
    } finally {
      setEnviando(false);
    }
  };

  if (protocolo) {
    return (
      <ScreenBackground>
        <SafeAreaView style={s.container}>
          <View style={[s.scroll, s.sentWrap]}>
            <CheckCircle2 size={56} color={colors.success} />
            <Text style={s.sentTitle}>Ocorrência registrada</Text>
            <Text style={s.sentProtocolo}>Protocolo {protocolo}</Text>
            <Text style={s.sentBody}>Sua ocorrência foi enviada para a Central de Segurança e já pode ser acompanhada no histórico.</Text>
            <TouchableOpacity style={s.primaryBtn} onPress={() => navigation.navigate(historyRoute)} activeOpacity={0.85}>
              <Text style={s.primaryBtnText}>Ver histórico</Text>
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </ScreenBackground>
    );
  }

  return (
    <ScreenBackground>
      <SafeAreaView style={s.container}>
        <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          <ScreenHeader title="Registrar Ocorrência" onBack={() => navigation.goBack()} />

          <Text style={s.sectionLabel}>Categoria</Text>
          <View style={s.chipsWrap}>
            {TIPOS.map((t) => (
              <TouchableOpacity key={t} style={[s.chip, tipo === t && s.chipActive]} onPress={() => setTipo(t)} activeOpacity={0.8}>
                <Text style={[s.chipText, tipo === t && s.chipTextActive]}>{OCCURRENCE_TYPE_LABEL[t]}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={s.sectionLabel}>Descrição</Text>
          <TextInput
            style={s.textarea}
            value={descricao}
            onChangeText={setDescricao}
            placeholder="Descreva o que aconteceu com o máximo de detalhes possível..."
            placeholderTextColor={colors.authPlaceholder}
            multiline
            numberOfLines={6}
          />

          <Text style={s.sectionLabel}>Anexos (opcional)</Text>
          <View style={s.attachRow}>
            <TouchableOpacity style={s.attachBtn} onPress={adicionarFoto} activeOpacity={0.8}>
              <Camera size={18} color={colors.turquoise} />
              <Text style={s.attachBtnText}>Foto</Text>
            </TouchableOpacity>
            <TouchableOpacity style={s.attachBtn} onPress={adicionarVideo} activeOpacity={0.8}>
              <VideoIcon size={18} color={colors.turquoise} />
              <Text style={s.attachBtnText}>Vídeo</Text>
            </TouchableOpacity>
          </View>

          {fotos.length > 0 && (
            <View style={s.thumbRow}>
              {fotos.map((uri, i) => (
                <View key={i} style={s.thumbWrap}>
                  <Image source={{ uri }} style={s.thumb} />
                  <TouchableOpacity style={s.thumbRemove} onPress={() => setFotos((prev) => prev.filter((_, idx) => idx !== i))}>
                    <X size={12} color="#fff" />
                  </TouchableOpacity>
                </View>
              ))}
            </View>
          )}
          {videos.length > 0 && (
            <View style={s.videoListWrap}>
              {videos.map((_, i) => (
                <View key={i} style={s.videoRow}>
                  <VideoIcon size={14} color={colors.turquoise} />
                  <Text style={s.videoRowText}>Vídeo {i + 1} anexado</Text>
                  <TouchableOpacity onPress={() => setVideos((prev) => prev.filter((_, idx) => idx !== i))}>
                    <X size={14} color={colors.authTextSecondary} />
                  </TouchableOpacity>
                </View>
              ))}
            </View>
          )}

          <TouchableOpacity
            style={[s.primaryBtn, (!tipo || !descricao.trim() || enviando) && s.primaryBtnDisabled]}
            onPress={enviar}
            disabled={!tipo || !descricao.trim() || enviando}
            activeOpacity={0.85}
          >
            {enviando ? <ActivityIndicator color={colors.black} /> : <Text style={s.primaryBtnText}>Registrar Ocorrência</Text>}
          </TouchableOpacity>

          <View style={{ height: 24 }} />
        </ScrollView>
      </SafeAreaView>
    </ScreenBackground>
  );
}

function createStyles(c: ThemeColors, theme: ThemeMode) {
  const textColor = theme === 'gold' ? c.authText : c.text;
  const accentText = theme === 'gold' ? c.authText : c.turquoiseText;
  return StyleSheet.create({
    container: { flex: 1 },
    scroll: { paddingHorizontal: 20, paddingTop: LOGO_SAFE_TOP + 28, paddingBottom: 16 },

    sectionLabel: {
      fontSize: 11, fontWeight: '700', color: c.authTextSecondary,
      textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 10, marginTop: 18,
    },

    chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    chip: {
      paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999,
      backgroundColor: c.authSurface + 'CC', borderWidth: 1, borderColor: c.authBorder,
    },
    chipActive: { backgroundColor: c.turquoise, borderColor: c.turquoise },
    chipText: { fontSize: 12, fontWeight: '700', color: c.authTextSecondary },
    chipTextActive: { color: c.black },

    textarea: {
      backgroundColor: c.authSurface + 'CC', borderWidth: 1, borderColor: c.authBorder,
      borderRadius: 14, padding: 14, fontSize: 14, color: textColor, minHeight: 120, textAlignVertical: 'top',
    },

    attachRow: { flexDirection: 'row', gap: 10 },
    attachBtn: {
      flexDirection: 'row', alignItems: 'center', gap: 8,
      borderWidth: 1, borderColor: c.authBorder, backgroundColor: c.authSurface + 'CC',
      borderRadius: 12, paddingHorizontal: 16, paddingVertical: 12,
    },
    attachBtnText: { fontSize: 13, fontWeight: '700', color: accentText },

    thumbRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
    thumbWrap: { position: 'relative' },
    thumb: { width: 64, height: 64, borderRadius: 10, backgroundColor: c.authSurface },
    thumbRemove: {
      position: 'absolute', top: -6, right: -6, width: 20, height: 20, borderRadius: 10,
      backgroundColor: c.error, alignItems: 'center', justifyContent: 'center',
    },

    videoListWrap: { marginTop: 12, gap: 8 },
    videoRow: {
      flexDirection: 'row', alignItems: 'center', gap: 8,
      backgroundColor: c.authSurface + 'CC', borderWidth: 1, borderColor: c.authBorder,
      borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10,
    },
    videoRowText: { flex: 1, fontSize: 12, color: textColor },

    primaryBtn: { backgroundColor: c.turquoise, borderRadius: 14, paddingVertical: 15, alignItems: 'center', marginTop: 26 },
    primaryBtnDisabled: { opacity: 0.5 },
    primaryBtnText: { fontSize: 15, fontWeight: '800', color: c.black },

    sentWrap: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', paddingBottom: 100 },
    sentTitle: { fontSize: 20, fontWeight: '800', color: textColor, marginTop: 18 },
    sentProtocolo: { fontSize: 14, fontWeight: '700', color: accentText, marginTop: 6 },
    sentBody: { fontSize: 13, color: c.authTextSecondary, textAlign: 'center', marginTop: 10, lineHeight: 20, paddingHorizontal: 20 },
  });
}
