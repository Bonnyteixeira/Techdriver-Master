import React, { useEffect, useState, useMemo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { useRoute } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme, ThemeColors, ThemeMode } from '@shared/theme';
import { ScreenBackground, LOGO_SAFE_TOP } from '@shared/components';
import { useAuth } from '@core/auth/AuthContext';
import { authService } from '@core/auth/auth.service';
import { device } from '@core/security/device';
import { secureStorage } from '@core/storage/secureStore';

const STATUS_LABEL: Record<string, string> = {
  PENDENTE: 'Cadastro em análise',
  EM_ANALISE: 'Cadastro em análise',
  ATIVO: 'Cadastro aprovado',
};

function createStyles(c: ThemeColors, theme: ThemeMode) {
  const textColor = theme === 'gold' ? c.authText : c.text;
  const accentText = theme === 'gold' ? c.authText : c.turquoiseText;
  return StyleSheet.create({
    container: { flex: 1 },
    wrap: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32, paddingBottom: 32, paddingTop: LOGO_SAFE_TOP },
    ring: {
      width: 104, height: 104, borderRadius: 52,
      borderWidth: 2, borderColor: c.turquoise + '44',
      alignItems: 'center', justifyContent: 'center',
      marginBottom: 28,
    },
    badge: {
      width: 80, height: 80, borderRadius: 40,
      backgroundColor: c.turquoise,
      alignItems: 'center', justifyContent: 'center',
      shadowColor: c.turquoise, shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.45, shadowRadius: 16, elevation: 10,
    },
    checkIcon: { fontSize: 38, color: c.black, fontWeight: '900', lineHeight: 44 },
    title: { fontSize: 28, fontWeight: '700', color: textColor, marginBottom: 12, textAlign: 'center' },
    body: { fontSize: 15, color: c.authTextSecondary, textAlign: 'center', lineHeight: 23, marginBottom: 12 },
    statusPill: {
      backgroundColor: c.turquoise + '18', borderRadius: 999,
      paddingVertical: 8, paddingHorizontal: 18, marginBottom: 32,
    },
    statusText: { color: accentText, fontSize: 14, fontWeight: '700' },
    btnPrimary: {
      backgroundColor: c.turquoise, borderRadius: 14,
      paddingVertical: 11, alignItems: 'center', alignSelf: 'stretch',
      shadowColor: c.turquoise, shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.35, shadowRadius: 12, elevation: 8,
    },
    btnText: { color: c.black, fontSize: 16, fontWeight: '700' },
  });
}

export default function RegistrationSuccessScreen() {
  const route = useRoute<any>();
  const { colors, theme } = useTheme();
  const styles = useMemo(() => createStyles(colors, theme), [colors, theme]);
  const { refreshUser, setBiometricEnabledLocal } = useAuth();
  const [confirming, setConfirming] = useState(false);

  const status: string = route.params?.status ?? 'PENDENTE';
  const biometricOptIn: boolean = !!route.params?.biometricOptIn;
  const statusLabel = STATUS_LABEL[status] ?? 'Cadastro em análise';

  // O cadastro já retorna uma sessão válida (token gravado em
  // driverRegistrationService.register()) — refreshUser() carrega o usuário
  // real no AuthContext, e o AppNavigator troca sozinho pra Home do motorista
  // assim que isAuthenticated vira true (sem hack de devHomeRole).
  useEffect(() => {
    refreshUser().catch(() => {});

    // Motorista já confirmou a biometria no aparelho durante o wizard
    // (CredentialsScreen/BiometricEnrollCard) — só falta o PATCH de verdade,
    // que exige uma sessão JWT que só passa a existir agora. Sem isso o
    // BiometricActivationModal perguntaria de novo na Home, forçando o
    // motorista a autenticar duas vezes pela mesma coisa.
    if (biometricOptIn) {
      (async () => {
        try {
          const deviceId = await device.getOrCreateDeviceId();
          const info = device.getInfo();
          await authService.enableBiometric(
            deviceId,
            [info.brand, info.modelName].filter(Boolean).join(' ') || undefined,
            info.osName ? `${info.osName} ${info.osVersion ?? ''}`.trim() : undefined,
          );
          setBiometricEnabledLocal(true);
          await secureStorage.setBiometricPromptSeen();
        } catch {
          // Não bloqueia a tela de sucesso — o motorista ainda pode ativar
          // depois em Configurações → Segurança.
        }
      })();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshUser]);

  const handleGoHome = async () => {
    setConfirming(true);
    try {
      await refreshUser();
    } finally {
      setConfirming(false);
    }
  };

  return (
    <ScreenBackground>
    <SafeAreaView style={styles.container}>
      <View style={styles.wrap}>
        <View style={styles.ring}>
          <View style={styles.badge}>
            <Text style={styles.checkIcon}>{'✓'}</Text>
          </View>
        </View>
        <Text style={styles.title}>Cadastro feito com sucesso!</Text>
        <Text style={styles.body}>
          Seja bem-vindo à TechDriver! Recebemos seu cadastro e você será notificado assim que a análise for concluída.
        </Text>
        <View style={styles.statusPill}>
          <Text style={styles.statusText}>{statusLabel}</Text>
        </View>
        <TouchableOpacity style={styles.btnPrimary} onPress={handleGoHome} activeOpacity={0.85} disabled={confirming}>
          <Text style={styles.btnText}>{confirming ? 'Entrando...' : 'Ir para Home  →'}</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
    </ScreenBackground>
  );
}
