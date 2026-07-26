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

const CONTRACT_TEXT = `CONTRATO DE PARCERIA — MOTORISTA TECHDRIVER

Este contrato estabelece os termos da sua parceria como motorista na plataforma TechDriver.

1. NATUREZA DA RELACAO
Voce atua como parceiro autonomo independente. Nao existe vinculo empregaticio entre voce e a TechDriver ou a franquia operante.

2. MODELO DE COBRANCA
O modelo de cobranca (comissao, assinatura ou hibrido) e definido exclusivamente pela franquia da sua cidade. Voce sera informado sobre o modelo vigente e eventuais alteracoes por notificacao no aplicativo.

3. DOCUMENTOS E APROVACAO
O envio de documentos nao garante aprovacao imediata. Seu cadastro sera analisado pela equipe da franquia. Voce sera notificado sobre o resultado.

4. CONDUTA
Voce se compromete a manter conduta profissional, respeitosa e em conformidade com as leis de transito vigentes.

5. CANCELAMENTOS
Em caso de cancelamento de corrida apos o match com passageiro, podera incidir taxa conforme configuracao da franquia local.

6. ALTERACOES DO CONTRATO
A franquia pode atualizar os termos deste contrato. Voce sera notificado e devera aceitar os novos termos para continuar operando.`;

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: c.authBg },
    wrap: { flex: 1 },
    headerWrap: { paddingHorizontal: 24, paddingTop: 8 },
    title: { fontSize: 26, fontWeight: '700', color: c.text, marginBottom: 12 },
    titleAccent: { color: c.turquoise },
    section: { fontSize: 14, fontWeight: '700', color: c.turquoise, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 12 },
    contractScroll: { flex: 1, marginHorizontal: 24, borderRadius: 12, backgroundColor: c.authSurface, borderWidth: 1, borderColor: c.authBorder },
    contractContent: { padding: 16 },
    contractText: { fontSize: 13, color: c.authTextSecondary, lineHeight: 21 },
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
    btnPrimary: {
      backgroundColor: c.turquoise, borderRadius: 14,
      paddingVertical: 11, alignItems: 'center', alignSelf: 'stretch',
      shadowColor: c.turquoise, shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.35, shadowRadius: 12, elevation: 8,
    },
    btnDisabled: { opacity: 0.4 },
    btnText: { color: c.black, fontSize: 16, fontWeight: '700' },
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
    successBody: { fontSize: 15, color: c.authTextSecondary, textAlign: 'center', lineHeight: 23, marginBottom: 12 },
    successHint: { fontSize: 13, color: c.authPlaceholder, marginBottom: 32 },
  });
}

export default function DriverContractScreen() {
  const navigation = useNavigation<any>();
  const { driver, resetDriver } = useRegisterStore();
  const { setDevHomeRole } = useAppStore();
  const styles = useThemedStyles(createStyles);

  const [accepted, setAccepted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  const handleSubmit = async () => {
    if (!accepted) return;
    setLoading(true);
    try {
      await registerService.registerDriver({
        selfieUri: driver.selfieUri, name: driver.name, lastName: driver.lastName,
        cpf: driver.cpf, birthDate: driver.birthDate, phone: driver.phone,
        email: driver.email, documents: driver.documents,
        bank: driver.bank, agency: driver.agency, account: driver.account, pix: driver.pix,
      });
    } catch {
      // Backend indisponível — segue o fluxo normalmente em desenvolvimento
    } finally {
      resetDriver();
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
          <Text style={styles.successTitle}>Cadastro enviado!</Text>
          <Text style={styles.successBody}>
            Seu cadastro foi enviado para analise. Voce sera notificado assim que for aprovado.
          </Text>
          <Text style={styles.successHint}>Prazo de analise: ate 3 dias uteis.</Text>
          <TouchableOpacity style={styles.btnPrimary} onPress={() => setDevHomeRole('driver')} activeOpacity={0.85}>
            <Text style={styles.btnText}>Ir para Home  →</Text>
          </TouchableOpacity>
        </View>
        <DevNavBar
          label="Mot. 6/6 — Contrato"
          onPrev={() => navigation.navigate(Routes.DRIVER_CREDENTIALS)}
          onNext={() => setDevHomeRole('driver')}
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.wrap}>
        <View style={styles.headerWrap}>
          <StepHeader current={6} total={6} onBack={() => navigation.goBack()} />
          <Text style={styles.title}>
            Cadastro <Text style={styles.titleAccent}>Motorista</Text>
          </Text>
          <Text style={styles.section}>Contrato de parceria</Text>
        </View>

        <ScrollView style={styles.contractScroll} contentContainerStyle={styles.contractContent}>
          <Text style={styles.contractText}>{CONTRACT_TEXT}</Text>
        </ScrollView>

        <View style={styles.footer}>
          <TouchableOpacity style={styles.checkRow} onPress={() => setAccepted((v) => !v)} activeOpacity={0.7}>
            <View style={[styles.checkbox, accepted && styles.checkboxChecked]}>
              {accepted && <Text style={styles.checkMark}>v</Text>}
            </View>
            <Text style={styles.checkLabel}>
              Li e aceito o{' '}
              <Text style={styles.checkLabelLink}>Contrato de Parceria TechDriver</Text>
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.btnPrimary, (!accepted || loading) && styles.btnDisabled]}
            onPress={handleSubmit} disabled={!accepted || loading} activeOpacity={0.85}
          >
            <Text style={styles.btnText}>{loading ? 'Enviando...' : 'Enviar para analise  →'}</Text>
          </TouchableOpacity>
        </View>
      </View>
      <DevNavBar
        label="Mot. 6/6 — Contrato"
        onPrev={() => navigation.navigate(Routes.DRIVER_CREDENTIALS)}
        onNext={() => setDevHomeRole('driver')}
      />
    </SafeAreaView>
  );
}
