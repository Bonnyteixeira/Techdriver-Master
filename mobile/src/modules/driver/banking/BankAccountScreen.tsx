import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, TextInput, ScrollView, KeyboardAvoidingView, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useTheme, useThemedStyles, ThemeColors } from '@shared/theme';
import DevNavBar from '@shared/components/DevNavBar/DevNavBar';
import { Routes } from '@navigation/routes';

const BANKS = [
  { id: '001', name: 'Banco do Brasil' },
  { id: '033', name: 'Santander' },
  { id: '077', name: 'Banco Inter' },
  { id: '104', name: 'Caixa Econômica' },
  { id: '237', name: 'Bradesco' },
  { id: '341', name: 'Itaú' },
  { id: '748', name: 'Sicredi' },
  { id: '756', name: 'Sicoob' },
];

type AccType = 'corrente' | 'poupanca';
type Errors = Partial<Record<'bank' | 'agency' | 'account', string>>;

function Field({ label, value, onChange, placeholder, keyboardType = 'default', error }: {
  label: string; value: string; onChange: (v: string) => void;
  placeholder?: string; keyboardType?: any; error?: string;
}) {
  const { colors } = useTheme();
  const f = useThemedStyles(createFieldStyles);
  return (
    <View style={f.wrap}>
      <Text style={f.label}>{label}</Text>
      <View style={[f.inputWrap, error ? f.inputError : null]}>
        <TextInput
          style={f.input}
          value={value}
          onChangeText={onChange}
          placeholder={placeholder ?? ''}
          placeholderTextColor={colors.authPlaceholder}
          keyboardType={keyboardType}
          autoCapitalize="none"
        />
      </View>
      {error ? <Text style={f.errorText}>{error}</Text> : null}
    </View>
  );
}

function createFieldStyles(colors: ThemeColors) {
  return StyleSheet.create({
    wrap: { marginBottom: 16 },
    label: { fontSize: 12, fontWeight: '600', color: colors.authTextSecondary, marginBottom: 7, textTransform: 'uppercase', letterSpacing: 0.5 },
    inputWrap: {
      backgroundColor: colors.authSurface,
      borderRadius: 14, borderWidth: 1, borderColor: colors.authBorder,
      paddingHorizontal: 16,
    },
    inputError: { borderColor: colors.error },
    input: { height: 50, fontSize: 15, color: colors.text },
    errorText: { fontSize: 12, color: colors.error, marginTop: 4 },
  });
}

