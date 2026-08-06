import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { useRoute } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useThemedStyles, ThemeColors } from '@shared/theme';
import { ScreenBackground, LOGO_SAFE_TOP } from '@shared/components';
import { useAuth } from '@core/auth/AuthContext';

const STATUS_LABEL: Record<string, string> = {
  PENDENTE: 'Cadastro em análise',
  EM_ANALISE: 'Cadastro em análise',
  ATIVO: 'Cadastro aprovado',
};

function createStyles(c: ThemeColors) {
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
    title: { fontSize: 28, fontWeight: '700', color: c.text, marginBottom: 12, textAlign: 'center' },
    body: { fontSize: 15, color: c.authTextSecondary, textAlign: 'center', lineHeight: 23, marginBottom: 12 },
    statusPill: {
      backgroundColor: c.turquoise + '18', borderRadius: 999,
      paddingVertical: 8, paddingHorizontal: 18, marginBottom: 32,
    },
    statusText: { color: c.turquoise, fontSize: 14, fontWeight: '700' },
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
  const styles = useThemedStyles(createStyles);
  const { refreshUser } = useAuth();
  const [confirming, setConfirming] = useState(false);

  const status: string = route.params?.status ?? 'PENDENTE';
  const statusLabel = STATUS_LABEL[status] ?? 'Cadastro em análise';

  // O cadastro já retorna uma sessão válida (token gravado em
  // driverRegistrationService.register()) — refreshUser() carrega o usuário
  // real no AuthContext, e o AppNavigator troca sozinho pra Home do motorista
  // assim que isAuthenticated vira true (sem hack de devHomeRole).
  useEffect(() => {
    refreshUser().catch(() => {});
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
