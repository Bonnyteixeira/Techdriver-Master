import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, ScrollView, TextInput, ActivityIndicator,
  KeyboardAvoidingView, Platform, Alert, Image, RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useFocusEffect, useRoute } from '@react-navigation/native';
import * as ImagePicker from 'expo-image-picker';
import { File } from 'expo-file-system';
import { Camera, Video as VideoIcon, X, CheckCircle2, FileWarning } from 'lucide-react-native';
import { useTheme, ThemeColors, ThemeMode } from '@shared/theme';
import { ScreenBackground, ScreenHeader, LOGO_SAFE_TOP } from '@shared/components';
import { Routes } from '@navigation/routes';
import {
  complaintsService, Complaint, ComplaintCategory, STATUS_LABEL, PRIORITY_LABEL,
} from './services/complaints.service';

async function toDataUri(uri: string, mime: string): Promise<string> {
  const base64 = await new File(uri).base64();
  return `data:${mime};base64,${base64}`;
}

const PRIORIDADES: ('BAIXA' | 'MEDIA' | 'ALTA')[] = ['BAIXA', 'MEDIA', 'ALTA'];

export default function ComplaintsScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  // F7-08 / TELA-38 — aberta a partir do histórico, já vem ligada à corrida.
  const [corridaId, setCorridaId] = useState<string | null>(route.params?.prefillCorridaId ?? null);
  const { colors, theme } = useTheme();
  const s = useMemo(() => createStyles(colors, theme), [colors, theme]);

  const [categorias, setCategorias] = useState<ComplaintCategory[]>([]);
  const [minhas, setMinhas] = useState<Complaint[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [categoriaId, setCategoriaId] = useState<string | null>(null);
  const [assunto, setAssunto] = useState('');
  const [descricao, setDescricao] = useState('');
  const [prioridade, setPrioridade] = useState<'BAIXA' | 'MEDIA' | 'ALTA'>('MEDIA');
  const [fotos, setFotos] = useState<string[]>([]);
  const [videos, setVideos] = useState<string[]>([]);
  const [enviando, setEnviando] = useState(false);
  const [protocolo, setProtocolo] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [cats, lista] = await Promise.all([complaintsService.listCategories(), complaintsService.list()]);
    setCategorias(cats);
    setMinhas(lista);
  }, []);

  useEffect(() => { load().finally(() => setLoading(false)); }, [load]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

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

  const registrar = async () => {
    if (!categoriaId || !assunto.trim() || !descricao.trim()) return;
    setEnviando(true);
    try {
      const reclamacao = await complaintsService.create({
        categoriaId, assunto: assunto.trim(), descricao: descricao.trim(), prioridade,
        anexos: [...fotos, ...videos],
        corridaId: corridaId ?? undefined,
      });
      setProtocolo(reclamacao.protocolo);
      setCategoriaId(null); setAssunto(''); setDescricao(''); setPrioridade('MEDIA'); setFotos([]); setVideos([]); setCorridaId(null);
      load();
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
            <Text style={s.sentTitle}>Sua reclamação foi registrada com sucesso.</Text>
            <Text style={s.sentProtocolo}>Protocolo {protocolo}</Text>
            <TouchableOpacity style={s.primaryBtn} onPress={() => setProtocolo(null)} activeOpacity={0.85}>
              <Text style={s.primaryBtnText}>Ver minhas reclamações</Text>
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </ScreenBackground>
    );
  }

  return (
    <ScreenBackground>
      <SafeAreaView style={s.container}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
          <ScrollView
            contentContainerStyle={s.scroll}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={colors.turquoise} />}
          >
            <ScreenHeader title="Fazer uma Reclamação" subtitle="Registre uma reclamação formal e acompanhe seu atendimento." onBack={() => navigation.goBack()} />

            <View style={s.infoCard}>
              <Text style={s.infoText}>Todas as reclamações registradas recebem um protocolo único e podem ser acompanhadas diretamente pelo aplicativo.</Text>
            </View>

            {loading ? (
              <View style={s.centerBox}><ActivityIndicator color={colors.turquoise} /></View>
            ) : (
              <>
                {corridaId && (
                  <View style={s.infoCard}>
                    <Text style={s.infoText}>Referente à corrida #{corridaId.slice(0, 8).toUpperCase()}.</Text>
                    <TouchableOpacity onPress={() => setCorridaId(null)} activeOpacity={0.7}>
                      <Text style={[s.infoText, { fontWeight: '700', marginTop: 4 }]}>Não é sobre uma corrida</Text>
                    </TouchableOpacity>
                  </View>
                )}
                <Text style={s.sectionLabel}>Categoria</Text>
                <View style={s.chipsWrap}>
                  {categorias.map((c) => (
                    <TouchableOpacity key={c.id} style={[s.chip, categoriaId === c.id && s.chipActive]} onPress={() => setCategoriaId(c.id)} activeOpacity={0.8}>
                      <Text style={[s.chipText, categoriaId === c.id && s.chipTextActive]}>{c.nome}</Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <Text style={s.sectionLabel}>Assunto</Text>
                <TextInput style={s.input} value={assunto} onChangeText={setAssunto} placeholder="Ex.: Problema no repasse financeiro" placeholderTextColor={colors.authPlaceholder} maxLength={160} />

                <Text style={s.sectionLabel}>Descrição</Text>
                <TextInput
                  style={s.textarea}
                  value={descricao}
                  onChangeText={setDescricao}
                  placeholder="Descreva sua reclamação com o máximo de detalhes possível..."
                  placeholderTextColor={colors.authPlaceholder}
                  multiline
                  numberOfLines={6}
                />

                <Text style={s.sectionLabel}>Prioridade</Text>
                <View style={s.chipsWrap}>
                  {PRIORIDADES.map((p) => (
                    <TouchableOpacity key={p} style={[s.chip, prioridade === p && s.chipActive]} onPress={() => setPrioridade(p)} activeOpacity={0.8}>
                      <Text style={[s.chipText, prioridade === p && s.chipTextActive]}>{PRIORITY_LABEL[p]}</Text>
                    </TouchableOpacity>
                  ))}
                </View>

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
                  style={[s.primaryBtn, (!categoriaId || !assunto.trim() || !descricao.trim() || enviando) && s.primaryBtnDisabled]}
                  onPress={registrar}
                  disabled={!categoriaId || !assunto.trim() || !descricao.trim() || enviando}
                  activeOpacity={0.85}
                >
                  {enviando ? <ActivityIndicator color={colors.black} /> : <Text style={s.primaryBtnText}>Registrar Reclamação</Text>}
                </TouchableOpacity>

                <Text style={[s.sectionLabel, { marginTop: 30 }]}>Minhas Reclamações</Text>
                {minhas.length === 0 ? (
                  <View style={s.emptyBox}>
                    <FileWarning size={22} color={colors.authTextSecondary} />
                    <Text style={s.emptyText}>Você ainda não registrou nenhuma reclamação.</Text>
                  </View>
                ) : (
                  minhas.map((c) => (
                    <TouchableOpacity key={c.id} style={s.card} onPress={() => navigation.navigate(Routes.DRIVER_COMPLAINT_DETAIL, { id: c.id })} activeOpacity={0.85}>
                      <View style={s.cardHeaderRow}>
                        <Text style={s.cardProtocolo}>{c.protocolo}</Text>
                        <View style={s.statusBadge}><Text style={s.statusBadgeText}>{STATUS_LABEL[c.status]}</Text></View>
                      </View>
                      {!!c.subcategoria && <Text style={s.cardCategoria}>{c.subcategoria}</Text>}
                      <Text style={s.cardAssunto} numberOfLines={1}>{c.subject}</Text>
                      <Text style={s.cardData}>{new Date(c.createdAt).toLocaleDateString('pt-BR')}</Text>
                    </TouchableOpacity>
                  ))
                )}
              </>
            )}

            <View style={{ height: 24 }} />
          </ScrollView>
        </KeyboardAvoidingView>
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
    centerBox: { paddingVertical: 40, alignItems: 'center' },

    infoCard: {
      backgroundColor: c.turquoise + '14', borderWidth: 1, borderColor: c.turquoise + '40',
      borderRadius: 14, padding: 14, marginBottom: 6,
    },
    infoText: { fontSize: 12, color: textColor, lineHeight: 18 },

    sectionLabel: {
      fontSize: 11, fontWeight: '700', color: c.authTextSecondary,
      textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 10, marginTop: 20,
    },

    chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    chip: {
      paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999,
      backgroundColor: c.authSurface + 'CC', borderWidth: 1, borderColor: c.authBorder,
    },
    chipActive: { backgroundColor: c.turquoise, borderColor: c.turquoise },
    chipText: { fontSize: 12, fontWeight: '700', color: c.authTextSecondary },
    chipTextActive: { color: c.black },

    input: {
      backgroundColor: c.authSurface + 'CC', borderWidth: 1, borderColor: c.authBorder,
      borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 14, color: textColor,
    },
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

    emptyBox: { alignItems: 'center', gap: 8, paddingVertical: 20 },
    emptyText: { fontSize: 13, color: c.authTextSecondary, textAlign: 'center' },

    card: {
      backgroundColor: c.authSurface + 'CC', borderWidth: 1, borderColor: c.authBorder,
      borderRadius: 14, padding: 14, marginBottom: 10,
    },
    cardHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    cardProtocolo: { fontSize: 12, fontWeight: '700', color: accentText },
    statusBadge: { backgroundColor: c.authBorder, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 },
    statusBadgeText: { fontSize: 10, fontWeight: '700', color: textColor },
    cardCategoria: { fontSize: 11, color: c.authTextSecondary, marginTop: 6 },
    cardAssunto: { fontSize: 14, fontWeight: '600', color: textColor, marginTop: 2 },
    cardData: { fontSize: 11, color: c.authTextSecondary, marginTop: 6 },

    sentWrap: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', paddingBottom: 100 },
    sentTitle: { fontSize: 18, fontWeight: '800', color: textColor, marginTop: 18, textAlign: 'center', paddingHorizontal: 20 },
    sentProtocolo: { fontSize: 14, fontWeight: '700', color: accentText, marginTop: 10 },
  });
}
