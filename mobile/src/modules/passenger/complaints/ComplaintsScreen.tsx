import React, { useCallback, useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, ScrollView,
  TextInput, KeyboardAvoidingView, Platform, ActivityIndicator, Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useTheme, ThemeColors } from '@shared/theme';
import { complaintsService, ComplaintCategory } from './services/complaints.service';

type Phase = 'form' | 'done';

export default function ComplaintsScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { colors } = useTheme();
  const s = createStyles(colors);

  const [phase, setPhase] = useState<Phase>('form');
  const [categorias, setCategorias] = useState<ComplaintCategory[]>([]);
  const [loadingCategorias, setLoadingCategorias] = useState(true);

  const [category, setCategory] = useState<string | null>(null);
  const [assunto, setAssunto] = useState<string>(route.params?.prefillAssunto ?? '');
  const [description, setDescription] = useState<string>(route.params?.prefillDescricao ?? '');
  const [errors, setErrors] = useState<{ category?: string; assunto?: string; description?: string }>({});
  const [sending, setSending] = useState(false);
  const [protocolo, setProtocolo] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const cats = await complaintsService.listCategories();
      setCategorias(cats);
    } catch {
      setCategorias([]);
    } finally {
      setLoadingCategorias(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleSubmit = async () => {
    const errs: typeof errors = {};
    if (!category) errs.category = 'Selecione uma categoria';
    if (!assunto.trim()) errs.assunto = 'Informe um assunto';
    if (description.trim().length < 20) errs.description = 'Descreva com pelo menos 20 caracteres';
    if (Object.keys(errs).length) { setErrors(errs); return; }

    setSending(true);
    try {
      const reclamacao = await complaintsService.create({
        categoriaId: category!,
        assunto: assunto.trim(),
        descricao: description.trim(),
      });
      setProtocolo(reclamacao.protocolo);
      setPhase('done');
    } catch (err: any) {
      Alert.alert('Reclamação', err?.response?.data?.message ?? 'Não foi possível registrar sua reclamação agora. Tente novamente.');
    } finally {
      setSending(false);
    }
  };

  if (phase === 'done') {
    return (
      <SafeAreaView style={s.container}>
        <View style={s.header}>
          <TouchableOpacity style={s.backBtn} onPress={() => navigation.goBack()} activeOpacity={0.7}>
            <Text style={s.backArrow}>‹</Text>
          </TouchableOpacity>
          <Text style={s.title}>Reclamação</Text>
          <View style={s.backBtn} />
        </View>

        <View style={s.doneWrap}>
          <View style={s.doneIconWrap}>
            <Text style={s.doneIcon}>✓</Text>
          </View>
          <Text style={s.doneTitle}>Reclamação enviada!</Text>
          <Text style={s.doneSub}>
            Recebemos sua mensagem. Nossa equipe entrará em contato em até 2 dias úteis pelo e-mail cadastrado.
          </Text>
          <Text style={s.doneProtocol}>Protocolo: {protocolo}</Text>
          <TouchableOpacity style={s.doneBtn} onPress={() => navigation.goBack()} activeOpacity={0.85}>
            <Text style={s.doneBtnText}>Voltar ao início</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={s.container}>
      <View style={s.header}>
        <TouchableOpacity style={s.backBtn} onPress={() => navigation.goBack()} activeOpacity={0.7}>
          <Text style={s.backArrow}>‹</Text>
        </TouchableOpacity>
        <Text style={s.title}>Reclamação</Text>
        <View style={s.backBtn} />
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>

          <Text style={s.intro}>
            Descreva seu problema com detalhes. Respondemos em até 2 dias úteis.
          </Text>

          {loadingCategorias ? (
            <View style={{ paddingVertical: 30, alignItems: 'center' }}><ActivityIndicator color={colors.turquoise} /></View>
          ) : (
            <>
              <View style={s.section}>
                <Text style={s.sectionTitle}>Categoria</Text>
                {errors.category ? <Text style={s.errorText}>{errors.category}</Text> : null}
                <View style={s.catGrid}>
                  {categorias.map((cat) => {
                    const isSelected = category === cat.id;
                    return (
                      <TouchableOpacity
                        key={cat.id}
                        style={[s.catCard, isSelected && s.catCardSelected]}
                        onPress={() => {
                          setCategory(cat.id);
                          setErrors((e) => ({ ...e, category: undefined }));
                        }}
                        activeOpacity={0.75}
                      >
                        <Text style={[s.catLabel, isSelected && s.catLabelSelected]}>{cat.nome}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              <View style={s.section}>
                <Text style={s.sectionTitle}>Assunto</Text>
                {errors.assunto ? <Text style={s.errorText}>{errors.assunto}</Text> : null}
                <TextInput
                  style={s.input}
                  value={assunto}
                  onChangeText={(v) => { setAssunto(v); setErrors((e) => ({ ...e, assunto: undefined })); }}
                  placeholder="Ex.: Cobrança indevida na corrida de ontem"
                  placeholderTextColor={colors.authPlaceholder}
                  maxLength={160}
                />
              </View>

              <View style={s.section}>
                <Text style={s.sectionTitle}>Descrição</Text>
                <TextInput
                  style={[s.textarea, errors.description ? s.textareaError : null]}
                  value={description}
                  onChangeText={(v) => {
                    setDescription(v);
                    setErrors((e) => ({ ...e, description: undefined }));
                  }}
                  placeholder="Descreva o que aconteceu com o máximo de detalhes possível..."
                  placeholderTextColor={colors.authPlaceholder}
                  multiline
                  numberOfLines={6}
                  textAlignVertical="top"
                  autoCapitalize="sentences"
                />
                <View style={s.charRow}>
                  {errors.description ? (
                    <Text style={s.errorText}>{errors.description}</Text>
                  ) : (
                    <View />
                  )}
                  <Text style={[s.charCount, description.length >= 20 && s.charCountOk]}>
                    {description.length} / 20 min
                  </Text>
                </View>
              </View>

              <View style={[s.section, { marginBottom: 40 }]}>
                <TouchableOpacity
                  style={[s.submitBtn, sending && s.submitBtnDisabled]}
                  onPress={handleSubmit}
                  disabled={sending}
                  activeOpacity={0.85}
                >
                  {sending ? <ActivityIndicator color={colors.black} /> : <Text style={s.submitBtnText}>Enviar reclamação</Text>}
                </TouchableOpacity>
              </View>
            </>
          )}

        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: c.authBg },
    header: {
      flexDirection: 'row', alignItems: 'center',
      paddingHorizontal: 16, paddingVertical: 14,
      borderBottomWidth: 1, borderBottomColor: c.authBorder,
    },
    backBtn: { width: 40, alignItems: 'center' },
    backArrow: { fontSize: 28, color: c.turquoise, lineHeight: 32, fontWeight: '300' },
    title: { flex: 1, textAlign: 'center', fontSize: 17, fontWeight: '700', color: c.text },

    scroll: { paddingBottom: 16 },
    intro: {
      fontSize: 14, color: c.authTextSecondary,
      paddingHorizontal: 20, paddingTop: 20, lineHeight: 21,
    },

    section: { paddingHorizontal: 20, paddingTop: 20 },
    sectionTitle: {
      fontSize: 11, fontWeight: '700', color: c.authTextSecondary,
      textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 12,
    },

    catGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    catCard: {
      width: '47%', backgroundColor: c.authSurface,
      borderRadius: 14, borderWidth: 1.5, borderColor: c.authBorder,
      paddingVertical: 14, paddingHorizontal: 12, alignItems: 'center',
    },
    catCardSelected: { borderColor: c.turquoise, backgroundColor: c.turquoise + '10' },
    catLabel: { fontSize: 12, fontWeight: '600', color: c.authTextSecondary, textAlign: 'center' },
    catLabelSelected: { color: c.turquoise },

    input: {
      backgroundColor: c.authSurface,
      borderWidth: 1, borderColor: c.authBorder,
      borderRadius: 14, paddingHorizontal: 16, paddingVertical: 13,
      fontSize: 14, color: c.text,
    },

    textarea: {
      backgroundColor: c.authSurface,
      borderWidth: 1, borderColor: c.authBorder,
      borderRadius: 14, paddingHorizontal: 16, paddingVertical: 14,
      fontSize: 14, color: c.text, minHeight: 130, lineHeight: 21,
    },
    textareaError: { borderColor: c.error },
    charRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 6 },
    charCount: { fontSize: 12, color: c.authPlaceholder },
    charCountOk: { color: c.success },
    errorText: { fontSize: 12, color: c.error, marginBottom: 4 },

    submitBtn: {
      backgroundColor: c.turquoise, borderRadius: 14,
      paddingVertical: 16, alignItems: 'center',
      shadowColor: c.turquoise, shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.35, shadowRadius: 12, elevation: 8,
    },
    submitBtnDisabled: { opacity: 0.6 },
    submitBtnText: { fontSize: 16, fontWeight: '700', color: c.black },

    doneWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
    doneIconWrap: {
      width: 72, height: 72, borderRadius: 36,
      backgroundColor: c.success + '20',
      borderWidth: 2, borderColor: c.success + '40',
      alignItems: 'center', justifyContent: 'center', marginBottom: 20,
    },
    doneIcon: { fontSize: 34, color: c.success },
    doneTitle: { fontSize: 22, fontWeight: '800', color: c.text, marginBottom: 12 },
    doneSub: { fontSize: 14, color: c.authTextSecondary, textAlign: 'center', lineHeight: 22, marginBottom: 16 },
    doneProtocol: {
      fontSize: 13, color: c.turquoise, fontWeight: '700',
      backgroundColor: c.turquoise + '14',
      paddingHorizontal: 16, paddingVertical: 8, borderRadius: 10, marginBottom: 32,
    },
    doneBtn: {
      backgroundColor: c.turquoise, borderRadius: 14,
      paddingVertical: 15, paddingHorizontal: 48,
    },
    doneBtnText: { fontSize: 15, fontWeight: '700', color: c.black },
  });
}