export default function BankAccountScreen() {
  const navigation = useNavigation<any>();
  const { colors } = useTheme();
  const s = useThemedStyles(createStyles);
  const [bankId, setBankId] = useState('');
  const [showBanks, setShowBanks] = useState(false);
  const [agency, setAgency] = useState('');
  const [account, setAccount] = useState('');
  const [digit, setDigit] = useState('');
  const [accType, setAccType] = useState<AccType>('corrente');
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const selectedBank = BANKS.find((b) => b.id === bankId);

  const handleSave = () => {
    if (saving || saved) return;
    const errs: Errors = {};
    if (!bankId) errs.bank = 'Selecione o banco';
    if (!agency.replace(/\D/g, '') || agency.replace(/\D/g, '').length < 3) errs.agency = 'Agência inválida';
    if (!account.replace(/\D/g, '') || account.replace(/\D/g, '').length < 4) errs.account = 'Número de conta inválido';
    if (Object.keys(errs).length) { setErrors(errs); return; }
    setErrors({});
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
        <Text style={s.headerTitle}>Adicionar conta bancária</Text>
        <View style={{ width: 32 }} />
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">

          <View style={s.form}>

            {/* Bank selector */}
            <View style={s.fieldWrap}>
              <Text style={s.fieldLabel}>Banco</Text>
              <TouchableOpacity
                style={[s.bankSelector, errors.bank ? s.bankSelectorError : null]}
                onPress={() => { setShowBanks(!showBanks); setErrors((e) => ({ ...e, bank: undefined })); }}
                activeOpacity={0.8}
              >
                <Text style={[s.bankSelectorText, !selectedBank && { color: colors.authPlaceholder }]}>
                  {selectedBank ? `${selectedBank.id} — ${selectedBank.name}` : 'Selecione o banco'}
                </Text>
                <Text style={s.bankArrow}>{showBanks ? '˄' : '˅'}</Text>
              </TouchableOpacity>
              {errors.bank ? <Text style={s.errorText}>{errors.bank}</Text> : null}
              {showBanks && (
                <View style={s.bankList}>
                  {BANKS.map((b, i) => (
                    <TouchableOpacity
                      key={b.id}
                      style={[s.bankItem, i < BANKS.length - 1 && s.bankItemBorder]}
                      onPress={() => { setBankId(b.id); setShowBanks(false); setErrors((e) => ({ ...e, bank: undefined })); }}
                      activeOpacity={0.8}
                    >
                      <Text style={s.bankItemCode}>{b.id}</Text>
                      <Text style={s.bankItemName}>{b.name}</Text>
                      {bankId === b.id && <View style={s.bankItemCheck} />}
                    </TouchableOpacity>
                  ))}
                </View>
              )}
            </View>

            {/* Account type */}
            <View style={s.fieldWrap}>
              <Text style={s.fieldLabel}>Tipo de conta</Text>
              <View style={s.accTypeRow}>
                {(['corrente', 'poupanca'] as AccType[]).map((t) => (
                  <TouchableOpacity
                    key={t}
                    style={[s.accTypeBtn, accType === t && s.accTypeBtnActive]}
                    onPress={() => setAccType(t)}
                    activeOpacity={0.8}
                  >
                    <View style={[s.accTypeDot, { backgroundColor: accType === t ? colors.turquoise : colors.authBorder }]} />
                    <Text style={[s.accTypeText, accType === t && s.accTypeTextActive]}>
                      {t === 'corrente' ? 'Conta corrente' : 'Conta poupança'}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            <Field
              label="Agência" value={agency}
              onChange={(v) => { setAgency(v.replace(/\D/g, '')); setErrors((e) => ({ ...e, agency: undefined })); }}
              placeholder="0000" keyboardType="numeric" error={errors.agency}
            />

            <View style={s.rowFields}>
              <View style={{ flex: 2 }}>
                <Field
                  label="Conta" value={account}
                  onChange={(v) => { setAccount(v.replace(/\D/g, '')); setErrors((e) => ({ ...e, account: undefined })); }}
                  placeholder="00000000" keyboardType="numeric" error={errors.account}
                />
              </View>
              <View style={{ width: 12 }} />
              <View style={{ flex: 1 }}>
                <Field label="Dígito" value={digit} onChange={(v) => setDigit(v.replace(/\D/g, '').slice(0, 1))} placeholder="0" keyboardType="numeric" />
              </View>
            </View>

            {/* Info */}
            <View style={s.infoBox}>
              <View style={s.infoDot} />
              <Text style={s.infoText}>
                Certifique-se de que os dados estão corretos. Transferências realizadas para conta errada não podem ser revertidas.
              </Text>
            </View>

            {saved && (
              <View style={s.successBox}>
                <View style={s.successDot} />
                <Text style={s.successText}>Conta bancária cadastrada com sucesso!</Text>
              </View>
            )}

            <TouchableOpacity
              style={[s.saveBtn, (saving || saved) && s.saveBtnDisabled]}
              onPress={handleSave}
              activeOpacity={0.85}
            >
              <Text style={s.saveBtnText}>
                {saving ? 'Salvando…' : saved ? 'Salvo ✓' : 'Salvar conta'}
              </Text>
            </TouchableOpacity>

          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <DevNavBar
        label="Conta Bancária"
        onPrev={() => navigation.navigate(Routes.DRIVER_BANKING)}
        onNext={() => navigation.navigate(Routes.DRIVER_BANKING)}
      />
    </SafeAreaView>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.authBg },
  scroll: { paddingBottom: 40 },

  header: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 20, paddingVertical: 14,
    borderBottomWidth: 1, borderBottomColor: colors.authBorder,
    backgroundColor: colors.authSurface,
  },
  backBtn: { padding: 4 },
  backText: { fontSize: 28, color: colors.text, lineHeight: 32 },
  headerTitle: { flex: 1, fontSize: 17, fontWeight: '700', color: colors.text, textAlign: 'center' },

  form: { paddingHorizontal: 20, paddingTop: 24 },

  fieldWrap: { marginBottom: 16 },
  fieldLabel: {
    fontSize: 12, fontWeight: '600', color: colors.authTextSecondary,
    marginBottom: 7, textTransform: 'uppercase', letterSpacing: 0.5,
  },
  errorText: { fontSize: 12, color: colors.error, marginTop: 4 },

  bankSelector: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: colors.authSurface, borderRadius: 14,
    borderWidth: 1, borderColor: colors.authBorder,
    paddingHorizontal: 16, height: 50,
  },
  bankSelectorError: { borderColor: colors.error },
  bankSelectorText: { flex: 1, fontSize: 15, color: colors.text },
  bankArrow: { fontSize: 14, color: colors.authTextSecondary },

  bankList: {
    marginTop: 6,
    backgroundColor: colors.authSurface,
    borderRadius: 14, borderWidth: 1, borderColor: colors.authBorder, overflow: 'hidden',
  },
  bankItem: { flexDirection: 'row', alignItems: 'center', padding: 13 },
  bankItemBorder: { borderBottomWidth: 1, borderBottomColor: colors.authBorder },
  bankItemCode: { fontSize: 12, color: colors.turquoise, fontWeight: '700', width: 38 },
  bankItemName: { flex: 1, fontSize: 14, color: colors.text },
  bankItemCheck: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.turquoise },

  accTypeRow: { flexDirection: 'row', gap: 10 },
  accTypeBtn: {
    flex: 1, flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 14, paddingVertical: 12,
    borderRadius: 12, borderWidth: 1, borderColor: colors.authBorder,
    backgroundColor: colors.authSurface,
  },
  accTypeBtnActive: { borderColor: colors.turquoise, backgroundColor: colors.turquoise + '12' },
  accTypeDot: { width: 8, height: 8, borderRadius: 4, marginRight: 8 },
  accTypeText: { fontSize: 13, color: colors.authTextSecondary, fontWeight: '500' },
  accTypeTextActive: { color: colors.turquoise, fontWeight: '700' },

  rowFields: { flexDirection: 'row' },

  infoBox: {
    flexDirection: 'row', alignItems: 'flex-start',
    backgroundColor: colors.warning + '10',
    borderRadius: 12, borderWidth: 1, borderColor: colors.warning + '25',
    padding: 12, marginBottom: 20,
  },
  infoDot: { width: 7, height: 7, borderRadius: 3.5, backgroundColor: colors.warning, marginRight: 9, marginTop: 4, flexShrink: 0 },
  infoText: { flex: 1, fontSize: 12, color: colors.authTextSecondary, lineHeight: 18 },

  successBox: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: colors.success + '12',
    borderRadius: 12, borderWidth: 1, borderColor: colors.success + '30',
    padding: 12, marginBottom: 16,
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
