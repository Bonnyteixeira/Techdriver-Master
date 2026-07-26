import React, { useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity,
  KeyboardAvoidingView, Platform, ScrollView,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Input } from '@shared/components/Input';
import { useThemedStyles, ThemeColors } from '@shared/theme';
import { Routes } from '@navigation/routes';
import { useAuth } from '@core/auth/AuthContext';
import { useAppStore } from '@store/app.store';
import { validateLogin } from '@modules/auth/auth.schema';
import TechDriverLogo from '@shared/components/TechDriverLogo/TechDriverLogo';
import DevNavBar from '@shared/components/DevNavBar/DevNavBar';

type LoginForm = { email: string; password: string };

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: c.authBg },
    scroll: { flexGrow: 1, padding: 24, paddingTop: 32 },
    logoWrap: { alignItems: 'center', marginBottom: 32 },

    headline: { fontSize: 26, fontWeight: '700', color: c.text, marginBottom: 6 },
    sub: { fontSize: 15, color: c.authTextSecondary, marginBottom: 28 },

    tabs: {
      flexDirection: 'row',
      borderBottomWidth: 1,
      borderBottomColor: c.authBorder,
      marginBottom: 28,
    },
    tab: {
      flex: 1, paddingBottom: 12, alignItems: 'center',
      borderBottomWidth: 2, borderBottomColor: 'transparent', marginBottom: -1,
    },
    tabActive: { borderBottomColor: c.turquoise },
    tabText: { fontSize: 13, fontWeight: '700', color: c.authTextSecondary, letterSpacing: 0.5 },
    tabTextActive: { color: c.turquoise },

    passWrap: { position: 'relative' },
    eyeBtn: { position: 'absolute', right: 0, top: 2 },
    eyeText: { fontSize: 13, color: c.turquoise, fontWeight: '500' },

    forgot: { color: c.turquoise, textAlign: 'right', marginBottom: 28, fontWeight: '500', fontSize: 14 },

    btnPrimary: {
      backgroundColor: c.turquoise,
      borderRadius: 14,
      paddingVertical: 16,
      alignItems: 'center',
      marginBottom: 28,
      shadowColor: c.turquoise,
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.35,
      shadowRadius: 12,
      elevation: 8,
    },
    btnDisabled: { opacity: 0.6 },
    btnPrimaryText: { color: c.black, fontSize: 16, fontWeight: '700', letterSpacing: 0.3 },

    securityRow: {
      flexDirection: 'row', alignItems: 'center',
      backgroundColor: c.authSurface,
      borderRadius: 12, padding: 14, marginBottom: 28,
      borderWidth: 1, borderColor: c.authBorder,
    },
    shieldIcon: {
      width: 32, height: 32, borderRadius: 8,
      borderWidth: 1.5, borderColor: c.turquoise,
      alignItems: 'center', justifyContent: 'center',
      marginRight: 12, flexShrink: 0,
    },
    shieldText: { fontSize: 14, color: c.turquoise, fontWeight: '700' },
    securityText: { flex: 1, fontSize: 13, color: c.authTextSecondary, lineHeight: 19 },

    footer: { textAlign: 'center', color: c.authTextSecondary, fontSize: 14 },
    footerLink: { color: c.turquoise, fontWeight: '600' },
  });
}

export default function LoginScreen() {
  const navigation = useNavigation<any>();
  const { login } = useAuth();
  const pendingRole = useAppStore((s) => s.pendingRole);
  const setOnboardingDone = useAppStore((s) => s.setOnboardingDone);
  const setDevHomeRole = useAppStore((s) => s.setDevHomeRole);
  const styles = useThemedStyles(createStyles);

  const [form, setForm] = useState<LoginForm>({ email: '', password: '' });
  const [errors, setErrors] = useState<Partial<LoginForm>>({});
  const [loading, setLoading] = useState(false);
  const [showPass, setShowPass] = useState(false);

  const handleLogin = async () => {
    const errs = validateLogin(form);
    if (Object.keys(errs).length) { setErrors(errs); return; }
    setLoading(true);
    try {
      await login(form);
    } catch {
      setErrors({ password: 'E-mail ou senha incorretos' });
    } finally {
      setLoading(false);
    }
  };

  const goToRegister = () => {
    if (pendingRole === 'driver') {
      navigation.navigate(Routes.DRIVER_SELFIE);
    } else {
      navigation.navigate(Routes.PASSENGER_SELFIE);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">

          <View style={styles.logoWrap}>
            <TechDriverLogo showSlogan />
          </View>

          <Text style={styles.headline}>Bem-vindo de volta!</Text>
          <Text style={styles.sub}>Faça login para continuar.</Text>


          {/* Login form */}
          <Input
            dark
            label="E-mail ou telefone"
            value={form.email}
            onChangeText={(v) => setForm({ ...form, email: v })}
            keyboardType="email-address"
            autoCapitalize="none"
            placeholder="seu@email.com"
            error={errors.email}
          />

          <View style={styles.passWrap}>
            <Input
              dark
              label="Senha"
              value={form.password}
              onChangeText={(v) => setForm({ ...form, password: v })}
              secureTextEntry={!showPass}
              placeholder="Digite sua senha"
              error={errors.password}
            />
            <TouchableOpacity style={styles.eyeBtn} onPress={() => setShowPass((v) => !v)}>
              <Text style={styles.eyeText}>{showPass ? 'Ocultar' : 'Mostrar'}</Text>
            </TouchableOpacity>
          </View>

          <TouchableOpacity onPress={() => navigation.navigate(Routes.FORGOT_PASSWORD)}>
            <Text style={styles.forgot}>Esqueci minha senha</Text>
          </TouchableOpacity>

          {/* Entrar button */}
          <TouchableOpacity
            style={[styles.btnPrimary, loading && styles.btnDisabled]}
            onPress={handleLogin}
            activeOpacity={0.85}
            disabled={loading}
          >
            <Text style={styles.btnPrimaryText}>{loading ? 'Entrando...' : 'Entrar  →'}</Text>
          </TouchableOpacity>

          {/* Security notice */}
          <View style={styles.securityRow}>
            <View style={styles.shieldIcon}>
              <Text style={styles.shieldText}>O</Text>
            </View>
            <Text style={styles.securityText}>
              Seus dados estao protegidos com seguranca e criptografia.
            </Text>
          </View>

          <Text style={styles.footer}>
            Nao tem conta?{' '}
            <Text style={styles.footerLink} onPress={goToRegister}>
              {pendingRole === 'driver' ? 'Cadastrar como Motorista' : 'Criar conta'}
            </Text>
          </Text>

        </ScrollView>
      </KeyboardAvoidingView>
      <DevNavBar
        label={`Login → ${pendingRole === 'driver' ? 'Motorista' : 'Passageiro'}`}
        onPrev={() => setOnboardingDone(false)}
        onNext={() => setDevHomeRole(pendingRole === 'driver' ? 'driver' : 'passenger')}
      />
    </SafeAreaView>
  );
}
