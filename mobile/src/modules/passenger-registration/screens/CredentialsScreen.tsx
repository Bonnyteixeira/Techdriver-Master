import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, KeyboardAvoidingView, Platform } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Input } from '@shared/components/Input';
import { PasswordStrengthMeter } from '@shared/components/PasswordStrengthMeter';
import { StepHeader } from '@shared/components/StepHeader';
import { ScreenBackground, LOGO_CLIP_TOP } from '@shared/components';
import { useTheme, ThemeColors, ThemeMode } from '@shared/theme';
import { Routes } from '@navigation/routes';
import BiometricEnrollCard from '@modules/auth/biometric/BiometricEnrollCard';
import { usePassengerRegistrationStore } from '../passengerRegistration.store';
import { validateCredentials } from '../validations/passengerRegistration.schema';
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
    emailHint: { fontSize: 13, color: c.authTextSecondary, marginBottom: 12 },
    emailValue: { color: textColor, fontWeight: '600' },
    inputWrap: { position: 'relative' },
    eyeBtn: { position: 'absolute', right: 0, top: 2 },
    eyeText: { fontSize: 13, color: accentText, fontWeight: '500' },
    btnPrimary: {
      backgroundColor: c.turquoise, borderRadius: 14,
      paddingVertical: 16, alignItems: 'center', marginTop: 32,
      shadowColor: c.turquoise, shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.35, shadowRadius: 12, elevation: 8,
    },
    btnText: { color: c.black, fontSize: 16, fontWeight: '700' },
  });
}

export default function CredentialsScreen() {
  const navigation = useNavigation<any>();
  const { colors, theme } = useTheme();
  const styles = useMemo(() => createStyles(colors, theme), [colors, theme]);
  const email = usePassengerRegistrationStore((s) => s.personal.email);
  const password = usePassengerRegistrationStore((s) => s.password);
  const confirmPassword = usePassengerRegistrationStore((s) => s.confirmPassword);
  const setCredentials = usePassengerRegistrationStore((s) => s.setCredentials);
  const biometricOptIn = usePassengerRegistrationStore((s) => s.biometricOptIn);
  const setBiometricOptIn = usePassengerRegistrationStore((s) => s.setBiometricOptIn);

  const [pass, setPass] = useState(password);
  const [confirm, setConfirm] = useState(confirmPassword);
  const [showPass, setShowPass] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [errors, setErrors] = useState<{ password?: string; confirmPassword?: string }>({});

  const handleNext = () => {
    const errs = validateCredentials(pass, confirm);
    if (Object.keys(errs).length) { setErrors(errs); return; }
    setCredentials(pass, confirm);
    navigation.navigate(Routes.PASSENGER_REG_EMERGENCY_CONTACT);
  };

  return (
    <ScreenBackground>
      <View style={styles.container}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
          <ScrollView style={styles.scrollArea} contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
            <StepHeader current={STEP.CREDENTIALS} total={TOTAL_REGISTRATION_STEPS} onBack={() => navigation.goBack()} />

            <Text style={styles.title}>
              Criar <Text style={styles.titleAccent}>sua conta</Text>
            </Text>
            <Text style={styles.section}>Credenciais de acesso</Text>

            <Text style={styles.emailHint}>
              Login: <Text style={styles.emailValue}>{email || 'e-mail informado no passo anterior'}</Text>
            </Text>

            <View style={styles.inputWrap}>
              <Input dark label="Senha" value={pass}
                onChangeText={setPass} secureTextEntry={!showPass}
                placeholder="Crie uma senha" error={errors.password} />
              <TouchableOpacity style={styles.eyeBtn} onPress={() => setShowPass((v) => !v)}>
                <Text style={styles.eyeText}>{showPass ? 'Ocultar' : 'Mostrar'}</Text>
              </TouchableOpacity>
            </View>

            <PasswordStrengthMeter password={pass} dark />

            <View style={styles.inputWrap}>
              <Input dark label="Confirmar senha" value={confirm}
                onChangeText={setConfirm} secureTextEntry={!showConfirm}
                placeholder="Confirme sua senha" error={errors.confirmPassword} />
              <TouchableOpacity style={styles.eyeBtn} onPress={() => setShowConfirm((v) => !v)}>
                <Text style={styles.eyeText}>{showConfirm ? 'Ocultar' : 'Mostrar'}</Text>
              </TouchableOpacity>
            </View>

            <BiometricEnrollCard value={biometricOptIn} onChange={setBiometricOptIn} />

            <TouchableOpacity style={styles.btnPrimary} onPress={handleNext} activeOpacity={0.85}>
              <Text style={styles.btnText}>Continuar  →</Text>
            </TouchableOpacity>
          </ScrollView>
        </KeyboardAvoidingView>
      </View>
    </ScreenBackground>
  );
}
