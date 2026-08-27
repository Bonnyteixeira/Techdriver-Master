import React, { useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator,
  KeyboardAvoidingView, Platform, Alert, TextInput,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useTheme, useThemedStyles, ThemeColors } from '@shared/theme';
import { maskCEP } from '@shared/utils/masks';
import { profileService, PassengerProfile, UpdateProfilePayload } from './services/profile.service';
import { useAuth } from '@core/auth/AuthContext';
import { usePassengerStore } from '@modules/passenger/store/passenger.store';

type FormState = {
  name: string;
  zipCode: string;
  address: string;
  addressNumber: string;
  addressComplement: string;
  neighborhood: string;
  city: string;
  state: string;
};

type Errors = Partial<Record<keyof FormState, string>>;

function Field({
  label, value, onChangeText, placeholder, keyboardType = 'default',
  error, autoCapitalize = 'sentences', maxLength, editable = true,
}: {
  label: string; value: string; onChangeText?: (v: string) => void;
  placeholder?: string; keyboardType?: any; error?: string; autoCapitalize?: any; maxLength?: number; editable?: boolean;
}) {
  const { colors } = useTheme();
  const s = useThemedStyles(createStyles);
  return (
    <View style={s.field}>
      <Text style={s.fieldLabel}>{label}</Text>
      <TextInput
        style={[s.fieldInput, !editable && s.fieldInputDisabled, error ? s.fieldInputError : null]}
        value={value} onChangeText={onChangeText} placeholder={placeholder ?? label}
        placeholderTextColor={colors.authPlaceholder} keyboardType={keyboardType}
        autoCapitalize={autoCapitalize} maxLength={maxLength} editable={editable}
      />
      {error ? <Text style={s.errorText}>{error}</Text> : null}
    </View>
  );
}

function validate(form: FormState): Errors {
  const errs: Errors = {};
  if (!form.name.trim()) errs.name = 'Nome obrigatório';
  return errs;
}

