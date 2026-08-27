import React, { useEffect, useState } from 'react';
import { Modal, View, Text, StyleSheet, TouchableOpacity, TextInput, ScrollView, Pressable, KeyboardAvoidingView, Platform, ActivityIndicator } from 'react-native';
import { useTheme, ThemeColors } from '@shared/theme';
import { maskCPF } from '@shared/utils/masks';
import { BankAccount, BankAccountType, CreateBankAccountInput } from '@modules/driver/services/paymentMethods.service';
import { useHideStatusBarOnVisible } from '@shared/hooks/useHideStatusBarOnVisible';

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

type Errors = Partial<Record<'bank' | 'agency' | 'account' | 'holderName' | 'holderCpf', string>>;

interface Props {
  visible: boolean;
  initial?: BankAccount | null;
  onClose: () => void;
  onSubmit: (input: CreateBankAccountInput) => Promise<void>;
}

function Field({ label, value, onChange, placeholder, keyboardType = 'default', error, colors }: {
  label: string; value: string; onChange: (v: string) => void;
  placeholder?: string; keyboardType?: any; error?: string; colors: ThemeColors;
}) {
  return (
    <View style={{ marginBottom: 16 }}>
      <Text style={{ fontSize: 11, fontWeight: '700', color: colors.authTextSecondary, marginBottom: 7, textTransform: 'uppercase', letterSpacing: 0.5 }}>{label}</Text>
      <TextInput
        style={{
          height: 48, fontSize: 15, color: colors.text, paddingHorizontal: 14, borderRadius: 12,
          backgroundColor: colors.authSurface + 'A8',
        }}
        value={value}
        onChangeText={onChange}
        placeholder={placeholder ?? ''}
        placeholderTextColor={colors.authPlaceholder}
        keyboardType={keyboardType}
        autoCapitalize="none"
        underlineColorAndroid="transparent"
      />
      {error ? <Text style={{ fontSize: 11, color: colors.error, marginTop: 5 }}>{error}</Text> : null}
    </View>
  );
}

