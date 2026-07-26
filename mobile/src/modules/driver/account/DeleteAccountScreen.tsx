import React, { useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, TextInput,
  ScrollView, KeyboardAvoidingView, Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useTheme, ThemeColors } from '@shared/theme';
import { useAuth } from '@core/auth/AuthContext';
import { useAppStore } from '@store/app.store';
import DevNavBar from '@shared/components/DevNavBar/DevNavBar';
import { Routes } from '@navigation/routes';

const CONFIRM_WORD = 'EXCLUIR';

const WARNINGS = [
  'Todos os seus dados pessoais e histórico de corridas serão apagados permanentemente.',
  'Saldo disponível na carteira não poderá ser recuperado após a exclusão.',
  'Você perderá seu cadastro de motorista e precisará recadastrar todos os documentos.',
];

export default function DeleteAccountScreen() {
  const navigation = useNavigation<any>();
  const { colors } = useTheme();
  const s = createStyles(colors);
  const { logout } = useAuth();
  const setDevHomeRole = useAppStore((st) => st.setDevHomeRole);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);

  const canDelete = input === CONFIRM_WORD && !loading;

  const handleDelete = async () => {
    if (!canDelete) return;
    setLoading(true);
    setDevHomeRole(null);
    await logout();
  };

  return (
    <SafeAreaView style={s.container}>
      <View style={s.header}>
        <TouchableOpacity style={s.backBtn} onPress={() => navigation.goBack()} activeOpacity={0.7}>
          <Text style={s.backArrow}>‹</Text>
        </TouchableOpacity>
        <Text style={s.title}>Excluir conta</Text>
        <View style={s.backBtn} />
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">

          <View style={s.dangerBanner}>
            <View style={s.dangerIconWrap}>
              <Text style={s.dangerIcon}>!</Text>
            </View>
            <Text style={s.dangerTitle}>Ação irreversível</Text>
            <Text style={s.dangerSub}>
              A exclusão da sua conta é permanente e não pode ser desfeita.
            </Text>
          </View>

          <View style={s.section}>
            <Text style={s.sectionTitle}>O que será perdido</Text>
            <View style={s.warningsCard}>
              {WARNINGS.map((w, i) => (
                <View key={i} style={[s.warningRow, i < WARNINGS.length - 1 && s.warningBorder]}>
                  <View style={s.warningDot} />
                  <Text style={s.warningText}>{w}</Text>
                </View>
              ))}
            </View>
          </View>

          <View style={s.section}>
            <Text style={s.confirmLabel}>
              Digite <Text style={s.confirmWord}>{CONFIRM_WORD}</Text> para confirmar
            </Text>
            <TextInput
              style={[s.confirmInput, input === CONFIRM_WORD && s.confirmInputValid]}
              value={input}
              onChangeText={(v) => setInput(v.toUpperCase())}
              placeholder={CONFIRM_WORD}
              placeholderTextColor={colors.authPlaceholder}
              autoCapitalize="characters"
              autoCorrect={false}
            />
          </View>

          <View style={[s.section, { marginBottom: 40 }]}>
            <TouchableOpacity
              style={[s.btnDelete, !canDelete && s.btnDisabled]}
              onPress={handleDelete}
              disabled={!canDelete}
              activeOpacity={0.85}
            >
              <Text style={s.btnDeleteText}>
                {loading ? 'Excluindo...' : 'Excluir minha conta'}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity style={s.btnCancel} onPress={() => navigation.goBack()} activeOpacity={0.75}>
              <Text style={s.btnCancelText}>Cancelar</Text>
            </TouchableOpacity>
          </View>

        </ScrollView>
      </KeyboardAvoidingView>

      <DevNavBar
        label="Excluir Conta"
        onPrev={() => navigation.navigate(Routes.DRIVER_PROFILE)}
        onNext={() => navigation.navigate(Routes.DRIVER_PROFILE)}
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

    dangerBanner: {
      margin: 20, marginBottom: 0,
      backgroundColor: c.warning + '10',
      borderRadius: 16, borderWidth: 1, borderColor: c.warning + '30',
      padding: 24, alignItems: 'center',
    },
    dangerIconWrap: {
      width: 56, height: 56, borderRadius: 28,
      backgroundColor: c.warning + '20',
      borderWidth: 2, borderColor: c.warning + '40',
      alignItems: 'center', justifyContent: 'center', marginBottom: 14,
    },
    dangerIcon: { fontSize: 26, fontWeight: '800', color: c.warning },
    dangerTitle: { fontSize: 18, fontWeight: '800', color: c.warning, marginBottom: 8 },
    dangerSub: { fontSize: 13, color: c.authTextSecondary, textAlign: 'center', lineHeight: 20 },

    section: { paddingHorizontal: 20, paddingTop: 24 },
    sectionTitle: {
      fontSize: 11, fontWeight: '700', color: c.authTextSecondary,
      textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 12,
    },

    warningsCard: {
      backgroundColor: c.authSurface,
      borderRadius: 14, borderWidth: 1, borderColor: c.authBorder, overflow: 'hidden',
    },
    warningRow: { flexDirection: 'row', alignItems: 'flex-start', padding: 14 },
    warningBorder: { borderBottomWidth: 1, borderBottomColor: c.authBorder },
    warningDot: {
      width: 7, height: 7, borderRadius: 3.5,
      backgroundColor: c.warning, marginRight: 10, marginTop: 4, flexShrink: 0,
    },
    warningText: { flex: 1, fontSize: 13, color: c.authTextSecondary, lineHeight: 19 },

    confirmLabel: { fontSize: 14, color: c.authTextSecondary, marginBottom: 10, lineHeight: 21 },
    confirmWord: { color: c.warning, fontWeight: '700' },
    confirmInput: {
      backgroundColor: c.authSurface,
      borderWidth: 1.5, borderColor: c.authBorder,
      borderRadius: 12, paddingHorizontal: 16, paddingVertical: 14,
      fontSize: 16, fontWeight: '700', color: c.text, letterSpacing: 2,
    },
    confirmInputValid: { borderColor: c.turquoise },

    btnDelete: {
      backgroundColor: c.turquoise, borderRadius: 14,
      paddingVertical: 16, alignItems: 'center', marginBottom: 12,
    },
    btnDisabled: { opacity: 0.35 },
    btnDeleteText: { color: c.black, fontSize: 16, fontWeight: '700' },
    btnCancel: {
      borderRadius: 14, paddingVertical: 16,
      alignItems: 'center', borderWidth: 1.5, borderColor: c.authBorder,
    },
    btnCancelText: { color: c.authTextSecondary, fontSize: 16, fontWeight: '600' },
  });
}
