import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, KeyboardAvoidingView, Platform, ScrollView } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Input } from '@shared/components/Input';
import { useThemedStyles, ThemeColors } from '@shared/theme';
import { Routes } from '@navigation/routes';
import { authService } from '@core/auth/auth.service';
import DevNavBar from '@shared/components/DevNavBar/DevNavBar';

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: c.authBg },
    scroll: { flexGrow: 1, padding: 24, paddingTop: 32 },
    back: { marginBottom: 28 },
    backText: { fontSize: 14, color: c.authTextSecondary, fontWeight: '500' },
    title: { fontSize: 26, fontWeight: '700', color: c.text, marginBottom: 12 },
    titleAccent: { color: c.turquoise },
    body: { fontSize: 15, color: c.authTextSecondary, lineHeight: 23, marginBottom: 28 },
    btn: {
      backgroundColor: c.turquoise, borderRadius: 14,
      paddingVertical: 16, alignItems: 'center', marginTop: 8,
      shadowColor: c.turquoise, shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.35, shadowRadius: 12, elevation: 8,
    },
    btnDisabled: { opacity: 0.4 },
    btnText: { color: c.black, fontSize: 16, fontWeight: '700' },
    successWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
    successRing: {
      width: 104, height: 104, borderRadius: 52,
      borderWidth: 2, borderColor: c.turquoise + '44',
      alignItems: 'center', justifyContent: 'center',
      marginBottom: 28,
    },
    successBadge: {
      width: 80, height: 80, borderRadius: 40,
      backgroundColor: c.turquoise,
      alignItems: 'center', justifyContent: 'center',
      shadowColor: c.turquoise,
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.45,
      shadowRadius: 16,
      elevation: 10,
    },
    checkIcon: { fontSize: 38, color: c.black, fontWeight: '900', lineHeight: 44 },
    successTitle: { fontSize: 28, fontWeight: '700', color: c.text, marginBottom: 12, textAlign: 'center' },
    successBody: { fontSize: 15, color: c.authTextSecondary, textAlign: 'center', lineHeight: 23, marginBottom: 32 },
  });
}

export default function ForgotPasswordScreen() {
  const navigation = useNavigation<any>();
  const styles = useThemedStyles(createStyles);
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  const handleSend = async () => {
    if (!email) return;
    setLoading(true);
    try {
      await authService.forgotPassword(email);
    } catch {
      // Backend indisponível — segue o fluxo normalmente em desenvolvimento
    } finally {
      setSent(true);
      setLoading(false);
    }
  };

  if (sent) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.successWrap}>
          <View style={styles.successRing}>
            <View style={styles.successBadge}>
              <Text style={styles.checkIcon}>✓</Text>
            </View>
          </View>
          <Text style={styles.successTitle}>E-mail enviado!</Text>
          <Text style={styles.successBody}>
            Verifique sua caixa de entrada e siga as instrucoes para redefinir sua senha.
          </Text>
          <TouchableOpacity style={styles.btn} onPress={() => navigation.goBack()} activeOpacity={0.85}>
            <Text style={styles.btnText}>Voltar ao Login  →</Text>
          </TouchableOpacity>
        </View>
        <DevNavBar
          label="Esqueci Senha"
          onPrev={() => navigation.navigate(Routes.LOGIN)}
          onNext={() => navigation.navigate(Routes.LOGIN)}
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.back}>
            <Text style={styles.backText}>{'<'} Voltar</Text>
          </TouchableOpacity>

          <Text style={styles.title}>
            Esqueci <Text style={styles.titleAccent}>minha senha</Text>
          </Text>
          <Text style={styles.body}>
            Informe o e-mail cadastrado e enviaremos um link para redefini-la.
          </Text>

          <Input
            dark
            label="E-mail"
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            placeholder="seu@email.com"
          />

          <TouchableOpacity
            style={[styles.btn, (!email || loading) && styles.btnDisabled]}
            onPress={handleSend}
            disabled={!email || loading}
            activeOpacity={0.85}
          >
            <Text style={styles.btnText}>{loading ? 'Enviando...' : 'Enviar link  →'}</Text>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
      <DevNavBar
        label="Esqueci Senha"
        onPrev={() => navigation.navigate(Routes.LOGIN)}
        onNext={() => navigation.navigate(Routes.LOGIN)}
      />
    </SafeAreaView>
  );
}
