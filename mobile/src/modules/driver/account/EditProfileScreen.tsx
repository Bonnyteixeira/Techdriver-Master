import React, { useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  TextInput, Image, Alert, KeyboardAvoidingView, Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import * as ImagePicker from 'expo-image-picker';
import { useTheme, useThemedStyles, ThemeColors } from '@shared/theme';
import { maskPhone, maskDate } from '@shared/utils/masks';
import DevNavBar from '@shared/components/DevNavBar/DevNavBar';
import { Routes } from '@navigation/routes';

const INITIAL = {
  name: 'Carlos',
  lastName: 'Silva',
  phone: '(12) 98888-8888',
  email: 'carlos.silva@email.com',
  birthDate: '22/07/1985',
};

type FormKey = keyof typeof INITIAL;
type Errors = Partial<Record<FormKey, string>>;

function Field({
  label, value, onChangeText, placeholder, keyboardType = 'default',
  editable = true, error, autoCapitalize = 'sentences',
}: {
  label: string; value: string; onChangeText?: (v: string) => void;
  placeholder?: string; keyboardType?: any; editable?: boolean;
  error?: string; autoCapitalize?: any;
}) {
  const { colors } = useTheme();
  const s = useThemedStyles(createStyles);
  return (
    <View style={s.field}>
      <Text style={s.fieldLabel}>{label}</Text>
      <TextInput
        style={[s.fieldInput, !editable && s.fieldInputDisabled, error ? s.fieldInputError : null]}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder ?? label}
        placeholderTextColor={colors.authPlaceholder}
        keyboardType={keyboardType}
        editable={editable}
        autoCapitalize={autoCapitalize}
      />
      {error ? <Text style={s.errorText}>{error}</Text> : null}
    </View>
  );
}

function validate(form: typeof INITIAL): Errors {
  const errs: Errors = {};
  if (!form.name.trim()) errs.name = 'Nome obrigatório';
  if (!form.lastName.trim()) errs.lastName = 'Sobrenome obrigatório';
  if (!form.phone || form.phone.replace(/\D/g, '').length < 10) errs.phone = 'Telefone inválido';
  if (!form.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) errs.email = 'E-mail inválido';
  if (!form.birthDate || form.birthDate.replace(/\D/g, '').length < 8) errs.birthDate = 'Data inválida';
  return errs;
}

export default function EditProfileScreen() {
  const navigation = useNavigation<any>();
  const s = useThemedStyles(createStyles);
  const [form, setForm] = useState(INITIAL);
  const [errors, setErrors] = useState<Errors>({});
  const [avatarUri, setAvatarUri] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const set = (key: FormKey) => (val: string) => {
    setForm((f) => ({ ...f, [key]: val }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };

  const handleChangePhoto = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permissão necessária', 'Ative o acesso à galeria nas configurações.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });
    if (!result.canceled && result.assets[0]) setAvatarUri(result.assets[0].uri);
  };

  const handleSave = () => {
    if (saving || saved) return;
    const errs = validate(form);
    if (Object.keys(errs).length) { setErrors(errs); return; }
    setSaving(true);
    setTimeout(() => {
      setSaving(false);
      setSaved(true);
      setTimeout(() => navigation.goBack(), 800);
    }, 900);
  };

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

          <View style={s.avatarSection}>
            <TouchableOpacity onPress={handleChangePhoto} activeOpacity={0.85}>
              {avatarUri ? (
                <Image source={{ uri: avatarUri }} style={s.avatarImg} />
              ) : (
                <View style={s.avatar}>
                  <Text style={s.avatarText}>{form.name[0]?.toUpperCase() ?? '?'}</Text>
                </View>
              )}
              <View style={s.avatarBadge}>
                <Text style={s.avatarBadgeText}>+</Text>
              </View>
            </TouchableOpacity>
            <TouchableOpacity style={s.changePhotoBtn} onPress={handleChangePhoto} activeOpacity={0.8}>
              <Text style={s.changePhotoText}>Alterar foto</Text>
            </TouchableOpacity>
          </View>

          <View style={s.formSection}>
            <Text style={s.sectionTitle}>Dados pessoais</Text>
            <Field label="Nome" value={form.name} onChangeText={set('name')} autoCapitalize="words" error={errors.name} />
            <Field label="Sobrenome" value={form.lastName} onChangeText={set('lastName')} autoCapitalize="words" error={errors.lastName} />
            <Field
              label="Telefone" value={form.phone}
              onChangeText={(v) => set('phone')(maskPhone(v))}
              keyboardType="phone-pad" error={errors.phone}
            />
            <Field
              label="E-mail" value={form.email}
              onChangeText={set('email')}
              keyboardType="email-address" autoCapitalize="none" error={errors.email}
            />
            <Field
              label="Data de nascimento" value={form.birthDate}
              onChangeText={(v) => set('birthDate')(maskDate(v))}
              keyboardType="numeric" error={errors.birthDate}
              placeholder="dd/mm/aaaa"
            />
          </View>

          <View style={s.formSection}>
            <Text style={s.sectionTitle}>Dados protegidos</Text>
            <Field label="CPF" value="•••.•••.•••-••" editable={false} />
            <Text style={s.lockedNote}>Para alterar seu CPF entre em contato com o suporte.</Text>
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

      <DevNavBar
        label="Editar Perfil"
        onPrev={() => navigation.navigate(Routes.DRIVER_PROFILE)}
        onNext={() => navigation.navigate(Routes.DRIVER_PROFILE)}
      />
    </SafeAreaView>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.authBg },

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

  avatarSection: { alignItems: 'center', paddingVertical: 28 },
  avatar: {
    width: 88, height: 88, borderRadius: 44,
    backgroundColor: colors.turquoise,
    alignItems: 'center', justifyContent: 'center',
    marginBottom: 12,
    shadowColor: colors.turquoise,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4, shadowRadius: 12, elevation: 8,
  },
  avatarImg: {
    width: 88, height: 88, borderRadius: 44,
    marginBottom: 12, borderWidth: 2, borderColor: colors.turquoise,
  },
  avatarText: { fontSize: 36, fontWeight: '700', color: colors.black },
  avatarBadge: {
    position: 'absolute', bottom: 12, right: 0,
    width: 26, height: 26, borderRadius: 13,
    backgroundColor: colors.turquoise,
    alignItems: 'center', justifyContent: 'center',
    borderWidth: 2, borderColor: colors.black,
  },
  avatarBadgeText: { fontSize: 18, color: colors.black, fontWeight: '700', lineHeight: 22 },
  changePhotoBtn: {
    borderWidth: 1.5, borderColor: colors.turquoise,
    borderRadius: 20, paddingHorizontal: 20, paddingVertical: 8,
  },
  changePhotoText: { fontSize: 14, fontWeight: '600', color: colors.turquoise },

  formSection: { paddingHorizontal: 20, marginBottom: 8 },
  sectionTitle: {
    fontSize: 11, fontWeight: '700', color: colors.authTextSecondary,
    textTransform: 'uppercase', letterSpacing: 0.8,
    marginBottom: 12, marginTop: 8,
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

  footer: { paddingHorizontal: 20, paddingTop: 8 },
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
