import React, { useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, ScrollView,
  Image, Alert, KeyboardAvoidingView, Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import * as ImagePicker from 'expo-image-picker';
import { useThemedStyles, ThemeColors } from '@shared/theme';
import { Routes } from '@navigation/routes';
import DevNavBar from '@shared/components/DevNavBar/DevNavBar';

type DocMeta = { title: string; guidelines: string[] };

const DOC_META: Record<string, DocMeta> = {
  cnh: {
    title: 'CNH (Carteira de Motorista)',
    guidelines: ['Categoria B ou superior', 'Foto nítida do documento completo', 'CNH dentro do prazo de validade'],
  },
  selfie_cnh: {
    title: 'Selfie com a CNH',
    guidelines: ['Rosto e CNH visíveis na mesma foto', 'Documento aberto na página da foto', 'Boa iluminação, sem reflexos'],
  },
  background: {
    title: 'Certidão de antecedentes',
    guidelines: ['Emitida há menos de 90 dias', 'Emitida pela Secretaria de Segurança Pública', 'Todas as páginas visíveis'],
  },
  address: {
    title: 'Comprovante de residência',
    guidelines: ['Conta de luz, água ou gás', 'Emitido nos últimos 3 meses', 'Nome do motorista ou familiar direto'],
  },
  photo: {
    title: 'Foto de perfil',
    guidelines: ['Rosto centralizado e bem iluminado', 'Fundo branco ou claro', 'Sem óculos escuros ou bonés'],
  },
  cpf: {
    title: 'CPF',
    guidelines: ['Cartão físico do CPF ou comprovante da Receita Federal', 'Número do CPF visível', 'Sem rasuras'],
  },
};

type Phase = 'select' | 'preview' | 'done';

export default function UploadDocumentScreen() {
  const navigation = useNavigation<any>();
  const s = useThemedStyles(createStyles);
  const route = useRoute<any>();
  const docId = (route.params?.docId as string) ?? 'cnh';
  const meta = DOC_META[docId] ?? DOC_META.cnh;

  const [phase, setPhase] = useState<Phase>('select');
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const handlePickGallery = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permissão necessária', 'Ative o acesso à galeria nas configurações.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      quality: 0.85,
    });
    if (!result.canceled && result.assets[0]) {
      setImageUri(result.assets[0].uri);
      setPhase('preview');
    }
  };

  const handlePickCamera = async () => {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permissão necessária', 'Ative o acesso à câmera nas configurações.');
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      quality: 0.85,
    });
    if (!result.canceled && result.assets[0]) {
      setImageUri(result.assets[0].uri);
      setPhase('preview');
    }
  };

  const handleUpload = () => {
    setUploading(true);
    setTimeout(() => {
      setUploading(false);
      setPhase('done');
    }, 1200);
  };

  const handleRetry = () => {
    setImageUri(null);
    setPhase('select');
  };

  // ─── Done ───────────────────────────────────────────────────────────────────
  if (phase === 'done') {
    return (
      <SafeAreaView style={s.container}>
        <View style={s.header}>
          <TouchableOpacity style={s.backBtn} onPress={() => navigation.goBack()} activeOpacity={0.7}>
            <Text style={s.backArrow}>‹</Text>
          </TouchableOpacity>
          <Text style={s.title}>Enviar documento</Text>
          <View style={s.backBtn} />
        </View>

        <View style={s.doneWrap}>
          <View style={s.doneIconWrap}>
            <Text style={s.doneIcon}>✓</Text>
          </View>
          <Text style={s.doneTitle}>Documento enviado!</Text>
          <Text style={s.doneSub}>
            {meta.title} foi enviado para análise. Nossa equipe verificará em até 2 dias úteis.
          </Text>
          <TouchableOpacity
            style={s.doneBtn}
            onPress={() => navigation.navigate(Routes.DRIVER_DOCUMENTS)}
            activeOpacity={0.85}
          >
            <Text style={s.doneBtnText}>Ver meus documentos</Text>
          </TouchableOpacity>
        </View>

        <DevNavBar
          label="Upload Doc"
          onPrev={() => navigation.navigate(Routes.DRIVER_DOCUMENTS)}
          onNext={() => navigation.navigate(Routes.DRIVER_DOCUMENTS)}
        />
      </SafeAreaView>
    );
  }

  // ─── Preview ─────────────────────────────────────────────────────────────────
  if (phase === 'preview' && imageUri) {
    return (
      <SafeAreaView style={s.container}>
        <View style={s.header}>
          <TouchableOpacity style={s.backBtn} onPress={handleRetry} activeOpacity={0.7}>
            <Text style={s.backArrow}>‹</Text>
          </TouchableOpacity>
          <Text style={s.title}>Confirmar envio</Text>
          <View style={s.backBtn} />
        </View>

        <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
          <View style={s.section}>
            <Text style={s.sectionTitle}>Pré-visualização</Text>
            <View style={s.previewCard}>
              <Image source={{ uri: imageUri }} style={s.previewImage} resizeMode="cover" />
            </View>
            <Text style={s.previewHint}>
              Verifique se o documento está nítido, sem cortes e com todas as informações legíveis antes de enviar.
            </Text>
          </View>

          <View style={[s.section, { marginBottom: 40 }]}>
            <TouchableOpacity
              style={[s.uploadBtn, uploading && s.uploadBtnDisabled]}
              onPress={handleUpload}
              disabled={uploading}
              activeOpacity={0.85}
            >
              <Text style={s.uploadBtnText}>{uploading ? 'Enviando...' : 'Confirmar e enviar'}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={s.retryBtn} onPress={handleRetry} activeOpacity={0.75}>
              <Text style={s.retryBtnText}>Escolher outra foto</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>

        <DevNavBar
          label="Upload Doc"
          onPrev={() => navigation.navigate(Routes.DRIVER_DOCUMENTS)}
          onNext={() => navigation.navigate(Routes.DRIVER_DOCUMENTS)}
        />
      </SafeAreaView>
    );
  }

  // ─── Select ──────────────────────────────────────────────────────────────────
  return (
    <SafeAreaView style={s.container}>
      <View style={s.header}>
        <TouchableOpacity style={s.backBtn} onPress={() => navigation.goBack()} activeOpacity={0.7}>
          <Text style={s.backArrow}>‹</Text>
        </TouchableOpacity>
        <Text style={s.title}>Enviar documento</Text>
        <View style={s.backBtn} />
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>

          <View style={s.docNameCard}>
            <Text style={s.docNameLabel}>Documento</Text>
            <Text style={s.docName}>{meta.title}</Text>
          </View>

          {/* Pick source */}
          <View style={s.section}>
            <Text style={s.sectionTitle}>Selecionar arquivo</Text>
            <TouchableOpacity style={s.sourceBtn} onPress={handlePickCamera} activeOpacity={0.8}>
              <Text style={s.sourceBtnIcon}>📷</Text>
              <View style={s.sourceBtnInfo}>
                <Text style={s.sourceBtnTitle}>Tirar foto agora</Text>
                <Text style={s.sourceBtnSub}>Use a câmera do celular</Text>
              </View>
              <Text style={s.sourceBtnChevron}>›</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[s.sourceBtn, { marginTop: 10 }]} onPress={handlePickGallery} activeOpacity={0.8}>
              <Text style={s.sourceBtnIcon}>🖼️</Text>
              <View style={s.sourceBtnInfo}>
                <Text style={s.sourceBtnTitle}>Escolher da galeria</Text>
                <Text style={s.sourceBtnSub}>Selecione uma foto existente</Text>
              </View>
              <Text style={s.sourceBtnChevron}>›</Text>
            </TouchableOpacity>
          </View>

          {/* Guidelines */}
          <View style={[s.section, { marginBottom: 40 }]}>
            <Text style={s.sectionTitle}>Requisitos</Text>
            <View style={s.guidelinesCard}>
              {meta.guidelines.map((g, i) => (
                <View key={i} style={[s.guidelineRow, i < meta.guidelines.length - 1 && s.guidelineBorder]}>
                  <View style={s.guidelineDot} />
                  <Text style={s.guidelineText}>{g}</Text>
                </View>
              ))}
            </View>
          </View>

        </ScrollView>
      </KeyboardAvoidingView>

      <DevNavBar
        label="Upload Doc"
        onPrev={() => navigation.navigate(Routes.DRIVER_DOCUMENTS)}
        onNext={() => navigation.navigate(Routes.DRIVER_DOCUMENTS)}
      />
    </SafeAreaView>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.authBg },
  header: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 16, paddingVertical: 14,
    borderBottomWidth: 1, borderBottomColor: colors.authBorder,
  },
  backBtn: { width: 40, alignItems: 'center' },
  backArrow: { fontSize: 28, color: colors.turquoise, lineHeight: 32, fontWeight: '300' },
  title: { flex: 1, textAlign: 'center', fontSize: 17, fontWeight: '700', color: colors.text },

  scroll: { paddingBottom: 16 },

  docNameCard: {
    marginHorizontal: 20, marginTop: 20,
    backgroundColor: colors.authSurface,
    borderRadius: 14, borderWidth: 1, borderColor: colors.authBorder,
    padding: 16,
  },
  docNameLabel: { fontSize: 11, fontWeight: '700', color: colors.authTextSecondary, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 6 },
  docName: { fontSize: 16, fontWeight: '700', color: colors.text },

  section: { paddingHorizontal: 20, paddingTop: 20 },
  sectionTitle: {
    fontSize: 11, fontWeight: '700', color: colors.authTextSecondary,
    textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 12,
  },

  sourceBtn: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: colors.authSurface,
    borderRadius: 14, borderWidth: 1, borderColor: colors.authBorder,
    padding: 16,
  },
  sourceBtnIcon: { fontSize: 24, marginRight: 14 },
  sourceBtnInfo: { flex: 1 },
  sourceBtnTitle: { fontSize: 15, fontWeight: '600', color: colors.text, marginBottom: 2 },
  sourceBtnSub: { fontSize: 12, color: colors.authTextSecondary },
  sourceBtnChevron: { fontSize: 22, color: colors.authTextSecondary, fontWeight: '300' },

  guidelinesCard: {
    backgroundColor: colors.authSurface,
    borderRadius: 14, borderWidth: 1, borderColor: colors.authBorder, overflow: 'hidden',
  },
  guidelineRow: { flexDirection: 'row', alignItems: 'flex-start', padding: 14 },
  guidelineBorder: { borderBottomWidth: 1, borderBottomColor: colors.authBorder },
  guidelineDot: {
    width: 6, height: 6, borderRadius: 3,
    backgroundColor: colors.turquoise, marginRight: 10, marginTop: 5, flexShrink: 0,
  },
  guidelineText: { flex: 1, fontSize: 13, color: colors.authTextSecondary, lineHeight: 20 },

  // Preview
  previewCard: {
    borderRadius: 16, overflow: 'hidden',
    borderWidth: 1, borderColor: colors.authBorder,
  },
  previewImage: { width: '100%', height: 260 },
  previewHint: { fontSize: 13, color: colors.authTextSecondary, marginTop: 12, lineHeight: 20 },

  uploadBtn: {
    backgroundColor: colors.turquoise, borderRadius: 14,
    paddingVertical: 16, alignItems: 'center',
    shadowColor: colors.turquoise, shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35, shadowRadius: 12, elevation: 8,
    marginBottom: 12,
  },
  uploadBtnDisabled: { opacity: 0.6 },
  uploadBtnText: { fontSize: 16, fontWeight: '700', color: colors.black },
  retryBtn: {
    borderRadius: 14, paddingVertical: 15, alignItems: 'center',
    borderWidth: 1.5, borderColor: colors.authBorder,
  },
  retryBtnText: { fontSize: 15, fontWeight: '600', color: colors.authTextSecondary },

  // Done
  doneWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
  doneIconWrap: {
    width: 72, height: 72, borderRadius: 36,
    backgroundColor: colors.success + '20',
    borderWidth: 2, borderColor: colors.success + '40',
    alignItems: 'center', justifyContent: 'center', marginBottom: 20,
  },
  doneIcon: { fontSize: 34, color: colors.success },
  doneTitle: { fontSize: 22, fontWeight: '800', color: colors.text, marginBottom: 12 },
  doneSub: { fontSize: 14, color: colors.authTextSecondary, textAlign: 'center', lineHeight: 22, marginBottom: 32 },
  doneBtn: {
    backgroundColor: colors.turquoise, borderRadius: 14,
    paddingVertical: 15, paddingHorizontal: 40,
  },
  doneBtnText: { fontSize: 15, fontWeight: '700', color: colors.black },
  });
}
