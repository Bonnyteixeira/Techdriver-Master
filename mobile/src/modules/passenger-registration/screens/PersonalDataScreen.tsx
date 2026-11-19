import React, { useMemo, useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, KeyboardAvoidingView, Platform } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Input } from '@shared/components/Input';
import { StepHeader } from '@shared/components/StepHeader';
import { ScreenBackground, LOGO_CLIP_TOP } from '@shared/components';
import { useTheme, ThemeColors, ThemeMode } from '@shared/theme';
import { maskCPF, maskPhone, maskDate } from '@shared/utils/masks';
import { Routes } from '@navigation/routes';
import { telefoneJaVerificado } from '@modules/shared/phone-otp/phoneOtp';
import { usePassengerRegistrationStore } from '../passengerRegistration.store';
import { validatePersonalData } from '../validations/passengerRegistration.schema';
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
    section: { fontSize: 13, fontWeight: '700', color: accentText, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 10, marginTop: 8 },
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

export default function PersonalDataScreen() {
  const navigation = useNavigation<any>();
  const { colors, theme } = useTheme();
  const styles = useMemo(() => createStyles(colors, theme), [colors, theme]);
  const personal = usePassengerRegistrationStore((s) => s.personal);
  const setPersonal = usePassengerRegistrationStore((s) => s.setPersonal);

  const [form, setForm] = useState(personal);
  const [errors, setErrors] = useState<Partial<Record<string, string>>>({});

  const update = (field: keyof typeof form, value: string) => setForm((f) => ({ ...f, [field]: value }));
  // Vermelho só onde falta dado obrigatório: um campo já marcado perde o erro
  // assim que fica válido (inclusive pelo autopreenchimento do CEP) — antes a
  // borda vermelha ficava até o próximo toque em Continuar. Campo nunca
  // marcado não fica vermelho antes do Continuar.
  useEffect(() => {
    setErrors((prev) => {
      if (!Object.keys(prev).length) return prev;
      const atual = validatePersonalData(form as any) as Record<string, string | undefined>;
      const prox: Record<string, string> = {};
      for (const k of Object.keys(prev)) if (atual[k]) prox[k] = atual[k] as string;
      return prox;
    });
  }, [form]);

  const handleNext = () => {
    const errs = validatePersonalData(form);
    if (Object.keys(errs).length) { setErrors(errs); return; }
    setPersonal(form);
    // RN-038 — telefone precisa ser confirmado por OTP (WhatsApp ou SMS; uma vez por número).
    if (telefoneJaVerificado(form.phone)) navigation.navigate(Routes.PASSENGER_REG_ADDRESS);
    else navigation.navigate(Routes.PASSENGER_REG_PHONE_OTP, { phone: form.phone, purpose: 'CADASTRO_PASSAGEIRO', next: Routes.PASSENGER_REG_ADDRESS });
  };

  return (
    <ScreenBackground>
      <View style={styles.container}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
          <ScrollView style={styles.scrollArea} contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
            <StepHeader current={STEP.PERSONAL} total={TOTAL_REGISTRATION_STEPS} onBack={() => navigation.goBack()} />

            <Text style={styles.title}>
              Criar <Text style={styles.titleAccent}>sua conta</Text>
            </Text>
            <Text style={styles.section}>Dados pessoais</Text>

            <View style={styles.row}>
              <View style={styles.half}>
                <Input dark required label="Nome" value={form.name}
                  onChangeText={(v) => update('name', v)}
                  autoCapitalize="words" placeholder="Seu nome" error={errors.name} />
              </View>
              <View style={styles.half}>
                <Input dark required label="Sobrenome" value={form.lastName}
                  onChangeText={(v) => update('lastName', v)}
                  autoCapitalize="words" placeholder="Sobrenome" error={errors.lastName} />
              </View>
            </View>

            <Input dark required label="E-mail" value={form.email}
              onChangeText={(v) => update('email', v.toLowerCase())}
              keyboardType="email-address" autoCapitalize="none"
              placeholder="seu@email.com" error={errors.email} />

            <Input dark required label="Telefone" value={form.phone}
              onChangeText={(v) => update('phone', maskPhone(v))}
              keyboardType="phone-pad" maxLength={15}
              placeholder="(11) 99999-9999" error={errors.phone} />

            <Input dark required label="CPF" value={form.cpf}
              onChangeText={(v) => update('cpf', maskCPF(v))}
              keyboardType="numeric" maxLength={14}
              placeholder="000.000.000-00" error={errors.cpf} />

            <Input dark required label="Data de nascimento" value={form.birthDate}
              onChangeText={(v) => update('birthDate', maskDate(v))}
              keyboardType="numeric" maxLength={10}
              placeholder="dd/mm/aaaa" error={errors.birthDate} />

            <TouchableOpacity style={styles.btnPrimary} onPress={handleNext} activeOpacity={0.85}>
              <Text style={styles.btnText}>Continuar  →</Text>
            </TouchableOpacity>
          </ScrollView>
        </KeyboardAvoidingView>
      </View>
    </ScreenBackground>
  );
}
