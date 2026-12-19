import React, { useState, useMemo } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, KeyboardAvoidingView, Platform } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Input } from '@shared/components/Input';
import { Dropdown } from '@shared/components/Dropdown';
import { StepHeader } from '@shared/components/StepHeader';
import { ScreenBackground, LOGO_CLIP_TOP } from '@shared/components';
import { useTheme, ThemeColors, ThemeMode } from '@shared/theme';
import { Routes } from '@navigation/routes';
import { useAuth } from '@core/auth/AuthContext';
import { isContaExistente } from '@modules/shared/profiles/profiles.service';
import { useDriverRegistrationStore } from '../driverRegistration.store';
import { validateBanking } from '../validations/driverRegistration.schema';
import { BANKS, ACCOUNT_TYPES, PIX_KEY_TYPES } from '../constants/banks';
import { STEP, TOTAL_REGISTRATION_STEPS } from '../constants/steps';

function createStyles(c: ThemeColors, theme: ThemeMode) {
  const textColor = theme === 'gold' ? c.authText : c.text;
  const accentText = theme === 'gold' ? c.authText : c.turquoiseText;
  return StyleSheet.create({
    container: { flex: 1 },
    scrollArea: { flex: 1, marginTop: LOGO_CLIP_TOP },
    scroll: { flexGrow: 1, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 32 },
    title: { fontSize: 22, fontWeight: '700', color: textColor, marginBottom: 14 },
    titleAccent: { color: accentText },
    section: { fontSize: 13, fontWeight: '700', color: accentText, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 10 },
    row: { flexDirection: 'row', gap: 12 },
    half: { flex: 1 },
    btnPrimary: {
      backgroundColor: c.turquoise, borderRadius: 14,
      paddingVertical: 16, alignItems: 'center', marginTop: 8,
      shadowColor: c.turquoise, shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.35, shadowRadius: 12, elevation: 8,
    },
    btnText: { color: c.black, fontSize: 16, fontWeight: '700' },
  });
}

export default function BankingScreen() {
  const navigation = useNavigation<any>();
  const { colors, theme } = useTheme();
  const styles = useMemo(() => createStyles(colors, theme), [colors, theme]);
  const banking = useDriverRegistrationStore((s) => s.banking);
  const setBanking = useDriverRegistrationStore((s) => s.setBanking);
  const setStep = useDriverRegistrationStore((s) => s.setStep);

  const [form, setForm] = useState(banking);
  const [errors, setErrors] = useState<Partial<Record<string, string>>>({});
  const { user } = useAuth();

  const handleNext = () => {
    const errs = validateBanking(form);
    if (Object.keys(errs).length) { setErrors(errs); return; }
    setBanking(form);
    // RN-075 — conta de passageiro já tem senha: pula a etapa de credenciais.
    // Conta existente (RN-075) e "Completar cadastro" já têm login: sem Etapa de credenciais.
    if (isContaExistente(user) || useDriverRegistrationStore.getState().completar) { setStep(STEP.CONTRACT); navigation.navigate(Routes.DRIVER_REG_CONTRACT); return; }
    setStep(STEP.CREDENTIALS);
    navigation.navigate(Routes.DRIVER_REG_CREDENTIALS);
  };

  return (
    <ScreenBackground>
    <View style={styles.container}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView style={styles.scrollArea} contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <StepHeader current={STEP.BANKING} total={TOTAL_REGISTRATION_STEPS} onBack={() => navigation.goBack()} />

          <Text style={styles.title}>
            Cadastro <Text style={styles.titleAccent}>Motorista</Text>
          </Text>
          <Text style={styles.section}>Dados bancários</Text>

          <Dropdown
            dark label="Banco" title="Selecione o banco"
            value={form.bank ? BANKS.find((b) => b.label === form.bank)?.id ?? null : null}
            options={BANKS} placeholder="Selecione o banco" error={errors.bank}
            onSelect={(id) => setForm((f) => ({ ...f, bank: BANKS.find((b) => b.id === id)?.label ?? id }))}
          />

          <View style={styles.row}>
            <View style={styles.half}>
              <Input dark label="Agência" value={form.agency}
                onChangeText={(v) => setForm((f) => ({ ...f, agency: v }))}
                keyboardType="numeric" placeholder="0000" error={errors.agency} />
            </View>
            <View style={styles.half}>
              <Input dark label="Conta" value={form.account}
                onChangeText={(v) => setForm((f) => ({ ...f, account: v }))}
                keyboardType="numeric" placeholder="00000-0" error={errors.account} />
            </View>
          </View>

          <Dropdown
            dark label="Tipo de conta" title="Selecione o tipo de conta"
            value={form.accountType} options={ACCOUNT_TYPES}
            placeholder="Selecione o tipo de conta" error={errors.accountType}
            onSelect={(id) => setForm((f) => ({ ...f, accountType: id as typeof f.accountType }))}
          />

          <Dropdown
            dark label="Tipo de chave Pix" title="Selecione o tipo de chave"
            value={form.pixKeyType} options={PIX_KEY_TYPES}
            placeholder="Selecione o tipo de chave" error={errors.pixKeyType}
            onSelect={(id) => setForm((f) => ({ ...f, pixKeyType: id as typeof f.pixKeyType }))}
          />

          <Input dark label="Chave Pix" value={form.pixKeyValue}
            onChangeText={(v) => setForm((f) => ({ ...f, pixKeyValue: v }))}
            placeholder="Sua chave Pix" error={errors.pixKeyValue} />

          <TouchableOpacity style={styles.btnPrimary} onPress={handleNext} activeOpacity={0.85}>
            <Text style={styles.btnText}>Continuar  →</Text>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
    </ScreenBackground>
  );
}
