import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, TextInput, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useTheme, useThemedStyles, ThemeColors } from '@shared/theme';
import { maskCPF, maskPhone } from '@shared/utils/masks';
import DevNavBar from '@shared/components/DevNavBar/DevNavBar';
import { Routes } from '@navigation/routes';

type KeyType = 'cpf' | 'phone' | 'email' | 'random';

const KEY_TYPES: { key: KeyType; label: string; placeholder: string; keyboardType: any }[] = [
  { key: 'cpf',    label: 'CPF',            placeholder: '000.000.000-00',          keyboardType: 'numeric' },
  { key: 'phone',  label: 'Telefone',        placeholder: '(00) 00000-0000',         keyboardType: 'phone-pad' },
  { key: 'email',  label: 'E-mail',          placeholder: 'seu@email.com',           keyboardType: 'email-address' },
  { key: 'random', label: 'Chave aleatória', placeholder: 'Cole a chave aleatória',  keyboardType: 'default' },
];

function applyMask(type: KeyType, raw: string): string {
  if (type === 'cpf') return maskCPF(raw);
  if (type === 'phone') return maskPhone(raw);
  return raw;
}

function validate(type: KeyType, value: string): string | null {
  if (!value.trim()) return 'Informe a chave Pix';
  if (type === 'cpf' && value.replace(/\D/g, '').length < 11) return 'CPF inválido';
  if (type === 'phone' && value.replace(/\D/g, '').length < 10) return 'Telefone inválido';
  if (type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return 'E-mail inválido';
  return null;
}

export default function PixScreen() {
  const navigation = useNavigation<any>();
  const { colors } = useTheme();
  const s = useThemedStyles(createStyles);
  const [selectedType, setSelectedType] = useState<KeyType>('cpf');
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const selected = KEY_TYPES.find((k) => k.key === selectedType)!;

  const handleChangeType = (type: KeyType) => {
    setSelectedType(type);
    setValue('');
    setError(null);
  };

  const handleChangeText = (raw: string) => {
    setValue(applyMask(selectedType, raw));
    if (error) setError(null);
  };

  const handleSave = () => {
    if (saving || saved) return;
    const err = validate(selectedType, value);
    if (err) { setError(err); return; }
    setSaving(true);
    setTimeout(() => {
      setSaving(false);
      setSaved(true);
      setTimeout(() => navigation.goBack(), 900);
    }, 1000);
  };

  return (
    <SafeAreaView style={s.container}>
      <View style={s.header}>
        <TouchableOpacity style={s.backBtn} onPress={() => navigation.goBack()}>
          <Text style={s.backText}>‹</Text>
        </TouchableOpacity>
        <Text style={s.headerTitle}>Adicionar chave Pix</Text>
        <View style={{ width: 32 }} />
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={s.scroll}>

        <View style={s.section}>
          <Text style={s.sectionTitle}>Tipo de chave</Text>
          <View style={s.typeGrid}>
            {KEY_TYPES.map((kt) => (
              <TouchableOpacity
                key={kt.key}
                style={[s.typeBtn, selectedType === kt.key && s.typeBtnActive]}
                onPress={() => handleChangeType(kt.key)}
                activeOpacity={0.8}
              >
                <View style={[s.typeDot, { backgroundColor: selectedType === kt.key ? colors.turquoise : colors.authBorder }]} />
                <Text style={[s.typeBtnText, selectedType === kt.key && s.typeBtnTextActive]}>
                  {kt.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        <View style={s.section}>
          <Text style={s.sectionTitle}>Chave {selected.label}</Text>
          <View style={[s.inputWrap, error ? s.inputWrapError : null]}>
            <TextInput
              style={s.input}
              value={value}
              onChangeText={handleChangeText}
              placeholder={selected.placeholder}
              placeholderTextColor={colors.authPlaceholder}
              autoCapitalize="none"
              keyboardType={selected.keyboardType}
            />
          </View>
          {error ? <Text style={s.errorText}>{error}</Text> : null}
        </View>

        <View style={s.section}>
          <View style={s.infoBox}>
            <View style={s.infoDot} />
            <Text style={s.infoText}>
              A chave Pix cadastrada será usada para receber seus ganhos. Os valores são creditados em até 1 hora após o saque ser solicitado.
            </Text>
          </View>
        </View>

        {saved && (
          <View style={s.successBox}>
            <View style={s.successDot} />
            <Text style={s.successText}>Chave Pix cadastrada com sucesso!</Text>
          </View>
        )}

        <View style={[s.section, { marginBottom: 40 }]}>
          <TouchableOpacity
            style={[s.saveBtn, (saving || saved) && s.saveBtnDisabled]}
            onPress={handleSave}
            activeOpacity={0.85}
          >
            <Text style={s.saveBtnText}>
              {saving ? 'Salvando…' : saved ? 'Salvo ✓' : 'Salvar chave Pix'}
            </Text>
          </TouchableOpacity>
        </View>

      </ScrollView>

      <DevNavBar
        label="Pix"
        onPrev={() => navigation.navigate(Routes.DRIVER_BANKING)}
        onNext={() => navigation.navigate(Routes.DRIVER_BANKING)}
      />
    </SafeAreaView>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.authBg },
  scroll: { paddingBottom: 16 },

  header: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 20, paddingVertical: 14,
    borderBottomWidth: 1, borderBottomColor: colors.authBorder,
    backgroundColor: colors.authSurface,
  },
  backBtn: { padding: 4 },
  backText: { fontSize: 28, color: colors.text, lineHeight: 32 },
  headerTitle: { flex: 1, fontSize: 17, fontWeight: '700', color: colors.text, textAlign: 'center' },

  section: { paddingHorizontal: 20, paddingTop: 24 },
  sectionTitle: {
    fontSize: 11, fontWeight: '700', color: colors.authTextSecondary,
    textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 12,
  },

  typeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  typeBtn: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 14, paddingVertical: 10,
    borderRadius: 12, borderWidth: 1, borderColor: colors.authBorder,
    backgroundColor: colors.authSurface,
  },
  typeBtnActive: { borderColor: colors.turquoise, backgroundColor: colors.turquoise + '12' },
  typeDot: { width: 8, height: 8, borderRadius: 4, marginRight: 8 },
  typeBtnText: { fontSize: 13, color: colors.authTextSecondary, fontWeight: '500' },
  typeBtnTextActive: { color: colors.turquoise, fontWeight: '700' },

  inputWrap: {
    backgroundColor: colors.authSurface,
    borderRadius: 14, borderWidth: 1, borderColor: colors.authBorder,
    paddingHorizontal: 16,
  },
  inputWrapError: { borderColor: colors.error },
  input: { height: 50, fontSize: 15, color: colors.text },
  errorText: { fontSize: 12, color: colors.error, marginTop: 6 },

  infoBox: {
    flexDirection: 'row', alignItems: 'flex-start',
    backgroundColor: colors.turquoise + '10',
    borderRadius: 12, borderWidth: 1, borderColor: colors.turquoise + '25',
    padding: 12,
  },
  infoDot: { width: 7, height: 7, borderRadius: 3.5, backgroundColor: colors.turquoise, marginRight: 9, marginTop: 4, flexShrink: 0 },
  infoText: { flex: 1, fontSize: 12, color: colors.authTextSecondary, lineHeight: 18 },

  successBox: {
    flexDirection: 'row', alignItems: 'center',
    marginHorizontal: 20, marginTop: 16,
    backgroundColor: colors.success + '12',
    borderRadius: 12, borderWidth: 1, borderColor: colors.success + '30',
    padding: 12,
  },
  successDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.success, marginRight: 10 },
  successText: { fontSize: 13, color: colors.success, fontWeight: '600' },

  saveBtn: {
    backgroundColor: colors.turquoise,
    borderRadius: 14, paddingVertical: 15, alignItems: 'center',
  },
  saveBtnDisabled: { opacity: 0.4 },
  saveBtnText: { fontSize: 15, fontWeight: '700', color: colors.black },
  });
}
