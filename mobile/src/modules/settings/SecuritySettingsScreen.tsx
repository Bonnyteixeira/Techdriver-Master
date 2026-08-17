import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, SafeAreaView, StatusBar, Switch, Alert } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useTheme } from '@shared/theme/useTheme';
import { ThemeColors } from '@shared/theme/themes/types';
import { useAuth } from '@core/auth/AuthContext';
import { authService } from '@core/auth/auth.service';
import { biometrics } from '@core/security/biometrics';
import { device } from '@core/security/device';
import { secureStorage } from '@core/storage/secureStore';
import { formatDate, formatTime } from '@core/utils/formatters';

export default function SecuritySettingsScreen() {
  const navigation = useNavigation();
  const { theme, colors } = useTheme();
  const { user, biometricEnabled, setBiometricEnabledLocal, refreshUser } = useAuth();
  const [busy, setBusy] = useState(false);
  const deviceInfo = device.getInfo();

  const s = React.useMemo(() => createStyles(colors), [colors]);

  useEffect(() => {
    // Sincroniza lastBiometricLoginAt (só é atualizado no backend depois de
    // um login biométrico bem-sucedido, que acontece na BiometricGateScreen —
    // esta tela precisa buscar de novo pra não mostrar um valor obsoleto).
    refreshUser().catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleToggle = async (next: boolean) => {
    if (busy) return;
    setBusy(true);
    try {
      if (next) {
        const available = await biometrics.isAvailable();
        if (!available) {
          Alert.alert(
            'Biometria não disponível',
            'Nenhuma biometria foi encontrada neste aparelho. Configure Face ID/Touch ID/Digital nas configurações do sistema antes de ativar.',
          );
          return;
        }
        const confirmed = await biometrics.authenticate('Confirme sua identidade para ativar a biometria');
        if (!confirmed) return;
        const deviceId = await device.getOrCreateDeviceId();
        await authService.enableBiometric(deviceId);
        setBiometricEnabledLocal(true);
        await secureStorage.setBiometricPromptSeen();
      } else {
        await authService.disableBiometric();
        setBiometricEnabledLocal(false);
      }
    } catch {
      Alert.alert('Não foi possível concluir', 'Tente novamente em instantes.');
    } finally {
      setBusy(false);
    }
  };

  const lastAccess = user?.lastBiometricLoginAt
    ? `${formatDate(user.lastBiometricLoginAt)} ${formatTime(user.lastBiometricLoginAt)}`
    : 'Nunca';

  return (
    <SafeAreaView style={s.safeArea}>
      <StatusBar
        barStyle={theme === 'light' ? 'dark-content' : 'light-content'}
        backgroundColor={colors.background}
      />

      <View style={s.header}>
        <TouchableOpacity style={s.backBtn} onPress={() => navigation.goBack()}>
          <Text style={s.backIcon}>{'<'}</Text>
        </TouchableOpacity>
        <Text style={s.headerTitle}>Segurança</Text>
      </View>

      <View style={s.content}>
        <Text style={s.sectionLabel}>Acesso rápido</Text>

        <View style={s.card}>
          <View style={s.rowBetween}>
            <View style={{ flex: 1 }}>
              <Text style={s.cardLabel}>Login com Biometria</Text>
              <Text style={s.cardDescription}>Face ID, Touch ID ou digital para abrir o app mais rápido</Text>
            </View>
            <Switch
              value={biometricEnabled}
              onValueChange={handleToggle}
              disabled={busy}
              trackColor={{ true: colors.primary, false: colors.border }}
              thumbColor={colors.background}
            />
          </View>
        </View>

        {biometricEnabled && (
          <View style={s.infoBlock}>
            <View style={s.infoRow}>
              <Text style={s.infoLabel}>Último acesso</Text>
              <Text style={s.infoValue}>{lastAccess}</Text>
            </View>
            <View style={s.infoDivider} />
            <View style={s.infoRow}>
              <Text style={s.infoLabel}>Dispositivo atual</Text>
              <Text style={s.infoValue}>{[deviceInfo.brand, deviceInfo.modelName].filter(Boolean).join(' ') || 'Este aparelho'}</Text>
            </View>
          </View>
        )}
      </View>
    </SafeAreaView>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: colors.background },
    header: {
      flexDirection: 'row', alignItems: 'center',
      paddingHorizontal: 16, paddingVertical: 14,
      borderBottomWidth: 1, borderBottomColor: colors.border,
    },
    backBtn: { padding: 4, marginRight: 12 },
    backIcon: { fontSize: 20, color: colors.text, fontWeight: '600' },
    headerTitle: { fontSize: 18, fontWeight: '700', color: colors.text },
    content: { flex: 1, paddingHorizontal: 16, paddingTop: 24 },
    sectionLabel: {
      fontSize: 13, fontWeight: '600', color: colors.textSecondary,
      letterSpacing: 0.5, textTransform: 'uppercase', marginBottom: 16,
    },
    card: {
      flexDirection: 'row', alignItems: 'center',
      backgroundColor: colors.surface, borderRadius: 12, padding: 16,
      borderWidth: 1.5, borderColor: colors.cardBorder,
    },
    rowBetween: { flexDirection: 'row', alignItems: 'center', flex: 1, gap: 12 },
    cardLabel: { fontSize: 16, fontWeight: '600', color: colors.text, marginBottom: 2 },
    cardDescription: { fontSize: 12.5, color: colors.textSecondary, lineHeight: 18 },
    infoBlock: {
      marginTop: 12, backgroundColor: colors.surface, borderRadius: 12,
      borderWidth: 1.5, borderColor: colors.cardBorder, padding: 16,
    },
    infoRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 6 },
    infoLabel: { fontSize: 13, color: colors.textSecondary },
    infoValue: { fontSize: 13, fontWeight: '600', color: colors.text },
    infoDivider: { height: 1, backgroundColor: colors.border, marginVertical: 4 },
  });
}
