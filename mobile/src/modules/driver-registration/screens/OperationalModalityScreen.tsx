import React, { useState, useMemo } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, Alert } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { StepHeader } from '@shared/components/StepHeader';
import { ScreenBackground, LOGO_CLIP_TOP } from '@shared/components';
import { Input } from '@shared/components/Input';
import { useTheme, ThemeColors, ThemeMode } from '@shared/theme';
import { Routes } from '@navigation/routes';
import { useDriverRegistrationStore } from '../driverRegistration.store';
import { useOperationalModalities } from '../hooks/useOperationalModalities';
import { useTenantId } from '../hooks/useTenantId';
import { usePhoneVerificationStore } from '@modules/shared/phone-otp/phoneOtp';
import { useAuth } from '@core/auth/AuthContext';
import { isContaExistente } from '@modules/shared/profiles/profiles.service';
import { isTenantIndisponivel, rotaServicoIndisponivel } from '@modules/shared/service-unavailable/serviceAvailability';
import { driverRegistrationService } from '../services/driverRegistration.service';
import ModalityCard from '../components/ModalityCard';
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
    section: { fontSize: 13, fontWeight: '700', color: accentText, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 10 },
    center: { alignItems: 'center', paddingVertical: 40 },
    emptyText: { color: c.authTextSecondary, textAlign: 'center', paddingVertical: 24 },
    errorText: { color: c.error, fontSize: 13, textAlign: 'center', marginBottom: 12 },
    btnPrimary: {
      backgroundColor: c.turquoise, borderRadius: 14,
      paddingVertical: 16, alignItems: 'center', marginTop: 8,
      shadowColor: c.turquoise, shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.35, shadowRadius: 12, elevation: 8,
    },
    btnDisabled: { opacity: 0.4 },
    btnText: { color: c.black, fontSize: 16, fontWeight: '700' },
  });
}

export default function OperationalModalityScreen() {
  const navigation = useNavigation<any>();
  const { colors, theme } = useTheme();
  const styles = useMemo(() => createStyles(colors, theme), [colors, theme]);
  const { tenantId, error: tenantError } = useTenantId();
  const { data, loading: modalitiesLoading, error: modalitiesError } = useOperationalModalities(tenantId);
  const loading = modalitiesLoading && !tenantError;
  const loadError = tenantError ?? modalitiesError;

  const store = useDriverRegistrationStore();
  const setBillingPlan = useDriverRegistrationStore((s) => s.setBillingPlan);
  const setReferralCode = useDriverRegistrationStore((s) => s.setReferralCode);

  const [selectedPlanId, setSelectedPlanId] = useState(store.billingPlanId);
  const [submitting, setSubmitting] = useState(false);
  const { user } = useAuth();
  const [submitError, setSubmitError] = useState<string | null>(null);

  const handleFinish = async () => {
    if (!selectedPlanId || !tenantId || !store.contractId) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      setBillingPlan(selectedPlanId);
      const payloadCadastro = {
        tenantId,
        personal: store.personal,
        address: store.address,
        selfieUri: store.selfieUri,
        vehicle: store.vehicle,
        vehiclePhotos: store.vehiclePhotos,
        documents: store.documents,
        selectedServiceOptions: store.selectedServiceOptions,
        banking: store.banking,
        password: store.password,
        contractId: store.contractId,
        contractAccepted: store.contractAccepted,
        lgpdAccepted: store.lgpdAccepted,
        termos: store.termos,
        phoneVerificationToken: usePhoneVerificationStore.getState().token ?? '',
        billingPlanId: selectedPlanId,
        referralCode: store.referralCode,
      };
      // "Completar cadastro" (motorista criado pelo painel): atualiza o cadastro
      // existente e volta para a Situação da conta, que agora mostra a análise.
      if (store.completar) {
        await driverRegistrationService.completarCadastro(payloadCadastro, { semVeiculo: !!store.completar.veiculo });
        store.reset();
        usePhoneVerificationStore.getState().clear();
        navigation.reset({ index: 0, routes: [{ name: Routes.DRIVER_ACCOUNT_STATUS }] });
        return;
      }
      // RN-075 — conta de passageiro vira motorista sem criar outra conta.
      if (isContaExistente(user)) {
        await driverRegistrationService.registerExistingAccount(payloadCadastro);
        store.reset();
        usePhoneVerificationStore.getState().clear();
        navigation.reset({ index: 0, routes: [{ name: Routes.PASSENGER_HOME }, { name: Routes.SWITCH_PROFILE }] });
        return;
      }
      const result = await driverRegistrationService.register(payloadCadastro);
      const biometricOptIn = store.biometricOptIn;
      store.reset();
      usePhoneVerificationStore.getState().clear();
      navigation.reset({
        index: 0,
        routes: [{
          name: Routes.DRIVER_REG_SUCCESS,
          params: { status: (result.motorista as { status: string }).status, biometricOptIn },
        }],
      });
    } catch (err: any) {
      if (isTenantIndisponivel(err)) {
        const r = rotaServicoIndisponivel(err);
        navigation.navigate(r.name, r.params);
        return;
      }
      setSubmitError(err?.response?.data?.message ?? 'Não foi possível concluir o cadastro. Tente novamente.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ScreenBackground>
    <View style={styles.container}>
      <ScrollView style={styles.scrollArea} contentContainerStyle={styles.scroll}>
        <StepHeader current={STEP.MODALITY} total={TOTAL_REGISTRATION_STEPS} onBack={() => navigation.goBack()} />

        <Text style={styles.title}>
          Cadastro <Text style={styles.titleAccent}>Motorista</Text>
        </Text>
        <Text style={styles.section}>Modalidade operacional</Text>

        {loading && <View style={styles.center}><ActivityIndicator color="#5EEAD4" /></View>}

        {!loading && (!data || data.plans.length === 0) && (
          <Text style={styles.emptyText}>
            {loadError ?? 'Nenhuma modalidade operacional configurada para esta operação ainda.'}
          </Text>
        )}

        {!loading && data && data.plans.map((plan) => (
          <ModalityCard
            key={plan.id}
            plan={plan}
            selected={selectedPlanId === plan.id}
            onSelect={() => setSelectedPlanId(plan.id)}
          />
        ))}

        <Text style={styles.section}>Código de indicação (opcional)</Text>
        <Input
          dark
          placeholder="Ex.: ANAREF172E"
          autoCapitalize="characters"
          autoCorrect={false}
          value={store.referralCode}
          onChangeText={setReferralCode}
        />

        {submitError && <Text style={styles.errorText}>{submitError}</Text>}

        <TouchableOpacity
          style={[styles.btnPrimary, (!selectedPlanId || submitting) && styles.btnDisabled]}
          onPress={handleFinish} disabled={!selectedPlanId || submitting} activeOpacity={0.85}
        >
          <Text style={styles.btnText}>{submitting ? 'Enviando...' : 'Finalizar cadastro  →'}</Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
    </ScreenBackground>
  );
}
