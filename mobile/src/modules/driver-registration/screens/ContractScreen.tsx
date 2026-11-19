import React, { useState, useMemo } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, NativeSyntheticEvent, NativeScrollEvent } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { StepHeader } from '@shared/components/StepHeader';
import { Checkbox } from '@shared/components/Checkbox';
import { ScreenBackground, LOGO_SAFE_TOP } from '@shared/components';
import { useTheme, ThemeColors, ThemeMode } from '@shared/theme';
import { Routes } from '@navigation/routes';
import { useDriverRegistrationStore } from '../driverRegistration.store';
import { useDriverContract } from '../hooks/useDriverContract';
import { useTenantId } from '../hooks/useTenantId';
import { aceitesDe, textoDosTermos, useTermosVigentes } from '@modules/shared/legal-terms/legalTerms.service';
import { STEP, TOTAL_REGISTRATION_STEPS } from '../constants/steps';

function createStyles(c: ThemeColors, theme: ThemeMode) {
  const textColor = theme === 'gold' ? c.authText : c.text;
  const accentText = theme === 'gold' ? c.authText : c.turquoiseText;
  return StyleSheet.create({
    container: { flex: 1 },
    wrap: { flex: 1 },
    headerWrap: { paddingHorizontal: 20, paddingTop: LOGO_SAFE_TOP },
    title: { fontSize: 22, fontWeight: '700', color: textColor, marginBottom: 8 },
    titleAccent: { color: accentText },
    section: { fontSize: 13, fontWeight: '700', color: accentText, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 8 },
    contractScroll: { flex: 1, marginHorizontal: 20, borderRadius: 12, backgroundColor: c.authSurface, borderWidth: 1, borderColor: c.authBorder },
    contractContent: { padding: 14 },
    contractText: { fontSize: 13, color: c.authTextSecondary, lineHeight: 20 },
    scrollHint: { fontSize: 12, color: c.authPlaceholder, textAlign: 'center', marginTop: 6 },
    footer: { padding: 20, paddingTop: 12, gap: 12 },
    accent: { color: accentText },
    btnPrimary: {
      backgroundColor: c.turquoise, borderRadius: 14,
      paddingVertical: 16, alignItems: 'center',
      shadowColor: c.turquoise, shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.35, shadowRadius: 12, elevation: 8,
    },
    btnDisabled: { opacity: 0.4 },
    btnText: { color: c.black, fontSize: 16, fontWeight: '700' },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    emptyText: { color: c.authTextSecondary, textAlign: 'center', paddingHorizontal: 32 },
  });
}

export default function ContractScreen() {
  const navigation = useNavigation<any>();
  const { colors, theme } = useTheme();
  const styles = useMemo(() => createStyles(colors, theme), [colors, theme]);
  const { tenantId, error: tenantError } = useTenantId();
  const { contract, loading: contractLoading, error: contractError } = useDriverContract(tenantId);
  const loading = contractLoading && !tenantError;
  const errorMessage = tenantError ?? contractError;
  const contractAcceptedStore = useDriverRegistrationStore((s) => s.contractAccepted);
  const lgpdAcceptedStore = useDriverRegistrationStore((s) => s.lgpdAccepted);
  // RN-040 — termo de dados (LGPD) do motorista servido pelo backend.
  const { termos } = useTermosVigentes('MOTORISTA');
  const setContract = useDriverRegistrationStore((s) => s.setContract);
  const setStep = useDriverRegistrationStore((s) => s.setStep);

  const [scrolledToEnd, setScrolledToEnd] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(contractAcceptedStore);
  const [dataAccepted, setDataAccepted] = useState(lgpdAcceptedStore);

  const [scrollViewHeight, setScrollViewHeight] = useState(0);
  const [contractHeight, setContractHeight] = useState(0);

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { layoutMeasurement, contentOffset, contentSize } = e.nativeEvent;
    if (layoutMeasurement.height + contentOffset.y >= contentSize.height - 24) setScrolledToEnd(true);
  };

  // Contrato curto o suficiente pra caber inteiro na tela: a ScrollView nunca
  // fica scrollável, então onScroll nunca dispara e scrolledToEnd nunca vira
  // true, travando "Continuar" pra sempre. Se o conteúdo já cabe todo no
  // espaço visível, não há nada a rolar — trata como já lido.
  React.useEffect(() => {
    if (scrollViewHeight > 0 && contractHeight > 0 && contractHeight <= scrollViewHeight) {
      setScrolledToEnd(true);
    }
  }, [scrollViewHeight, contractHeight]);

  const canContinue = !!contract && !!termos && scrolledToEnd && termsAccepted && dataAccepted;

  const handleNext = () => {
    if (!contract || !canContinue) return;
    setContract(contract.id, true, dataAccepted, aceitesDe(termos ?? []));
    setStep(STEP.MODALITY);
    navigation.navigate(Routes.DRIVER_REG_MODALITY);
  };

  return (
    <ScreenBackground>
    <View style={styles.container}>
      <View style={styles.wrap}>
        <View style={styles.headerWrap}>
          <StepHeader current={STEP.CONTRACT} total={TOTAL_REGISTRATION_STEPS} onBack={() => navigation.goBack()} />
          <Text style={styles.title}>
            Cadastro <Text style={styles.titleAccent}>Motorista</Text>
          </Text>
          <Text style={styles.section}>Contrato de parceria</Text>
        </View>

        {loading && <View style={styles.center}><ActivityIndicator color="#5EEAD4" /></View>}

        {!loading && !contract && (
          <View style={styles.center}>
            <Text style={styles.emptyText}>
              {errorMessage ?? 'Nenhum contrato de parceria configurado para esta operação ainda. Fale com o suporte.'}
            </Text>
          </View>
        )}

        {!loading && contract && (
          <>
            <ScrollView
              style={styles.contractScroll}
              contentContainerStyle={styles.contractContent}
              onScroll={onScroll}
              scrollEventThrottle={100}
              onLayout={(e) => setScrollViewHeight(e.nativeEvent.layout.height)}
              onContentSizeChange={(_w, h) => setContractHeight(h)}
            >
              <Text style={styles.contractText}>{contract.description}</Text>
              {!!termos?.length && <Text style={[styles.contractText, { marginTop: 18 }]}>{textoDosTermos(termos)}</Text>}
            </ScrollView>
            {!scrolledToEnd && <Text style={styles.scrollHint}>Role até o fim para continuar</Text>}

            <View style={styles.footer}>
              {/* Aceite ÚNICO (mesmo padrão do passageiro, pedido do dono em
                  2026-11-18): marca contrato + LGPD juntos; o backend segue
                  recebendo os dois aceites separados (contractAccepted/lgpdAccepted). */}
              <Checkbox
                checked={termsAccepted && dataAccepted}
                onToggle={() => { const v = !(termsAccepted && dataAccepted); setTermsAccepted(v); setDataAccepted(v); }}
                dark
              >
                Li e concordo com os{' '}
                <Text style={styles.accent}>termos do Contrato de Parceria</Text>, autorizo o{' '}
                <Text style={styles.accent}>tratamento dos meus dados</Text> conforme a LGPD e o envio de notificações sobre corridas e ofertas de viagem.
              </Checkbox>

              <TouchableOpacity
                style={[styles.btnPrimary, !canContinue && styles.btnDisabled]}
                onPress={handleNext} disabled={!canContinue} activeOpacity={0.85}
              >
                <Text style={styles.btnText}>Continuar  →</Text>
              </TouchableOpacity>
            </View>
          </>
        )}
      </View>
    </View>
    </ScreenBackground>
  );
}