// Bottom sheet de cadastro — sem Card/caixa com borda (mesma linguagem
// visual de TransactionDetailSheet.tsx). Lista de bancos herdada da antiga
// BankAccountScreen.tsx (mock, removida) antes de apagá-la.
export default function AddBankAccountSheet({ visible, initial, onClose, onSubmit }: Props) {
  const { colors } = useTheme();
  const s = createStyles(colors);
  const isEditing = !!initial;
  useHideStatusBarOnVisible(visible);
  const [bankId, setBankId] = useState('');
  const [showBanks, setShowBanks] = useState(false);
  const [accountType, setAccountType] = useState<BankAccountType>('CORRENTE');
  const [agency, setAgency] = useState('');
  const [account, setAccount] = useState('');
  const [digit, setDigit] = useState('');
  const [holderName, setHolderName] = useState('');
  const [holderCpf, setHolderCpf] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);

  const selectedBank = BANKS.find((b) => b.id === bankId);

  const reset = () => {
    setBankId(''); setShowBanks(false); setAccountType('CORRENTE'); setAgency(''); setAccount('');
    setDigit(''); setHolderName(''); setHolderCpf(''); setErrors({}); setSaving(false);
  };

  useEffect(() => {
    if (!visible) return;
    if (initial) {
      setBankId(initial.bankCode ?? '');
      setAccountType(initial.accountType);
      setAgency(initial.agency);
      setAccount(initial.account);
      setDigit(initial.accountDigit ?? '');
      setHolderName(initial.holderName);
      setHolderCpf(maskCPF(initial.holderCpf));
    } else {
      reset();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, initial]);

  const handleClose = () => { if (!saving) { reset(); onClose(); } };

  const handleSave = async () => {
    if (saving) return;
    const errs: Errors = {};
    if (!selectedBank) errs.bank = 'Selecione o banco';
    if (agency.replace(/\D/g, '').length < 3) errs.agency = 'Agência inválida';
    if (account.replace(/\D/g, '').length < 4) errs.account = 'Número de conta inválido';
    if (holderName.trim().length < 2) errs.holderName = 'Informe o nome do titular';
    if (holderCpf.replace(/\D/g, '').length < 11) errs.holderCpf = 'CPF inválido';
    if (Object.keys(errs).length) { setErrors(errs); return; }

    setSaving(true);
    try {
      await onSubmit({
        bankCode: selectedBank!.id, bankName: selectedBank!.name, accountType,
        agency, account, accountDigit: digit || undefined,
        holderName: holderName.trim(), holderCpf: holderCpf.replace(/\D/g, ''),
      });
      reset();
    } catch (err: any) {
      setErrors({ bank: err?.response?.data?.message ?? 'Não foi possível salvar a conta. Tente novamente.' });
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={handleClose}>
      <Pressable style={s.backdrop} onPress={handleClose} />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={s.sheetWrap}>
        <View style={s.sheet}>
          <View style={s.handle} />
          <View style={s.headerRow}>
            <Text style={s.headerTitle}>{isEditing ? 'Editar conta bancária' : 'Adicionar conta bancária'}</Text>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ maxHeight: 480 }}>
            <View style={{ marginBottom: 16 }}>
              <Text style={{ fontSize: 11, fontWeight: '700', color: colors.authTextSecondary, marginBottom: 7, textTransform: 'uppercase', letterSpacing: 0.5 }}>Banco</Text>
              <TouchableOpacity
                style={s.bankSelector}
                onPress={() => setShowBanks((v) => !v)}
                activeOpacity={0.8}
              >
                <Text style={[s.bankSelectorText, !selectedBank && { color: colors.authPlaceholder }]}>
                  {selectedBank ? `${selectedBank.id} — ${selectedBank.name}` : 'Selecione o banco'}
                </Text>
                <Text style={{ fontSize: 13, color: colors.authTextSecondary }}>{showBanks ? '˄' : '˅'}</Text>
              </TouchableOpacity>
              {errors.bank ? <Text style={{ fontSize: 11, color: colors.error, marginTop: 5 }}>{errors.bank}</Text> : null}
              {showBanks && (
                <View style={{ marginTop: 8, gap: 4 }}>
                  {BANKS.map((b) => (
                    <TouchableOpacity
                      key={b.id}
                      style={s.bankItem}
                      onPress={() => { setBankId(b.id); setShowBanks(false); setErrors((e) => ({ ...e, bank: undefined })); }}
                      activeOpacity={0.8}
                    >
                      <Text style={{ fontSize: 11, color: colors.turquoiseText, fontWeight: '700', width: 34 }}>{b.id}</Text>
                      <Text style={{ flex: 1, fontSize: 13, color: colors.text }}>{b.name}</Text>
                      {bankId === b.id && <View style={{ width: 7, height: 7, borderRadius: 3.5, backgroundColor: colors.turquoise }} />}
                    </TouchableOpacity>
                  ))}
                </View>
              )}
            </View>

            <View style={{ marginBottom: 16 }}>
              <Text style={{ fontSize: 11, fontWeight: '700', color: colors.authTextSecondary, marginBottom: 7, textTransform: 'uppercase', letterSpacing: 0.5 }}>Tipo de conta</Text>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {(['CORRENTE', 'POUPANCA'] as BankAccountType[]).map((t) => (
                  <TouchableOpacity
                    key={t}
                    style={[s.typeBtn, accountType === t && { backgroundColor: colors.turquoise }]}
                    onPress={() => setAccountType(t)}
                    activeOpacity={0.8}
                  >
                    <Text style={[s.typeBtnText, accountType === t && { color: colors.white, fontWeight: '700' }]}>
                      {t === 'CORRENTE' ? 'Conta corrente' : 'Conta poupança'}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            <Field label="Agência" value={agency} onChange={(v) => { setAgency(v.replace(/\D/g, '')); setErrors((e) => ({ ...e, agency: undefined })); }} placeholder="0000" keyboardType="numeric" error={errors.agency} colors={colors} />

            <View style={{ flexDirection: 'row', gap: 12 }}>
              <View style={{ flex: 2 }}>
                <Field label="Conta" value={account} onChange={(v) => { setAccount(v.replace(/\D/g, '')); setErrors((e) => ({ ...e, account: undefined })); }} placeholder="00000000" keyboardType="numeric" error={errors.account} colors={colors} />
              </View>
              <View style={{ flex: 1 }}>
                <Field label="Dígito" value={digit} onChange={(v) => setDigit(v.replace(/\D/g, '').slice(0, 1))} placeholder="0" keyboardType="numeric" colors={colors} />
              </View>
            </View>

            <Field label="Titular" value={holderName} onChange={(v) => { setHolderName(v); setErrors((e) => ({ ...e, holderName: undefined })); }} placeholder="Nome completo" error={errors.holderName} colors={colors} />
            <Field label="CPF do titular" value={holderCpf} onChange={(v) => { setHolderCpf(maskCPF(v)); setErrors((e) => ({ ...e, holderCpf: undefined })); }} placeholder="000.000.000-00" keyboardType="numeric" error={errors.holderCpf} colors={colors} />

            <Text style={s.infoText}>
              Certifique-se de que os dados estão corretos. Transferências pra conta errada não podem ser revertidas.
            </Text>
          </ScrollView>

          <View style={s.actionsRow}>
            <TouchableOpacity style={s.cancelBtn} onPress={handleClose} activeOpacity={0.8} disabled={saving}>
              <Text style={s.cancelBtnText}>Cancelar</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[s.saveBtn, saving && { opacity: 0.7 }]} onPress={handleSave} activeOpacity={0.85} disabled={saving}>
              {saving ? <ActivityIndicator color={colors.black} /> : <Text style={s.saveBtnText}>{isEditing ? 'Salvar alterações' : 'Salvar conta'}</Text>}
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)' },
    sheetWrap: { position: 'absolute', left: 0, right: 0, bottom: 0 },
    sheet: {
      backgroundColor: c.card, borderTopLeftRadius: 28, borderTopRightRadius: 28,
      paddingHorizontal: 22, paddingTop: 10, paddingBottom: 28,
      shadowColor: '#000', shadowOffset: { width: 0, height: -6 }, shadowOpacity: 0.3, shadowRadius: 20, elevation: 12,
    },
    handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: c.authBorder, alignSelf: 'center', marginBottom: 16 },
    headerRow: { marginBottom: 18 },
    headerTitle: { fontSize: 16, fontWeight: '700', color: c.text },

    bankSelector: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
      backgroundColor: c.authSurface + 'A8', borderRadius: 12, paddingHorizontal: 14, height: 48,
    },
    bankSelectorText: { fontSize: 14, color: c.text },
    bankItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, paddingHorizontal: 4 },

    typeBtn: { flex: 1, paddingVertical: 12, borderRadius: 12, backgroundColor: c.authSurface + 'A8', alignItems: 'center' },
    typeBtnText: { fontSize: 12.5, color: c.authTextSecondary, fontWeight: '600' },

    infoText: { fontSize: 11.5, color: c.authTextSecondary, lineHeight: 17, marginTop: 4, marginBottom: 12 },

    actionsRow: { flexDirection: 'row', gap: 10, marginTop: 14 },
    cancelBtn: { flex: 1, paddingVertical: 14, borderRadius: 14, alignItems: 'center', backgroundColor: c.authSurface + 'A8' },
    cancelBtnText: { fontSize: 14, fontWeight: '600', color: c.authTextSecondary },
    saveBtn: { flex: 2, paddingVertical: 14, borderRadius: 14, alignItems: 'center', backgroundColor: c.turquoise },
    saveBtnText: { fontSize: 14, fontWeight: '700', color: c.black },
  });
}
