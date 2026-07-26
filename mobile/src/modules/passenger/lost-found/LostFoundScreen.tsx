import React, { useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, ScrollView,
  TextInput, KeyboardAvoidingView, Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useTheme, ThemeColors } from '@shared/theme';
import { Routes } from '@navigation/routes';
import DevNavBar from '@shared/components/DevNavBar/DevNavBar';

const ITEM_TYPES = [
  { id: 'phone',    label: 'Celular / Tablet',   icon: '📱' },
  { id: 'wallet',   label: 'Carteira / Bolsa',    icon: '👜' },
  { id: 'keys',     label: 'Chaves',              icon: '🔑' },
  { id: 'document', label: 'Documento',           icon: '📄' },
  { id: 'clothes',  label: 'Roupas / Acessórios', icon: '👕' },
  { id: 'other',    label: 'Outro objeto',        icon: '📦' },
];

const MOCK_HISTORY: { id: string; item: string; date: string; status: 'open' | 'found' | 'closed' }[] = [
  { id: '1', item: 'Celular Samsung preto', date: '20/06/2026', status: 'found' },
  { id: '2', item: 'Óculos de sol',         date: '27/06/2026', status: 'open' },
];

const STATUS_LABEL = { open: 'Em aberto', found: 'Objeto encontrado', closed: 'Encerrado' } as const;

type Phase = 'menu' | 'form' | 'done';

