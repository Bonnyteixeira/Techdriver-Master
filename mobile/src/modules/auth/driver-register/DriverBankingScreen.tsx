import React, { useState } from 'react';
import { Text, StyleSheet, ScrollView, TouchableOpacity, KeyboardAvoidingView, Platform } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Input } from '@shared/components/Input';
import { StepHeader } from '@shared/components/StepHeader';
import DevNavBar from '@shared/components/DevNavBar/DevNavBar';
import { useThemedStyles, ThemeColors } from '@shared/theme';
import { validateBanking } from '@modules/auth/auth.schema';
import { Routes } from '@navigation/routes';
import { useRegisterStore } from '../register.store';

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: c.authBg },
    scroll: { flexGrow: 1, padding: 24, paddingBottom: 40 },
    title: { fontSize: 26, fontWeight: '700', color: c.text, marginBottom: 20 },
    titleAccent: { color: c.turquoise },
    section: { fontSize: 14, fontWeight: '700', color: c.turquoise, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 16 },
    btnPrimary: {
      backgroundColor: c.turquoise, borderRadius: 14,
      paddingVertical: 16, alignItems: 'center', marginTop: 8,
      shadowColor: c.turquoise, shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.35, shadowRadius: 12, elevation: 8,
    },
    btnText: { color: c.black, fontSize: 16, fontWeight: '700' },
  });
}

export default function DriverBankingScreen() {
  const navigation = useNavigation<any>();
  const { driver, setDriver } = useRegisterStore();
  const styles = useThemedStyles(createStyles);

  const [form, setForm] = useState({
    bank: driver.bank, agency: driver.agency,
    account: driver.account, pix: driver.pix,
  });
  const [errors, setErrors] = useState<Partial<Record<string, string>>>({});

  const update = (field: string, value: string) => setForm((f) => ({ ...f, [field]: value }));

  const handleNext = () => {
    const errs = validateBanking(form);
    if (Object.keys(errs).length) { setErrors(errs); return; }
    setDriver(form);
    navigation.navigate(Routes.DRIVER_CREDENTIALS);
  };

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <StepHeader current={4} total={6} onBack={() => navigation.goBack()} />

          <Text style={styles.title}>
            Cadastro <Text style={styles.titleAccent}>Motorista</Text>
          </Text>
          <Text style={styles.section}>Dados bancarios</Text>

          <Input dark label="Banco" value={form.bank}
            onChangeText={(v) => update('bank', v)}
            placeholder="Ex: Nubank, Itau, Bradesco"
            autoCapitalize="words" error={errors.bank} />

          <Input dark label="Agencia" value={form.agency}
            onChangeText={(v) => update('agency', v.replace(/\D/g, ''))}
            keyboardType="numeric" placeholder="0000"
            error={errors.agency} />

          <Input dark label="Conta (com digito)" value={form.account}
            onChangeText={(v) => update('account', v)}
            keyboardType="numeric" placeholder="00000-0"
            error={errors.account} />

          <Input dark label="Chave PIX (opcional)" value={form.pix}
            onChangeText={(v) => update('pix', v)}
            autoCapitalize="none"
            placeholder="CPF, e-mail, telefone ou chave aleatoria"
            error={errors.pix} />

          <TouchableOpacity style={styles.btnPrimary} onPress={handleNext} activeOpacity={0.85}>
            <Text style={styles.btnText}>Continuar  →</Text>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
      <DevNavBar
        label="Mot. 4/6 — Banco"
        onPrev={() => navigation.navigate(Routes.DRIVER_DOCUMENTS_REGISTER)}
        onNext={() => navigation.navigate(Routes.DRIVER_CREDENTIALS)}
      />
    </SafeAreaView>
  );
}
