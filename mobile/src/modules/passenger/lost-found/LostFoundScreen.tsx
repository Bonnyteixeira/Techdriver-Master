import React, { useCallback, useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, ScrollView,
  TextInput, KeyboardAvoidingView, Platform, ActivityIndicator, Alert, Image, RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute, useFocusEffect } from '@react-navigation/native';
import * as ImagePicker from 'expo-image-picker';
import { File } from 'expo-file-system';
import {
  Camera, Image as ImageIcon, X, CheckCircle2, PackageSearch, User, Phone, Mail, ChevronRight, ArrowRight,
} from 'lucide-react-native';
import { useTheme, ThemeColors, ThemeMode } from '@shared/theme';
import { ScreenBackground, ScreenHeader, LOGO_SAFE_TOP } from '@shared/components';
import { useAuth } from '@core/auth/AuthContext';
import { Routes } from '@navigation/routes';
import { lostFoundService, LostItem, LostItemCategory, STAGE_LABEL } from './services/lost-found.service';
import { historyService } from '../history/history.service';
import { RideCardData, mapCorridaToCard } from '../history/history.types';

type Phase = 'form' | 'done';
type Anexo = { uri: string; nome: string };

const DESCRICAO_MIN = 10;

const STAGE_COLOR_KEY: Record<string, 'turquoise' | 'success' | 'authTextSecondary'> = {
  ABERTO: 'turquoise',
  EM_ANALISE: 'turquoise',
  MOTORISTA_NOTIFICADO: 'turquoise',
  OBJETO_ENCONTRADO: 'success',
  EM_DEVOLUCAO: 'success',
  CONCLUIDO: 'success',
  ENCERRADO: 'authTextSecondary',
};

async function toDataUri(uri: string): Promise<string> {
  const base64 = await new File(uri).base64();
  return `data:image/jpeg;base64,${base64}`;
}

