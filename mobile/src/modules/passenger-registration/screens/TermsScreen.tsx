import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { StepHeader } from '@shared/components/StepHeader';
import { ScreenBackground, LOGO_CLIP_TOP } from '@shared/components';
import { Input } from '@shared/components/Input';
import Checkbox from '@shared/components/Checkbox';
import { useTheme, ThemeColors, ThemeMode } from '@shared/theme';
import { useAuth } from '@core/auth/AuthContext';
import { authService } from '@core/auth/auth.service';
import { device } from '@core/security/device';
import { secureStorage } from '@core/storage/secureStore';
import { usePassengerRegistrationStore } from '../passengerRegistration.store';
import { validateConsents } from '../validations/passengerRegistration.schema';
import { passengerRegistrationService } from '../services/passengerRegistration.service';
import { useTenantId } from '../hooks/useTenantId';
import { STEP, TOTAL_REGISTRATION_STEPS } from '../constants/steps';
import { usePhoneVerificationStore } from '@modules/shared/phone-otp/phoneOtp';
import { isTenantIndisponivel, rotaServicoIndisponivel } from '@modules/shared/service-unavailable/serviceAvailability';
import { aceitesDe, isTermosDefasados, textoDosTermos, useTermosVigentes } from '@modules/shared/legal-terms/legalTerms.service';

// F0-10 — o texto dos termos não é mais fixo aqui: vem do backend
// (GET /public/legal-terms?publico=PASSAGEIRO), com versão.

function createStyles(c: ThemeColors, theme: ThemeMode) {
  const textColor = theme === 'gold' ? c.authText : c.text;
  const accentText = theme === 'gold' ? c.authText : c.turquoiseText;
  return StyleSheet.create({
    container: { flex: 1 },
    scrollArea: { flex: 1, marginTop: LOGO_CLIP_TOP },
    scroll: { flexGrow: 1, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 40 },
    title: { fontSize: 22, fontWeight: '700', color: textColor, marginBottom: 14 },
    titleAccent: { color: accentText },
    section: { fontSize: 13, fontWeight: '700', color: accentText, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 12 },
    termsBox: {
      borderWidth: 1, borderColor: c.authBorder, borderRadius: 12, backgroundColor: c.authSurface,
      padding: 16, maxHeight: 200, marginBottom: 20,
    },
    termsText: { fontSize: 13, color: c.authTextSecondary, lineHeight: 21 },
    checkRow: { marginBottom: 4 },
    referralLabel: { fontSize: 13, fontWeight: '600', color: c.authTextSecondary, marginTop: 16, marginBottom: 2 },
    errorText: { color: c.error, fontSize: 13, textAlign: 'center', marginTop: 12, marginBottom: 4 },
    btnPrimary: {
      backgroundColor: c.turquoise, borderRadius: 14,
      paddingVertical: 16, alignItems: 'center', marginTop: 24,
      shadowColor: c.turquoise, shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.35, shadowRadius: 12, elevation: 8,
    },
    btnDisabled: { opacity: 0.4 },
    btnText: { color: c.black, fontSize: 16, fontWeight: '700' },
  });
}

