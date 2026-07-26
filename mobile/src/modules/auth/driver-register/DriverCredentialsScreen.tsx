import React, { useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView,
  TouchableOpacity, KeyboardAvoidingView, Platform,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Input } from '@shared/components/Input';
import { StepHeader } from '@shared/components/StepHeader';
import DevNavBar from '@shared/components/DevNavBar/DevNavBar';
import { useThemedStyles, useTheme, ThemeColors } from '@shared/theme';
import { validatePassword } from '@modules/auth/auth.schema';
import { Routes } from '@navigation/routes';
import { useRegisterStore } from '../register.store';

function Req({ met, label }: { met: boolean; label: string }) {
  const { colors } = useTheme();
  const s = StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', marginRight: 12, marginBottom: 6 },
    dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.authBorder, marginRight: 6 },
    dotMet: { backgroundColor: colors.turquoise },
    label: { fontSize: 12, color: colors.authPlaceholder },
    labelMet: { color: colors.turquoise },
  });
  return (
    <View style={s.row}>
      <View style={[s.dot, met && s.dotMet]} />
      <Text style={[s.label, met && s.labelMet]}>{label}</Text>
    </View>
  );
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: c.authBg },
    scroll: { flexGrow: 1, padding: 24, paddingBottom: 40 },
    title: { fontSize: 26, fontWeight: '700', color: c.text, marginBottom: 20 },
    titleAccent: { color: c.turquoise },
    section: { fontSize: 14, fontWeight: '700', color: c.turquoise, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 12 },
    emailHint: { fontSize: 13, color: c.authTextSecondary, marginBottom: 20 },
    emailValue: { color: c.text, fontWeight: '600' },
    inputWrap: { position: 'relative' },
    eyeBtn: { position: 'absolute', right: 0, top: 2 },
    eyeText: { fontSize: 13, color: c.turquoise, fontWeight: '500' },
    reqRow: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: 16, marginTop: -4 },
    btnPrimary: {
      backgroundColor: c.turquoise, borderRadius: 14,
      paddingVertical: 16, alignItems: 'center', marginTop: 8,
      shadowColor: c.turquoise, shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.35, shadowRadius: 12, elevation: 8,
    },
    btnText: { color: c.black, fontSize: 16, fontWeight: '700' },
  });
}

export default function DriverCredentialsScreen() {
  const navigation = useNavigation<any>();
  const { driver, setDriver } = useRegisterStore();
  const styles = useThemedStyles(createStyles);

  const [password, setPassword] = useState(driver.password);
  const [confirm, setConfirm] = useState(driver.confirmPassword);
  const [showPass, setShowPass] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [errors, setErrors] = useState<{ password?: string; confirmPassword?: string }>({});

  const hasLength = password.length >= 8;
  const hasUpper = /[A-Z]/.test(password);
  const hasLower = /[a-z]/.test(password);
  const hasNumber = /[0-9]/.test(password);

  const handleNext = () => {
    const errs = validatePassword(password, confirm);
    if (Object.keys(errs).length) { setErrors(errs); return; }
    setDriver({ password, confirmPassword: confirm });
    navigation.navigate(Routes.DRIVER_CONTRACT);
  };

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <StepHeader current={5} total={6} onBack={() => navigation.goBack()} />

          <Text style={styles.title}>
            Cadastro <Text style={styles.titleAccent}>Motorista</Text>
          </Text>
          <Text style={styles.section}>Credenciais de acesso</Text>

          <Text style={styles.emailHint}>
            Login: <Text style={styles.emailValue}>{driver.email || 'e-mail informado no passo 2'}</Text>
          </Text>

          <View style={styles.inputWrap}>
            <Input dark label="Senha" value={password}
              onChangeText={setPassword} secureTextEntry={!showPass}
              placeholder="Crie uma senha" error={errors.password} />
            <TouchableOpacity style={styles.eyeBtn} onPress={() => setShowPass((v) => !v)}>
              <Text style={styles.eyeText}>{showPass ? 'Ocultar' : 'Mostrar'}</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.reqRow}>
            <Req met={hasLength} label="Min. 8 caracteres" />
            <Req met={hasUpper} label="Letra maiuscula" />
            <Req met={hasLower} label="Letra minuscula" />
            <Req met={hasNumber} label="Numero" />
          </View>

          <View style={styles.inputWrap}>
            <Input dark label="Confirmar senha" value={confirm}
              onChangeText={setConfirm} secureTextEntry={!showConfirm}
              placeholder="Confirme sua senha" error={errors.confirmPassword} />
            <TouchableOpacity style={styles.eyeBtn} onPress={() => setShowConfirm((v) => !v)}>
              <Text style={styles.eyeText}>{showConfirm ? 'Ocultar' : 'Mostrar'}</Text>
            </TouchableOpacity>
          </View>

          <TouchableOpacity style={styles.btnPrimary} onPress={handleNext} activeOpacity={0.85}>
            <Text style={styles.btnText}>Continuar  →</Text>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
      <DevNavBar
        label="Mot. 5/6 — Credenciais"
        onPrev={() => navigation.navigate(Routes.DRIVER_BANKING_REGISTER)}
        onNext={() => navigation.navigate(Routes.DRIVER_CONTRACT)}
      />
    </SafeAreaView>
  );
}
