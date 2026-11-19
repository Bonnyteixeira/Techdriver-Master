import React, { useMemo } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { StepHeader } from '@shared/components/StepHeader';
import { ScreenBackground, LOGO_CLIP_TOP } from '@shared/components';
import { useTheme, ThemeColors, ThemeMode } from '@shared/theme';
import { Routes } from '@navigation/routes';
import { useDriverRegistrationStore } from '../driverRegistration.store';
import { useServiceOptions } from '../hooks/useServiceOptions';
import { useTenantId } from '../hooks/useTenantId';
import ServiceOptionCard from '../components/ServiceOptionCard';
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
    section: { fontSize: 13, fontWeight: '700', color: accentText, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 6 },
    hint: { fontSize: 12, color: c.authTextSecondary, marginBottom: 14, lineHeight: 17 },
    center: { alignItems: 'center', paddingVertical: 40 },
    emptyText: { color: c.authTextSecondary, textAlign: 'center', paddingVertical: 24 },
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

export default function ServicesScreen() {
  const navigation = useNavigation<any>();
  const { colors, theme } = useTheme();
  const styles = useMemo(() => createStyles(colors, theme), [colors, theme]);
  const { tenantId, error: tenantError } = useTenantId();
  const selectedServiceOptions = useDriverRegistrationStore((s) => s.selectedServiceOptions);
  const toggleServiceOption = useDriverRegistrationStore((s) => s.toggleServiceOption);
  const setStep = useDriverRegistrationStore((s) => s.setStep);

  const { options, loading: optionsLoading, error: optionsError } = useServiceOptions(tenantId);
  const loading = optionsLoading && !tenantError;
  const error = tenantError ?? optionsError;

  const handleNext = () => {
    setStep(STEP.BANKING);
    navigation.navigate(Routes.DRIVER_REG_BANKING);
  };

  return (
    <ScreenBackground>
    <View style={styles.container}>
      <ScrollView style={styles.scrollArea} contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <StepHeader current={STEP.SERVICES} total={TOTAL_REGISTRATION_STEPS} onBack={() => navigation.goBack()} />

        <Text style={styles.title}>
          Serviços <Text style={styles.titleAccent}>Disponíveis</Text>
        </Text>
        <Text style={styles.section}>Serviços Personalizados</Text>
        <Text style={styles.hint}>
          Selecione os serviços que você está apto a oferecer. Isso é opcional — você pode continuar sem selecionar nenhum.
        </Text>

        {loading && (
          <View style={styles.center}><ActivityIndicator color="#5EEAD4" /></View>
        )}
        {!loading && error && <Text style={styles.hint}>{error}</Text>}
        {!loading && !error && options.length === 0 && (
          <Text style={styles.emptyText}>Nenhum serviço personalizado configurado para esta operação ainda.</Text>
        )}

        {options.map((option) => (
          <ServiceOptionCard
            key={option.id}
            option={option}
            selected={selectedServiceOptions.includes(option.id)}
            onToggle={() => toggleServiceOption(option.id)}
          />
        ))}

        <TouchableOpacity
          style={[styles.btnPrimary, loading && styles.btnDisabled]}
          onPress={handleNext} disabled={loading} activeOpacity={0.85}
        >
          <Text style={styles.btnText}>Continuar  →</Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
    </ScreenBackground>
  );
}
