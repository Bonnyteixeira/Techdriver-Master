import React, { useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StepHeader } from '@shared/components/StepHeader';
import DevNavBar from '@shared/components/DevNavBar/DevNavBar';
import { useThemedStyles, ThemeColors } from '@shared/theme';
import { Routes } from '@navigation/routes';
import { registerService } from '../register.service';
import { useRegisterStore } from '../register.store';
import { useAppStore } from '@store/app.store';

const TERMS_TEXT = `Bem-vindo ao TechDriver!

Ao criar uma conta, voce concorda com os seguintes Termos de Uso e Politica de Privacidade.

1. USO DA PLATAFORMA
O aplicativo TechDriver conecta passageiros e motoristas parceiros para realizacao de viagens urbanas. O uso esta condicionado ao cumprimento destes termos.

2. DADOS PESSOAIS
Seus dados sao coletados e armazenados conforme nossa Politica de Privacidade, em conformidade com a LGPD (Lei 13.709/2018). Utilizamos seus dados exclusivamente para prestacao dos servicos da plataforma.

3. RESPONSABILIDADES
O passageiro e responsavel pelas informacoes fornecidas no cadastro.

4. PAGAMENTOS
Os valores das corridas sao determinados pelo sistema e pela franquia operante na cidade.

5. CANCELAMENTOS
Cancelamentos pre-match sao gratuitos. Cancelamentos pos-match podem estar sujeitos a taxa.

6. ALTERACOES
A TechDriver reserva-se o direito de atualizar estes termos.`;

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: c.authBg },
    wrap: { flex: 1 },
    headerWrap: { paddingHorizontal: 24, paddingTop: 8 },
    title: { fontSize: 26, fontWeight: '700', color: c.text, marginBottom: 12 },
    titleAccent: { color: c.turquoise },
    section: { fontSize: 14, fontWeight: '700', color: c.turquoise, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 12 },
    termsScroll: { flex: 1, marginHorizontal: 24, borderWidth: 1, borderColor: c.authBorder, borderRadius: 12, backgroundColor: c.authSurface },
    termsContent: { padding: 16 },
    termsText: { fontSize: 13, color: c.authTextSecondary, lineHeight: 21 },
    footer: { padding: 24, paddingTop: 16 },
    checkRow: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 16 },
    checkbox: {
      width: 22, height: 22, borderRadius: 6,
      borderWidth: 1.5, borderColor: c.authBorder,
      backgroundColor: c.authSurface,
      alignItems: 'center', justifyContent: 'center',
      marginRight: 12, marginTop: 1, flexShrink: 0,
    },
    checkboxChecked: { backgroundColor: c.turquoise, borderColor: c.turquoise },
    checkMark: { fontSize: 12, color: c.black, fontWeight: '700' },
    checkLabel: { flex: 1, fontSize: 14, color: c.authTextSecondary, lineHeight: 21 },
    checkLabelLink: { color: c.turquoise },
    securityRow: {
      flexDirection: 'row', alignItems: 'center',
      backgroundColor: c.authSurface, borderRadius: 12,
      padding: 14, marginBottom: 16,
      borderWidth: 1, borderColor: c.authBorder,
    },
    shieldWrap: {
      width: 30, height: 30, borderRadius: 8,
      borderWidth: 1.5, borderColor: c.turquoise,
      alignItems: 'center', justifyContent: 'center',
      marginRight: 12, flexShrink: 0,
    },
    shieldText: { fontSize: 13, color: c.turquoise, fontWeight: '700' },
    securityText: { flex: 1, fontSize: 12, color: c.authTextSecondary, lineHeight: 18 },
    btnPrimary: {
      backgroundColor: c.turquoise, borderRadius: 14,
      paddingVertical: 11, alignItems: 'center', alignSelf: 'stretch',
      shadowColor: c.turquoise, shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.35, shadowRadius: 12, elevation: 8,
    },
    btnDisabled: { opacity: 0.4 },
    btnText: { color: c.black, fontSize: 16, fontWeight: '700' },
    alreadyHave: { textAlign: 'center', color: c.authTextSecondary, fontSize: 14, marginTop: 16 },
    alreadyLink: { color: c.turquoise, fontWeight: '600' },
    successWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32, paddingVertical: 32 },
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