// "Editar Perfil" — nome e endereço do passageiro (dados pessoais como
// CPF/data de nascimento/telefone/e-mail vivem em ProfileScreen: os dois
// primeiros são somente leitura, os dois últimos exigem OTP e têm fluxo
// próprio, ver BR-PERFIL-003/004/005). Foto também fica só em ProfileScreen
// — evita duas telas com o mesmo upload de foto.
export default function EditProfileScreen() {
  const navigation = useNavigation<any>();
  const s = useThemedStyles(createStyles);
  const { refreshUser } = useAuth();
  const setPassengerProfile = usePassengerStore((st) => st.setPassengerProfile);
  const cachedTenantId = usePassengerStore((st) => st.passengerProfile?.tenantId);

  const [profile, setProfile] = useState<PassengerProfile | null>(null);
  const [form, setForm] = useState<FormState | null>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    profileService.getProfile().then((p) => {
      setProfile(p);
      setForm({
        name: p.name, zipCode: p.zipCode ?? '', address: p.address ?? '', addressNumber: p.addressNumber ?? '',
        addressComplement: p.addressComplement ?? '', neighborhood: p.neighborhood ?? '', city: p.city ?? '', state: p.state ?? '',
      });
    }).catch(() => {}).finally(() => setLoading(false));
  }, []);

  const set = (key: keyof FormState) => (val: string) => {
    setForm((f) => (f ? { ...f, [key]: val } : f));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };

  const handleSave = async () => {
    if (!form || saving || saved) return;
    const errs = validate(form);
    if (Object.keys(errs).length) { setErrors(errs); return; }

    setSaving(true);
    try {
      const payload: UpdateProfilePayload = { ...form };
      const updated = await profileService.updateProfile(payload);
      setProfile(updated);
      setPassengerProfile({ id: updated.id, tenantId: cachedTenantId ?? '', name: updated.name, profilePhotoUrl: updated.profilePhotoUrl });
      void refreshUser();
      setSaved(true);
      setTimeout(() => navigation.goBack(), 800);
    } catch (err: any) {
      Alert.alert('Não foi possível salvar', err?.response?.data?.message ?? 'Tente novamente.');
    } finally {
      setSaving(false);
    }
  };

  if (loading || !form || !profile) {
    return (
      <SafeAreaView style={s.container}>
        <View style={s.loadingBox}><ActivityIndicator size="large" color="#00E0C6" /></View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={s.container}>
      <View style={s.header}>
        <TouchableOpacity style={s.backBtn} onPress={() => navigation.goBack()}>
          <Text style={s.backText}>‹</Text>
        </TouchableOpacity>
        <Text style={s.headerTitle}>Editar Perfil</Text>
        <View style={{ width: 32 }} />
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">

          <View style={s.formSection}>
            <Text style={s.sectionTitle}>Dados pessoais</Text>
            <Field label="Nome completo" value={form.name} onChangeText={set('name')} autoCapitalize="words" error={errors.name} />
          </View>

          <View style={s.formSection}>
            <Text style={s.sectionTitle}>Dados protegidos</Text>
            <Field label="CPF" value={profile.cpf ?? '—'} editable={false} />
            <Text style={s.lockedNote}>Para alterar seu CPF ou data de nascimento, entre em contato com o suporte.</Text>
          </View>

          <View style={s.formSection}>
            <Text style={s.sectionTitle}>Endereço</Text>
            <Field label="CEP" value={form.zipCode} onChangeText={(v) => set('zipCode')(maskCEP(v))} keyboardType="numeric" maxLength={9} />
            <Field label="Endereço" value={form.address} onChangeText={set('address')} />
            <Field label="Número" value={form.addressNumber} onChangeText={set('addressNumber')} keyboardType="numeric" />
            <Field label="Complemento" value={form.addressComplement} onChangeText={set('addressComplement')} />
            <Field label="Bairro" value={form.neighborhood} onChangeText={set('neighborhood')} />
            <Field label="Cidade" value={form.city} onChangeText={set('city')} />
            <Field label="Estado" value={form.state} onChangeText={(v) => set('state')(v.toUpperCase())} maxLength={2} autoCapitalize="characters" />
          </View>

          {saved && (
            <View style={s.successBox}>
              <View style={s.successDot} />
              <Text style={s.successText}>Perfil atualizado com sucesso!</Text>
            </View>
          )}

          <View style={s.footer}>
            <TouchableOpacity
              style={[s.saveBtn, (saving || saved) && s.saveBtnDisabled]}
              onPress={handleSave}
              disabled={saving || saved}
              activeOpacity={0.85}
            >
              <Text style={s.saveBtnText}>{saving ? 'Salvando...' : saved ? 'Salvo ✓' : 'Salvar alterações'}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={s.cancelBtn} onPress={() => navigation.goBack()}>
              <Text style={s.cancelBtnText}>Cancelar</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.authBg },
  loadingBox: { flex: 1, alignItems: 'center', justifyContent: 'center' },

  header: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 20, paddingVertical: 14,
    borderBottomWidth: 1, borderBottomColor: colors.authBorder,
    backgroundColor: colors.authSurface,
  },
  backBtn: { padding: 4 },
  backText: { fontSize: 28, color: colors.text, lineHeight: 32 },
  headerTitle: { flex: 1, fontSize: 17, fontWeight: '700', color: colors.text, textAlign: 'center' },

  scroll: { paddingBottom: 40 },

  formSection: { paddingHorizontal: 20, marginTop: 20, marginBottom: 8 },
  sectionTitle: {
    fontSize: 11, fontWeight: '700', color: colors.authTextSecondary,
    textTransform: 'uppercase', letterSpacing: 0.8,
    marginBottom: 12,
  },

  field: { marginBottom: 12 },
  fieldLabel: { fontSize: 12, color: colors.authTextSecondary, marginBottom: 6, fontWeight: '600' },
  fieldInput: {
    backgroundColor: colors.authSurface,
    borderWidth: 1, borderColor: colors.authBorder,
    borderRadius: 12, paddingHorizontal: 16, paddingVertical: 14,
    fontSize: 15, color: colors.text,
  },
  fieldInputDisabled: { opacity: 0.5 },
  fieldInputError: { borderColor: colors.error },
  errorText: { fontSize: 12, color: colors.error, marginTop: 4 },
  lockedNote: { fontSize: 12, color: colors.authPlaceholder, marginTop: 6, lineHeight: 18 },

  successBox: {
    flexDirection: 'row', alignItems: 'center',
    marginHorizontal: 20, marginBottom: 12,
    backgroundColor: colors.success + '12',
    borderRadius: 12, borderWidth: 1, borderColor: colors.success + '30',
    padding: 12,
  },
  successDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.success, marginRight: 10 },
  successText: { fontSize: 13, color: colors.success, fontWeight: '600' },

  footer: { paddingHorizontal: 20, paddingTop: 20 },
  saveBtn: {
    backgroundColor: colors.turquoise, borderRadius: 14,
    paddingVertical: 16, alignItems: 'center',
    shadowColor: colors.turquoise, shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35, shadowRadius: 12, elevation: 8,
    marginBottom: 12,
  },
  saveBtnDisabled: { opacity: 0.6 },
  saveBtnText: { fontSize: 16, fontWeight: '700', color: colors.black },
  cancelBtn: { alignItems: 'center', padding: 12 },
  cancelBtnText: { fontSize: 14, color: colors.authTextSecondary },
  });
}