export default function TermsScreen() {
  const navigation = useNavigation<any>();
  const { colors, theme } = useTheme();
  const styles = useMemo(() => createStyles(colors, theme), [colors, theme]);
  const { tenantId, error: tenantError } = useTenantId();
  const store = usePassengerRegistrationStore();
  const { refreshUser, setBiometricEnabledLocal, confirmBiometricUnlock } = useAuth();
  // F0-10 / RN-040 — texto e versão vêm do backend (antes fixos no app).
  const { termos, error: termosError, loading: termosLoading, recarregar: recarregarTermos } = useTermosVigentes('PASSAGEIRO');

  const [consents, setConsents] = useState(store.consents);
  const [referralCode, setReferralCode] = useState(store.referralCode);
  const [errors, setErrors] = useState<Partial<Record<keyof typeof consents, string>>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const toggle = (field: keyof typeof consents) => setConsents((c) => ({ ...c, [field]: !c[field] }));
  const aceiteUnico = consents.termosUso && consents.politicaPrivacidade && consents.lgpd && consents.regrasUso;
  const toggleAceiteUnico = () => {
    const v = !aceiteUnico;
    setConsents((c) => ({ ...c, termosUso: v, politicaPrivacidade: v, lgpd: v, regrasUso: v }));
    if (v) setErrors({});
  };
  const erroAceiteUnico = errors.termosUso || errors.politicaPrivacidade || errors.lgpd || errors.regrasUso
    ? 'Para criar a conta, é preciso aceitar os termos.'
    : undefined;

  // Diferente do motorista (que tem status PENDENTE/EM_ANALISE e por isso
  // mostra uma tela de conclusão própria), o passageiro já sai ATIVO — não
  // há nenhuma etapa de análise pra comunicar. Por isso, nenhuma navegação
  // explícita pra uma "tela de sucesso": assim que refreshUser() resolve e
  // isAuthenticated vira true, o AppNavigator troca sozinho o Auth stack
  // inteiro pela Home real do passageiro (mapa + menu lateral) — sem
  // interstitial nenhum no meio.
  const handleSubmit = async () => {
    const errs = validateConsents(consents);
    if (Object.keys(errs).length) { setErrors(errs); return; }
    if (!tenantId) { setSubmitError(tenantError ?? 'Não foi possível identificar a operação. Tente novamente.'); return; }
    if (!termos || termos.length === 0) { setSubmitError(termosError ?? 'Os termos ainda não foram carregados.'); return; }

    setSubmitting(true);
    setSubmitError(null);
    try {
      store.setConsents(consents);
      store.setReferralCode(referralCode);

      await passengerRegistrationService.register({
        tenantId,
        personal: store.personal,
        selfieUri: store.selfieUri,
        password: store.password,
        biometricOptIn: store.biometricOptIn,
        emergencyContact: store.emergencyContactSkipped ? null : store.emergencyContact,
        paymentPreferences: store.paymentPreferences,
        consents,
        termos: aceitesDe(termos),
        phoneVerificationToken: usePhoneVerificationStore.getState().token ?? '',
        referralCode,
      });

      if (store.biometricOptIn) {
        try {
          const deviceId = await device.getOrCreateDeviceId();
          const info = device.getInfo();
          await authService.enableBiometric(
            deviceId,
            [info.brand, info.modelName].filter(Boolean).join(' ') || undefined,
            info.osName ? `${info.osName} ${info.osVersion ?? ''}`.trim() : undefined,
          );
          setBiometricEnabledLocal(true);
          // O passageiro acabou de provar quem é (selfie+senha+cadastro
          // completo) — não faz sentido exigir o Portão Biométrico de novo
          // na mesma sessão em que a biometria acabou de ser ativada.
          confirmBiometricUnlock();
          await secureStorage.setBiometricPromptSeen();
        } catch {
          // Não bloqueia o cadastro — dá pra ativar depois em Configurações → Segurança.
        }
      }

      const { pendingCard } = store;
      if (pendingCard) {
        try {
          await passengerRegistrationService.saveCard(pendingCard, store.personal.cpf);
        } catch {
          Alert.alert('Cartão não salvo', 'Não foi possível salvar seu cartão agora — você pode adicioná-lo depois em Formas de Pagamento.');
        }
      }

      store.reset();
      usePhoneVerificationStore.getState().clear();
      // isAuthenticated vira true aqui — AppNavigator troca pra Home sozinho.
      await refreshUser();
    } catch (err: any) {
      if (isTenantIndisponivel(err)) {
        setSubmitting(false);
        const r = rotaServicoIndisponivel(err);
        navigation.navigate(r.name, r.params);
        return;
      }
      if (isTermosDefasados(err)) {
        // O texto mudou enquanto a tela estava aberta: recarrega e pede novo aceite.
        await recarregarTermos();
        setConsents((c) => ({ ...c, termosUso: false, politicaPrivacidade: false, lgpd: false, regrasUso: false }));
      }
      setSubmitError(err?.response?.data?.message ?? 'Não foi possível concluir o cadastro. Tente novamente.');
      setSubmitting(false);
    }
  };

  return (
    <ScreenBackground>
      <View style={styles.container}>
        <ScrollView style={styles.scrollArea} contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <StepHeader current={STEP.TERMS} total={TOTAL_REGISTRATION_STEPS} onBack={() => navigation.goBack()} />

          <Text style={styles.title}>
            Criar <Text style={styles.titleAccent}>sua conta</Text>
          </Text>
          <Text style={styles.section}>Termos e consentimentos</Text>

          <ScrollView style={styles.termsBox} nestedScrollEnabled>
            <Text style={styles.termsText}>
              {termosLoading ? 'Carregando termos…' : termos && termos.length ? textoDosTermos(termos) : (termosError ?? 'Termos indisponíveis no momento.')}
            </Text>
          </ScrollView>

          {/* Aceite ÚNICO (pedido do dono, 2026-11-18) — antes eram 4 caixas.
              Marcar aqui registra os 4 consentimentos e cada termo com a
              versão (o backend segue gravando um a um: rastreabilidade LGPD).
              O tratamento de dados e os avisos da corrida ficam explícitos
              no texto; ofertas de marketing seguem opcionais e separadas
              (consentimento livre, LGPD art. 8º). */}
          <View style={styles.checkRow}>
            <Checkbox dark checked={aceiteUnico} onToggle={toggleAceiteUnico} error={erroAceiteUnico}>
              Li e aceito os Termos de Uso, a Política de Privacidade e as Regras de Utilização do Serviço, autorizo o tratamento dos meus dados pessoais (LGPD) e o envio de notificações sobre as minhas corridas.
            </Checkbox>
          </View>
          <View style={styles.checkRow}>
            <Checkbox dark checked={consents.marketing} onToggle={() => toggle('marketing')}>
              Aceito receber ofertas e novidades por e-mail/push (opcional)
            </Checkbox>
          </View>

          <Text style={styles.referralLabel}>Código de indicação (opcional)</Text>
          <Input dark value={referralCode}
            onChangeText={(v) => setReferralCode(v.toUpperCase())}
            autoCapitalize="characters" placeholder="Ex.: PASS3A8M" />

          {submitError && <Text style={styles.errorText}>{submitError}</Text>}

          <TouchableOpacity
            style={[styles.btnPrimary, submitting && styles.btnDisabled]}
            onPress={handleSubmit}
            disabled={submitting}
            activeOpacity={0.85}
          >
            <Text style={styles.btnText}>{submitting ? 'Criando conta...' : 'Concluir cadastro'}</Text>
          </TouchableOpacity>
        </ScrollView>
      </View>
    </ScreenBackground>
  );
}