export default function PassengerTermsScreen() {
  const navigation = useNavigation<any>();
  const { passenger, resetPassenger } = useRegisterStore();
  const { setDevHomeRole } = useAppStore();
  const styles = useThemedStyles(createStyles);

  const [accepted, setAccepted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  const handleRegister = async () => {
    if (!accepted) return;
    setLoading(true);
    try {
      await registerService.registerPassenger({ ...passenger, termsAccepted: true });
    } catch {
      // Backend indisponível — segue o fluxo normalmente em desenvolvimento
    } finally {
      resetPassenger();
      setDone(true);
      setLoading(false);
    }
  };

  if (done) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.successWrap}>
          <View style={styles.successRing}>
            <View style={styles.successBadge}>
              <Text style={styles.checkIcon}>✓</Text>
            </View>
          </View>
          <Text style={styles.successTitle}>Conta criada!</Text>
          <Text style={styles.successBody}>
            Seu cadastro foi realizado com sucesso. Faca login para acessar o TechDriver.
          </Text>
          <TouchableOpacity style={styles.btnPrimary} onPress={() => setDevHomeRole('passenger')} activeOpacity={0.85}>
            <Text style={styles.btnText}>Ir para Home  →</Text>
          </TouchableOpacity>
        </View>
        <DevNavBar
          label="Pass. 4/4 — Termos"
          onPrev={() => navigation.navigate(Routes.PASSENGER_SECURITY)}
          onNext={() => setDevHomeRole('passenger')}
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.wrap}>
        <View style={styles.headerWrap}>
          <StepHeader current={4} total={4} onBack={() => navigation.goBack()} />
          <Text style={styles.title}>
            Criar <Text style={styles.titleAccent}>sua conta</Text>
          </Text>
          <Text style={styles.section}>Aceite dos termos</Text>
        </View>

        <ScrollView style={styles.termsScroll} contentContainerStyle={styles.termsContent}>
          <Text style={styles.termsText}>{TERMS_TEXT}</Text>
        </ScrollView>

        <View style={styles.footer}>
          <TouchableOpacity style={styles.checkRow} onPress={() => setAccepted((v) => !v)} activeOpacity={0.7}>
            <View style={[styles.checkbox, accepted && styles.checkboxChecked]}>
              {accepted && <Text style={styles.checkMark}>v</Text>}
            </View>
            <Text style={styles.checkLabel}>
              Li e aceito os{' '}
              <Text style={styles.checkLabelLink}>Termos de Uso</Text>
              {' '}e a{' '}
              <Text style={styles.checkLabelLink}>Politica de Privacidade</Text>
              {' '}da TechDriver.
            </Text>
          </TouchableOpacity>

          <View style={styles.securityRow}>
            <View style={styles.shieldWrap}>
              <Text style={styles.shieldText}>O</Text>
            </View>
            <Text style={styles.securityText}>
              Seus dados sao utilizados apenas para melhorar sua experiencia e garantir a seguranca da plataforma.
            </Text>
          </View>

          <TouchableOpacity
            style={[styles.btnPrimary, (!accepted || loading) && styles.btnDisabled]}
            onPress={handleRegister}
            disabled={!accepted || loading}
            activeOpacity={0.85}
          >
            <Text style={styles.btnText}>{loading ? 'Criando conta...' : 'Continuar  →'}</Text>
          </TouchableOpacity>

          <Text style={styles.alreadyHave}>
            Ja tem uma conta?{' '}
            <Text style={styles.alreadyLink} onPress={() => navigation.navigate(Routes.LOGIN)}>
              Entrar
            </Text>
          </Text>
        </View>
      </View>
      <DevNavBar
        label="Pass. 4/4 — Termos"
        onPrev={() => navigation.navigate(Routes.PASSENGER_SECURITY)}
        onNext={() => navigation.navigate(Routes.LOGIN)}
      />
    </SafeAreaView>
  );
}
