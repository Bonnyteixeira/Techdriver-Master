import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, KeyboardAvoidingView, Platform } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Input } from '@shared/components/Input';
import { StepHeader } from '@shared/components/StepHeader';
import { ScreenBackground, LOGO_CLIP_TOP } from '@shared/components';
import { useTheme, ThemeColors, ThemeMode } from '@shared/theme';
import { maskPhone } from '@shared/utils/masks';
import { Routes } from '@navigation/routes';
import { usePassengerRegistrationStore } from '../passengerRegistration.store';
import { validateEmergencyContact } from '../validations/passengerRegistration.schema';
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
    section: { fontSize: 13, fontWeight: '700', color: accentText, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 8 },
    hint: { fontSize: 14, color: c.authTextSecondary, lineHeight: 21, marginBottom: 24 },
    btnPrimary: {
      backgroundColor: c.turquoise, borderRadius: 14,
      paddingVertical: 16, alignItems: 'center', marginTop: 16,
      shadowColor: c.turquoise, shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.35, shadowRadius: 12, elevation: 8,
    },
    btnText: { color: c.black, fontSize: 16, fontWeight: '700' },
    skipBtn: { alignItems: 'center', paddingVertical: 14, marginTop: 4 },
    skipText: { color: c.authTextSecondary, fontSize: 14, fontWeight: '600' },
  });
}

export default function EmergencyContactScreen() {
  const navigation = useNavigation<any>();
  const { colors, theme } = useTheme();
  const styles = useMemo(() => createStyles(colors, theme), [colors, theme]);
  const emergencyContact = usePassengerRegistrationStore((s) => s.emergencyContact);
  const setEmergencyContact = usePassengerRegistrationStore((s) => s.setEmergencyContact);
  const setEmergencyContactSkipped = usePassengerRegistrationStore((s) => s.setEmergencyContactSkipped);

  const [form, setForm] = useState(emergencyContact);
  const [errors, setErrors] = useState<Partial<Record<string, string>>>({});

  const update = (field: keyof typeof form, value: string) => setForm((f) => ({ ...f, [field]: value }));

  const handleNext = () => {
    const errs = validateEmergencyContact(form);
    if (Object.keys(errs).length) { setErrors(errs); return; }
    setEmergencyContact(form);
    setEmergencyContactSkipped(!form.nome.trim() && !form.parentesco.trim() && !form.telefone.trim());
    navigation.navigate(Routes.PASSENGER_REG_PAYMENT);
  };

  const handleSkip = () => {
    setEmergencyContact({ nome: '', parentesco: '', telefone: '' });
    setEmergencyContactSkipped(true);
    navigation.navigate(Routes.PASSENGER_REG_PAYMENT);
  };

  return (
    <ScreenBackground>
      <View style={styles.container}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
          <ScrollView style={styles.scrollArea} contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
            <StepHeader current={STEP.EMERGENCY_CONTACT} total={TOTAL_REGISTRATION_STEPS} onBack={() => navigation.goBack()} />

            <Text style={styles.title}>
              Criar <Text style={styles.titleAccent}>sua conta</Text>
            </Text>
            <Text style={styles.section}>Contato de emergência</Text>
            <Text style={styles.hint}>
              Opcional — alguém que possamos avisar em caso de emergência durante uma corrida. Você pode pular esta etapa e adicionar depois.
            </Text>

            <Input dark label="Nome" value={form.nome}
              onChangeText={(v) => update('nome', v)}
              autoCapitalize="words" placeholder="Nome completo" error={errors.nome} />

            <Input dark label="Parentesco" value={form.parentesco}
              onChangeText={(v) => update('parentesco', v)}
              placeholder="Ex.: Mãe, cônjuge, amigo..." error={errors.parentesco} />

            <Input dark label="Telefone" value={form.telefone}
              onChangeText={(v) => update('telefone', maskPhone(v))}
              keyboardType="phone-pad" maxLength={15}
              placeholder="(11) 99999-9999" error={errors.telefone} />

            <TouchableOpacity style={styles.btnPrimary} onPress={handleNext} activeOpacity={0.85}>
              <Text style={styles.btnText}>Continuar  →</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.skipBtn} onPress={handleSkip}>
              <Text style={styles.skipText}>Pular esta etapa</Text>
            </TouchableOpacity>
          </ScrollView>
        </KeyboardAvoidingView>
      </View>
    </ScreenBackground>
  );
}