export default function LostFoundScreen() {
  const navigation = useNavigation<any>();
  const { colors } = useTheme();
  const s = createStyles(colors);
  const [phase, setPhase] = useState<Phase>('menu');
  const [itemType, setItemType] = useState<string | null>(null);
  const [rideRef, setRideRef] = useState('');
  const [description, setDescription] = useState('');
  const [sending, setSending] = useState(false);
  const [errors, setErrors] = useState<{ itemType?: string; description?: string }>({});
  const [protocol] = useState(() => Math.floor(Math.random() * 900000 + 100000));

  const STATUS_COLOR = {
    open: colors.warning,
    found: colors.success,
    closed: colors.authTextSecondary,
  } as const;

  const handleSubmit = () => {
    const errs: typeof errors = {};
    if (!itemType) errs.itemType = 'Selecione o tipo de objeto';
    if (description.trim().length < 10) errs.description = 'Descreva o objeto com pelo menos 10 caracteres';
    if (Object.keys(errs).length) { setErrors(errs); return; }
    setSending(true);
    setTimeout(() => { setSending(false); setPhase('done'); }, 1000);
  };

  if (phase === 'done') {
    return (
      <SafeAreaView style={s.container}>
        <View style={s.header}>
          <TouchableOpacity style={s.backBtn} onPress={() => setPhase('menu')} activeOpacity={0.7}>
            <Text style={s.backArrow}>‹</Text>
          </TouchableOpacity>
          <Text style={s.title}>Objetos perdidos</Text>
          <View style={s.backBtn} />
        </View>
        <View style={s.doneWrap}>
          <View style={s.doneIconWrap}>
            <Text style={s.doneIcon}>✓</Text>
          </View>
          <Text style={s.doneTitle}>Relatório registrado!</Text>
          <Text style={s.doneSub}>
            Entramos em contato com o motorista da corrida. Se o objeto for encontrado, você receberá uma notificação.
          </Text>
          <Text style={s.doneProtocol}>Protocolo: #{protocol}</Text>
          <TouchableOpacity style={s.doneBtn} onPress={() => setPhase('menu')} activeOpacity={0.85}>
            <Text style={s.doneBtnText}>Ver meus relatórios</Text>
          </TouchableOpacity>
        </View>
        <DevNavBar
          label="Perdidos e Achados"
          onPrev={() => navigation.navigate(Routes.PASSENGER_HOME)}
          onNext={() => navigation.navigate(Routes.PASSENGER_HOME)}
        />
      </SafeAreaView>
    );
  }

  if (phase === 'form') {
    return (
      <SafeAreaView style={s.container}>
        <View style={s.header}>
          <TouchableOpacity style={s.backBtn} onPress={() => setPhase('menu')} activeOpacity={0.7}>
            <Text style={s.backArrow}>‹</Text>
          </TouchableOpacity>
          <Text style={s.title}>Reportar objeto</Text>
          <View style={s.backBtn} />
        </View>

        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
          <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>

            <Text style={s.formIntro}>
              Preencha as informações abaixo para que possamos entrar em contato com o motorista.
            </Text>

            <View style={s.section}>
              <Text style={s.sectionTitle}>Tipo de objeto</Text>
              {errors.itemType ? <Text style={s.errorText}>{errors.itemType}</Text> : null}
              <View style={s.typeGrid}>
                {ITEM_TYPES.map((t) => {
                  const sel = itemType === t.id;
                  return (
                    <TouchableOpacity
                      key={t.id}
                      style={[s.typeCard, sel && s.typeCardSelected]}
                      onPress={() => { setItemType(t.id); setErrors((e) => ({ ...e, itemType: undefined })); }}
                      activeOpacity={0.75}
                    >
                      <Text style={s.typeIcon}>{t.icon}</Text>
                      <Text style={[s.typeLabel, sel && s.typeLabelSelected]}>{t.label}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            <View style={s.section}>
              <Text style={s.sectionTitle}>Corrida (opcional)</Text>
              <TextInput
                style={s.fieldInput}
                value={rideRef}
                onChangeText={setRideRef}
                placeholder="Ex: corrida do dia 27/06 às 14h30"
                placeholderTextColor={colors.authPlaceholder}
                autoCapitalize="sentences"
              />
              <Text style={s.fieldHint}>Se lembrar a data e horário da corrida, preencha aqui.</Text>
            </View>

            <View style={s.section}>
              <Text style={s.sectionTitle}>Descrição do objeto</Text>
              <TextInput
                style={[s.fieldInput, s.textarea, errors.description ? s.fieldInputError : null]}
                value={description}
                onChangeText={(v) => { setDescription(v); setErrors((e) => ({ ...e, description: undefined })); }}
                placeholder="Cor, marca, características que ajudem a identificar..."
                placeholderTextColor={colors.authPlaceholder}
                multiline
                numberOfLines={4}
                textAlignVertical="top"
                autoCapitalize="sentences"
              />
              {errors.description ? <Text style={s.errorText}>{errors.description}</Text> : null}
            </View>

            <View style={[s.section, { marginBottom: 40 }]}>
              <TouchableOpacity
                style={[s.submitBtn, sending && s.submitBtnDisabled]}
                onPress={handleSubmit}
                disabled={sending}
                activeOpacity={0.85}
              >
                <Text style={s.submitBtnText}>{sending ? 'Enviando...' : 'Registrar objeto perdido'}</Text>
              </TouchableOpacity>
            </View>

          </ScrollView>
        </KeyboardAvoidingView>
        <DevNavBar
          label="Perdidos e Achados"
          onPrev={() => navigation.navigate(Routes.PASSENGER_HOME)}
          onNext={() => navigation.navigate(Routes.PASSENGER_HOME)}
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={s.container}>
      <View style={s.header}>
        <TouchableOpacity style={s.backBtn} onPress={() => navigation.goBack()} activeOpacity={0.7}>
          <Text style={s.backArrow}>‹</Text>
        </TouchableOpacity>
        <Text style={s.title}>Objetos perdidos</Text>
        <View style={s.backBtn} />
      </View>

      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>

        <View style={s.heroBanner}>
          <Text style={s.heroEmoji}>🔍</Text>
          <Text style={s.heroTitle}>Perdeu algo na corrida?</Text>
          <Text style={s.heroSub}>
            Registre o objeto perdido e entramos em contato com o motorista para tentar recuperá-lo.
          </Text>
          <TouchableOpacity style={s.heroBtn} onPress={() => setPhase('form')} activeOpacity={0.85}>
            <Text style={s.heroBtnText}>Reportar objeto perdido</Text>
          </TouchableOpacity>
        </View>

        <View style={s.section}>
          <Text style={s.sectionTitle}>Como funciona</Text>
          <View style={s.stepsCard}>
            {[
              { step: '1', text: 'Preencha o formulário descrevendo o objeto e a corrida.' },
              { step: '2', text: 'Nossa equipe notifica o motorista daquela corrida.' },
              { step: '3', text: 'Se o objeto for encontrado, você combina a devolução com o motorista.' },
            ].map((item, i, arr) => (
              <View key={item.step} style={[s.stepRow, i < arr.length - 1 && s.stepBorder]}>
                <View style={s.stepNum}>
                  <Text style={s.stepNumText}>{item.step}</Text>
                </View>
                <Text style={s.stepText}>{item.text}</Text>
              </View>
            ))}
          </View>
        </View>

        <View style={[s.section, { marginBottom: 40 }]}>
          <Text style={s.sectionTitle}>Meus relatórios</Text>
          {MOCK_HISTORY.length === 0 ? (
            <View style={s.emptyCard}>
              <Text style={s.emptyText}>Nenhum relatório aberto.</Text>
            </View>
          ) : (
            <View style={s.historyCard}>
              {MOCK_HISTORY.map((r, i) => {
                const sc = STATUS_COLOR[r.status];
                return (
                  <View key={r.id} style={[s.historyRow, i < MOCK_HISTORY.length - 1 && s.historyBorder]}>
                    <View style={s.historyInfo}>
                      <Text style={s.historyItem}>{r.item}</Text>
                      <Text style={s.historyDate}>{r.date}</Text>
                    </View>
                    <View style={[s.statusBadge, { backgroundColor: sc + '18', borderColor: sc + '40' }]}>
                      <Text style={[s.statusBadgeText, { color: sc }]}>{STATUS_LABEL[r.status]}</Text>
                    </View>
                  </View>
                );
              })}
            </View>
          )}
        </View>

      </ScrollView>

      <DevNavBar
        label="Perdidos e Achados"
        onPrev={() => navigation.navigate(Routes.PASSENGER_HOME)}
        onNext={() => navigation.navigate(Routes.PASSENGER_HOME)}
      />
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

    heroBanner: {
      margin: 20, marginBottom: 0,
      backgroundColor: c.authSurface,
      borderRadius: 20, borderWidth: 1, borderColor: c.authBorder,
      padding: 24, alignItems: 'center',
    },
    heroEmoji: { fontSize: 40, marginBottom: 12 },
    heroTitle: { fontSize: 18, fontWeight: '800', color: c.text, marginBottom: 8 },
    heroSub: { fontSize: 13, color: c.authTextSecondary, textAlign: 'center', lineHeight: 20, marginBottom: 20 },
    heroBtn: {
      backgroundColor: c.turquoise, borderRadius: 14,
      paddingVertical: 13, paddingHorizontal: 32,
      shadowColor: c.turquoise, shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.3, shadowRadius: 10, elevation: 6,
    },
    heroBtnText: { fontSize: 14, fontWeight: '700', color: c.black },

    section: { paddingHorizontal: 20, paddingTop: 24 },
    sectionTitle: {
      fontSize: 11, fontWeight: '700', color: c.authTextSecondary,
      textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 12,
    },

    stepsCard: {
      backgroundColor: c.authSurface,
      borderRadius: 16, borderWidth: 1, borderColor: c.authBorder, overflow: 'hidden',
    },
    stepRow: { flexDirection: 'row', alignItems: 'flex-start', padding: 14 },
    stepBorder: { borderBottomWidth: 1, borderBottomColor: c.authBorder },
    stepNum: {
      width: 26, height: 26, borderRadius: 13,
      backgroundColor: c.turquoise + '20',
      borderWidth: 1.5, borderColor: c.turquoise + '50',
      alignItems: 'center', justifyContent: 'center', marginRight: 12, flexShrink: 0,
    },
    stepNumText: { fontSize: 13, fontWeight: '800', color: c.turquoise },
    stepText: { flex: 1, fontSize: 13, color: c.authTextSecondary, lineHeight: 20 },

    historyCard: {
      backgroundColor: c.authSurface,
      borderRadius: 16, borderWidth: 1, borderColor: c.authBorder, overflow: 'hidden',
    },
    historyRow: { flexDirection: 'row', alignItems: 'center', padding: 14 },
    historyBorder: { borderBottomWidth: 1, borderBottomColor: c.authBorder },
    historyInfo: { flex: 1 },
    historyItem: { fontSize: 14, fontWeight: '600', color: c.text, marginBottom: 2 },
    historyDate: { fontSize: 12, color: c.authTextSecondary },
    statusBadge: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4 },
    statusBadgeText: { fontSize: 11, fontWeight: '700' },

    emptyCard: {
      backgroundColor: c.authSurface,
      borderRadius: 16, borderWidth: 1, borderColor: c.authBorder,
      padding: 24, alignItems: 'center',
    },
    emptyText: { fontSize: 14, color: c.authTextSecondary },

    formIntro: {
      fontSize: 14, color: c.authTextSecondary,
      paddingHorizontal: 20, paddingTop: 20, lineHeight: 21,
    },
    typeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    typeCard: {
      width: '47%', backgroundColor: c.authSurface,
      borderRadius: 14, borderWidth: 1.5, borderColor: c.authBorder,
      paddingVertical: 14, alignItems: 'center',
    },
    typeCardSelected: { borderColor: c.turquoise, backgroundColor: c.turquoise + '10' },
    typeIcon: { fontSize: 22, marginBottom: 6 },
    typeLabel: { fontSize: 12, fontWeight: '600', color: c.authTextSecondary, textAlign: 'center' },
    typeLabelSelected: { color: c.turquoise },

    fieldInput: {
      backgroundColor: c.authSurface,
      borderWidth: 1, borderColor: c.authBorder,
      borderRadius: 12, paddingHorizontal: 14, paddingVertical: 13,
      fontSize: 14, color: c.text,
    },
    textarea: { minHeight: 100, textAlignVertical: 'top', lineHeight: 21 },
    fieldInputError: { borderColor: c.error },
    fieldHint: { fontSize: 12, color: c.authPlaceholder, marginTop: 6 },
    errorText: { fontSize: 12, color: c.error, marginBottom: 6 },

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
      paddingVertical: 15, paddingHorizontal: 40,
    },
    doneBtnText: { fontSize: 15, fontWeight: '700', color: c.black },
  });
}