export default function LostFoundScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { user } = useAuth();
  const { colors, theme } = useTheme();
  const s = createStyles(colors, theme);
  const accentText = theme === 'gold' ? colors.authText : colors.turquoiseText;

  const [phase, setPhase] = useState<Phase>('form');
  const [categorias, setCategorias] = useState<LostItemCategory[]>([]);
  const [loadingCategorias, setLoadingCategorias] = useState(true);

  const [categoriaId, setCategoriaId] = useState<string | null>(null);
  const [corridas, setCorridas] = useState<RideCardData[]>([]);
  const [loadingCorridas, setLoadingCorridas] = useState(true);
  const [corridaId, setCorridaId] = useState<string | null>(route.params?.prefillCorridaId ?? null);
  const [descricao, setDescricao] = useState('');
  const [anexos, setAnexos] = useState<Anexo[]>([]);
  const [errors, setErrors] = useState<{ categoria?: string; corrida?: string; descricao?: string }>({});
  const [sending, setSending] = useState(false);
  const [protocolo, setProtocolo] = useState<string | null>(null);
  const [novoId, setNovoId] = useState<string | null>(null);

  const [meus, setMeus] = useState<LostItem[]>([]);
  const [loadingMeus, setLoadingMeus] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const [cats, historico, lista] = await Promise.all([
      lostFoundService.listCategories().catch(() => []),
      historyService.getMinhas({}, 1, 8).catch(() => ({ data: [] as any[], meta: { total: 0, page: 1, limit: 8, totalPages: 1 } })),
      lostFoundService.list().catch(() => []),
    ]);
    setCategorias(cats);
    // Só corridas com motorista associado podem virar um protocolo de objeto
    // perdido — é o motorista quem recebe a notificação automática (ver
    // createLostItemSelfPassageiro no backend, que rejeita corridas sem
    // motoristaId).
    setCorridas(historico.data.map(mapCorridaToCard).filter((r) => !!r.motoristaId));
    setMeus(lista);
  }, []);

  useEffect(() => {
    load().finally(() => { setLoadingCategorias(false); setLoadingCorridas(false); setLoadingMeus(false); });
  }, [load]);
  useFocusEffect(useCallback(() => { lostFoundService.list().then(setMeus).catch(() => {}); }, []));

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
    const uri = await toDataUri(result.assets[0].uri);
    setAnexos((prev) => [...prev, { uri, nome: 'Foto' }]);
  };

  const adicionarDaGaleria = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (permission.status !== 'granted') return Alert.alert('Permissão necessária', 'Autorize o acesso às fotos para anexar uma imagem.');
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
    if (result.canceled || !result.assets[0]) return;
    const uri = await toDataUri(result.assets[0].uri);
    setAnexos((prev) => [...prev, { uri, nome: 'Imagem' }]);
  };

  const removerAnexo = (index: number) => setAnexos((prev) => prev.filter((_, i) => i !== index));

  const handleSubmit = async () => {
    const errs: typeof errors = {};
    if (!categoriaId) errs.categoria = 'Selecione o tipo de objeto';
    if (!corridaId) errs.corrida = 'Selecione a corrida em que esqueceu o objeto';
    if (descricao.trim().length < DESCRICAO_MIN) errs.descricao = `Descreva o objeto com pelo menos ${DESCRICAO_MIN} caracteres`;
    if (Object.keys(errs).length) { setErrors(errs); return; }

    setSending(true);
    try {
      const registrado = await lostFoundService.create({
        categoriaId: categoriaId!,
        corridaId: corridaId!,
        descricao: descricao.trim(),
        anexos: anexos.map((a) => a.uri),
      });
      setProtocolo(registrado.protocolo);
      setNovoId(registrado.id);
      setPhase('done');
      lostFoundService.list().then(setMeus).catch(() => {});
    } catch (err: any) {
      Alert.alert('Objeto perdido', err?.response?.data?.message ?? 'Não foi possível registrar seu objeto perdido agora. Tente novamente.');
    } finally {
      setSending(false);
    }
  };

  const handleNovoRelato = () => {
    setPhase('form');
    setCategoriaId(null); setCorridaId(null); setDescricao(''); setAnexos([]); setErrors({});
    setProtocolo(null); setNovoId(null);
  };

  if (phase === 'done') {
    return (
      <ScreenBackground>
        <SafeAreaView style={s.container}>
          <View style={[s.scroll, s.doneWrap]}>
            <View style={s.doneIconWrap}><CheckCircle2 size={40} color={colors.success} /></View>
            <Text style={s.doneTitle}>Seu objeto perdido foi registrado com sucesso.</Text>
            <Text style={s.doneSub}>Notificamos automaticamente o motorista da corrida. Você pode acompanhar tudo por aqui, na Central de Objetos Perdidos.</Text>
            <Text style={s.doneProtocol}>Protocolo {protocolo}</Text>
            <TouchableOpacity
              style={s.primaryBtn}
              onPress={() => novoId && navigation.navigate(Routes.PASSENGER_LOST_ITEM_DETAIL, { id: novoId })}
              activeOpacity={0.85}
            >
              <Text style={s.primaryBtnText}>Acompanhar Protocolo</Text>
            </TouchableOpacity>
            <TouchableOpacity style={s.secondaryBtn} onPress={() => navigation.navigate(Routes.PASSENGER_HOME)} activeOpacity={0.8}>
              <Text style={s.secondaryBtnText}>Voltar ao Menu</Text>
            </TouchableOpacity>
            <TouchableOpacity style={{ marginTop: 18 }} onPress={handleNovoRelato} activeOpacity={0.7}>
              <Text style={s.newLink}>Registrar outro objeto perdido</Text>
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
            <ScreenHeader title="Objetos Perdidos" subtitle="Registre o objeto esquecido e notificamos o motorista da corrida." onBack={() => navigation.goBack()} />

            {loadingCategorias ? (
              <View style={{ paddingVertical: 40, alignItems: 'center' }}><ActivityIndicator color={colors.turquoise} /></View>
            ) : (
              <>
                {/* Etapa 1 — Tipo de objeto */}
                <Text style={s.sectionTitle}>Tipo de objeto</Text>
                {errors.categoria ? <Text style={s.errorText}>{errors.categoria}</Text> : null}
                <View style={s.catGrid}>
                  {categorias.map((cat) => {
                    const isSelected = categoriaId === cat.id;
                    return (
                      <TouchableOpacity
                        key={cat.id}
                        style={[s.catCard, isSelected && s.catCardSelected]}
                        onPress={() => { setCategoriaId(cat.id); setErrors((e) => ({ ...e, categoria: undefined })); }}
                        activeOpacity={0.75}
                      >
                        <Text style={[s.catLabel, isSelected && s.catLabelSelected]}>{cat.nome}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                {/* Etapa 2 — Corrida (obrigatória) */}
                <Text style={s.sectionTitle}>Em qual corrida você esqueceu o objeto?</Text>
                {errors.corrida ? <Text style={s.errorText}>{errors.corrida}</Text> : null}
                {loadingCorridas ? (
                  <ActivityIndicator color={colors.turquoise} style={{ marginTop: 12 }} />
                ) : corridas.length === 0 ? (
                  <View style={s.emptyBox}>
                    <Text style={s.emptyText}>Você ainda não possui corridas no histórico para vincular um objeto perdido.</Text>
                  </View>
                ) : (
                  corridas.map((ride) => {
                    const selected = corridaId === ride.id;
                    return (
                      <TouchableOpacity
                        key={ride.id}
                        style={[s.rideCard, selected && s.rideOptionSelected]}
                        onPress={() => { setCorridaId(ride.id); setErrors((e) => ({ ...e, corrida: undefined })); }}
                        activeOpacity={0.75}
                      >
                        <Text style={[s.rideDate, selected && s.rideOptionTextSelected]}>{ride.horaTexto ? `${new Date(ride.dataReferencia ?? '').toLocaleDateString('pt-BR')} · ${ride.horaTexto}` : ''}</Text>
                        <View style={s.rideRouteRow}>
                          <Text style={[s.rideRoute, selected && s.rideOptionTextSelected]} numberOfLines={1}>{ride.origemEndereco}</Text>
                          <ArrowRight size={11} color={selected ? colors.turquoise : colors.authPlaceholder} style={{ marginHorizontal: 6 }} />
                          <Text style={[s.rideRoute, selected && s.rideOptionTextSelected]} numberOfLines={1}>{ride.destinoEndereco}</Text>
                        </View>
                        {!!ride.motoristaNome && <Text style={[s.rideMotorista, selected && s.rideOptionTextSelected]}>Motorista: {ride.motoristaNome}</Text>}
                      </TouchableOpacity>
                    );
                  })
                )}

                {/* Etapa 3 — Descrição */}
                <Text style={s.sectionTitle}>Descreva o objeto</Text>
                <TextInput
                  style={[s.textarea, errors.descricao ? s.textareaError : null]}
                  value={descricao}
                  onChangeText={(v) => { setDescricao(v); setErrors((e) => ({ ...e, descricao: undefined })); }}
                  placeholder="Cor, marca, características que ajudem a identificar..."
                  placeholderTextColor={colors.authPlaceholder}
                  multiline
                  numberOfLines={5}
                  textAlignVertical="top"
                  autoCapitalize="sentences"
                />
                <View style={s.charRow}>
                  {errors.descricao ? <Text style={s.errorText}>{errors.descricao}</Text> : <View />}
                  <Text style={[s.charCount, descricao.trim().length >= DESCRICAO_MIN && s.charCountOk]}>{descricao.length} caracteres</Text>
                </View>

                {/* Fotos */}
                <Text style={s.sectionTitle}>Fotos (opcional)</Text>
                <View style={s.attachRow}>
                  <TouchableOpacity style={s.attachBtn} onPress={adicionarFoto} activeOpacity={0.8}>
                    <Camera size={17} color={colors.turquoise} />
                    <Text style={s.attachBtnText}>Foto</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={s.attachBtn} onPress={adicionarDaGaleria} activeOpacity={0.8}>
                    <ImageIcon size={17} color={colors.turquoise} />
                    <Text style={s.attachBtnText}>Galeria</Text>
                  </TouchableOpacity>
                </View>
                {anexos.length > 0 && (
                  <View style={s.anexosWrap}>
                    {anexos.map((a, i) => (
                      <View key={i} style={s.anexoChip}>
                        <Image source={{ uri: a.uri }} style={s.anexoThumb} />
                        <Text style={s.anexoNome} numberOfLines={1}>{a.nome}</Text>
                        <TouchableOpacity onPress={() => removerAnexo(i)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                          <X size={13} color={colors.authTextSecondary} />
                        </TouchableOpacity>
                      </View>
                    ))}
                  </View>
                )}

                {/* Contato */}
                <Text style={s.sectionTitle}>Contato</Text>
                <View style={s.contactCard}>
                  <View style={s.contactRow}><User size={14} color={colors.authTextSecondary} /><Text style={s.contactText}>{user?.name ?? '—'}</Text></View>
                  <View style={s.contactRow}><Phone size={14} color={colors.authTextSecondary} /><Text style={s.contactText}>{user?.phone ?? '—'}</Text></View>
                  <View style={s.contactRow}><Mail size={14} color={colors.authTextSecondary} /><Text style={s.contactText}>{user?.email ?? '—'}</Text></View>
                </View>

                <TouchableOpacity
                  style={[s.submitBtn, sending && s.submitBtnDisabled]}
                  onPress={handleSubmit}
                  disabled={sending}
                  activeOpacity={0.85}
                >
                  {sending ? <ActivityIndicator color={colors.black} /> : <Text style={s.submitBtnText}>Registrar Objeto Perdido</Text>}
                </TouchableOpacity>

                {/* Meus Relatos */}
                <Text style={[s.sectionTitle, { marginTop: 36 }]}>Meus Relatos</Text>
                {loadingMeus ? (
                  <ActivityIndicator color={colors.turquoise} style={{ marginTop: 12 }} />
                ) : meus.length === 0 ? (
                  <View style={s.emptyBox}>
                    <PackageSearch size={22} color={colors.authTextSecondary} />
                    <Text style={s.emptyText}>Você ainda não registrou nenhum objeto perdido.</Text>
                  </View>
                ) : (
                  meus.map((item) => {
                    const colorKey = STAGE_COLOR_KEY[item.lostItemStage ?? 'ABERTO'];
                    const stageColor = colorKey === 'turquoise' ? accentText : colors[colorKey];
                    return (
                      <TouchableOpacity
                        key={item.id}
                        style={s.ticketRow}
                        onPress={() => navigation.navigate(Routes.PASSENGER_LOST_ITEM_DETAIL, { id: item.id })}
                        activeOpacity={0.75}
                      >
                        <View style={{ flex: 1 }}>
                          <View style={s.ticketTopRow}>
                            <Text style={s.ticketProtocolo}>{item.protocolo}</Text>
                            <View style={[s.statusDot, { backgroundColor: stageColor }]} />
                            <Text style={[s.ticketStatus, { color: stageColor }]}>{item.lostItemStage ? STAGE_LABEL[item.lostItemStage] : '—'}</Text>
                          </View>
                          <Text style={s.ticketSubject} numberOfLines={1}>{item.subcategoria ?? item.subject}</Text>
                          <Text style={s.ticketDate}>{new Date(item.createdAt).toLocaleDateString('pt-BR')}</Text>
                        </View>
                        <ChevronRight size={16} color={colors.authPlaceholder} />
                      </TouchableOpacity>
                    );
                  })
                )}

                <View style={{ height: 24 }} />
              </>
            )}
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

    sectionTitle: {
      fontSize: 11, fontWeight: '700', color: c.authTextSecondary,
      textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 12, marginTop: 26,
    },
    errorText: { fontSize: 12, color: c.error, marginBottom: 8 },

    catGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    catCard: {
      width: '47%', backgroundColor: c.authSurface + 'CC',
      borderRadius: 14, borderWidth: 1.5, borderColor: c.authBorder,
      paddingVertical: 14, paddingHorizontal: 12, alignItems: 'center',
    },
    catCardSelected: { borderColor: c.turquoise, backgroundColor: c.turquoise + '10' },
    catLabel: { fontSize: 12, fontWeight: '600', color: c.authTextSecondary, textAlign: 'center' },
    catLabelSelected: { color: accentText },

    rideOptionSelected: { borderColor: c.turquoise, backgroundColor: c.turquoise + '10' },
    rideOptionTextSelected: { color: accentText },

    rideCard: {
      backgroundColor: c.authSurface + 'CC', borderRadius: 14, borderWidth: 1.5, borderColor: c.authBorder,
      padding: 13, marginBottom: 10,
    },
    rideDate: { fontSize: 10.5, color: c.authPlaceholder, marginBottom: 6, fontWeight: '600' },
    rideRouteRow: { flexDirection: 'row', alignItems: 'center' },
    rideRoute: { fontSize: 12.5, color: textColor, fontWeight: '600', flexShrink: 1 },
    rideMotorista: { fontSize: 11.5, color: c.authTextSecondary, marginTop: 6 },

    textarea: {
      backgroundColor: c.authSurface + 'CC',
      borderWidth: 1, borderColor: c.authBorder,
      borderRadius: 14, paddingHorizontal: 16, paddingVertical: 14,
      fontSize: 14, color: textColor, minHeight: 110, lineHeight: 21,
    },
    textareaError: { borderColor: c.error },
    charRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 6 },
    charCount: { fontSize: 12, color: c.authPlaceholder },
    charCountOk: { color: c.success },

    attachRow: { flexDirection: 'row', gap: 10 },
    attachBtn: {
      flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
      borderWidth: 1, borderColor: c.authBorder, backgroundColor: c.authSurface + 'CC',
      borderRadius: 12, paddingVertical: 12,
    },
    attachBtnText: { fontSize: 12.5, fontWeight: '700', color: accentText },

    anexosWrap: { gap: 8, marginTop: 12 },
    anexoChip: {
      flexDirection: 'row', alignItems: 'center', gap: 8,
      backgroundColor: c.authSurface + 'CC', borderWidth: 1, borderColor: c.authBorder,
      borderRadius: 10, paddingHorizontal: 10, paddingVertical: 8,
    },
    anexoThumb: { width: 28, height: 28, borderRadius: 6, backgroundColor: c.authBg },
    anexoNome: { flex: 1, fontSize: 12, color: textColor },

    contactCard: {
      backgroundColor: c.authSurface + 'A8', borderRadius: 14, borderWidth: 1, borderColor: c.authBorder,
      padding: 14, gap: 10,
    },
    contactRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    contactText: { fontSize: 13, color: textColor, fontWeight: '500' },

    submitBtn: {
      backgroundColor: c.turquoise, borderRadius: 14,
      paddingVertical: 16, alignItems: 'center', marginTop: 28,
      shadowColor: c.turquoise, shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.35, shadowRadius: 12, elevation: 8,
    },
    submitBtnDisabled: { opacity: 0.6 },
    submitBtnText: { fontSize: 16, fontWeight: '700', color: c.black },

    emptyBox: { alignItems: 'center', gap: 8, paddingVertical: 20 },
    emptyText: { fontSize: 13, color: c.authTextSecondary, textAlign: 'center' },

    ticketRow: {
      flexDirection: 'row', alignItems: 'center',
      backgroundColor: c.authSurface + 'A8', borderWidth: 1, borderColor: c.authBorder,
      borderRadius: 14, padding: 14, marginBottom: 10,
    },
    ticketTopRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    ticketProtocolo: { fontSize: 12, fontWeight: '700', color: accentText, marginRight: 4 },
    statusDot: { width: 6, height: 6, borderRadius: 3 },
    ticketStatus: { fontSize: 10.5, fontWeight: '700', textTransform: 'uppercase' },
    ticketSubject: { fontSize: 14, fontWeight: '600', color: textColor, marginTop: 4 },
    ticketDate: { fontSize: 11, color: c.authTextSecondary, marginTop: 4 },

    doneWrap: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', paddingBottom: 60 },
    doneIconWrap: {
      width: 80, height: 80, borderRadius: 40,
      backgroundColor: c.success + '20', borderWidth: 2, borderColor: c.success + '40',
      alignItems: 'center', justifyContent: 'center', marginBottom: 22,
    },
    doneTitle: { fontSize: 19, fontWeight: '800', color: textColor, marginBottom: 12, textAlign: 'center' },
    doneSub: { fontSize: 13.5, color: c.authTextSecondary, textAlign: 'center', lineHeight: 20, marginBottom: 18, paddingHorizontal: 8 },
    doneProtocol: {
      fontSize: 14, color: accentText, fontWeight: '700',
      backgroundColor: c.turquoise + '14',
      paddingHorizontal: 18, paddingVertical: 10, borderRadius: 12, marginBottom: 32,
    },
    primaryBtn: {
      alignSelf: 'stretch', backgroundColor: c.turquoise, borderRadius: 14,
      paddingVertical: 16, alignItems: 'center', marginBottom: 12,
    },
    primaryBtnText: { fontSize: 15, fontWeight: '700', color: c.black },
    secondaryBtn: {
      alignSelf: 'stretch', borderRadius: 14, borderWidth: 1.5, borderColor: c.authBorder,
      paddingVertical: 15, alignItems: 'center',
    },
    secondaryBtnText: { fontSize: 14, fontWeight: '700', color: textColor },
    newLink: { fontSize: 13, color: c.authTextSecondary, textDecorationLine: 'underline' },
  });
}
