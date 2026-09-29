import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator, Animated, Easing } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Fingerprint, ScanFace } from 'lucide-react-native';
import { ScreenBackground, Card, LOGO_SAFE_TOP } from '@shared/components';
import { useTheme, ThemeColors, ThemeMode } from '@shared/theme';
import { useAuth } from '@core/auth/AuthContext';
import { authService } from '@core/auth/auth.service';
import { biometrics, BiometricIconType } from '@core/security/biometrics';
import { device } from '@core/security/device';

const MAX_ATTEMPTS = 3; // BR-BIO-008

type GateStatus = 'checking' | 'authenticating' | 'error';

function createStyles(c: ThemeColors, theme: ThemeMode) {
  const textColor = theme === 'gold' ? c.authText : c.text;
  const accentText = theme === 'gold' ? c.authText : c.turquoiseText;
  return StyleSheet.create({
    root: { flex: 1 },
    content: { flex: 1, paddingHorizontal: 24, paddingTop: LOGO_SAFE_TOP, justifyContent: 'center' },
    iconRing: {
      alignSelf: 'center',
      width: 88, height: 88, borderRadius: 44,
      borderWidth: 1.5, borderColor: c.turquoise + '55',
      backgroundColor: c.turquoise + '14',
      alignItems: 'center', justifyContent: 'center',
      marginBottom: 22,
    },
    title: { fontSize: 21, fontWeight: '800', color: textColor, textAlign: 'center', marginBottom: 6, letterSpacing: -0.3 },
    subtitle: { fontSize: 13, color: c.authTextSecondary, textAlign: 'center', marginBottom: 22 },
    statusRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, minHeight: 24 },
    statusText: { fontSize: 13, color: accentText, fontWeight: '600' },
    errorText: { fontSize: 13, color: c.error, fontWeight: '600', textAlign: 'center' },
    retryHint: { fontSize: 11.5, color: c.authTextSecondary, textAlign: 'center', marginTop: 6 },
    bottomBlock: { position: 'absolute', left: 24, right: 24, bottom: 60 },
    fallbackBtn: {
      borderRadius: 14, paddingVertical: 14, alignItems: 'center',
      borderWidth: 1.5, borderColor: c.authBorder,
    },
    fallbackText: { color: c.authTextSecondary, fontSize: 14.5, fontWeight: '700' },
  });
}

export default function BiometricGateScreen() {
  const { colors, theme } = useTheme();
  const styles = useMemo(() => createStyles(colors, theme), [colors, theme]);
  const { logout, confirmBiometricUnlock } = useAuth();

  const [status, setStatus] = useState<GateStatus>('checking');
  const [attempts, setAttempts] = useState(0);
  const [iconType, setIconType] = useState<BiometricIconType>('fingerprint');
  const pulse = useRef(new Animated.Value(1)).current;
  // Evita disparar duas autenticações em paralelo (StrictMode/remount rápido)
  const runningRef = useRef(false);

  useEffect(() => {
    biometrics.getIconType().then(setIconType).catch(() => {});
  }, []);

  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1.12, duration: 900, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1, duration: 900, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ]),
    ).start();
  }, [pulse]);

  const runAuth = useCallback(async () => {
    if (runningRef.current) return;
    runningRef.current = true;
    setStatus('authenticating');
    try {
      const success = await biometrics.authenticate('Confirme sua identidade');
      if (!success) throw new Error('biometric_failed');

      // BR-BIO-007/009: o backend é quem decide se este aparelho ainda está
      // autorizado (ou se o token de sessão expirou de verdade) — falha aqui
      // cai no mesmo caminho de esgotar tentativas, forçando login completo.
      const deviceId = await device.getOrCreateDeviceId();
      await authService.biometricLogin(deviceId);
      // Contas ativadas antes do login biométrico na tela de Login existir
      // ganham aqui o segredo de aparelho (uma vez só; falha não bloqueia).
      await authService.ensureBiometricLoginCredential(deviceId).catch(() => {});
      confirmBiometricUnlock();
    } catch {
      setAttempts((prev) => {
        const next = prev + 1;
        if (next >= MAX_ATTEMPTS) {
          logout();
        } else {
          setStatus('error');
        }
        return next;
      });
    } finally {
      runningRef.current = false;
    }
  }, [confirmBiometricUnlock, logout]);

  useEffect(() => {
    // Dispara automaticamente ao entrar na tela — "Validando identidade..."
    // deve aparecer sem exigir nenhum toque do usuário.
    const t = setTimeout(runAuth, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const Icon = iconType === 'face' ? ScanFace : Fingerprint;
  const remaining = MAX_ATTEMPTS - attempts;

  return (
    <ScreenBackground>
      <SafeAreaView style={styles.root} edges={['bottom']}>
        <View style={styles.content}>
          <Card hero style={{ paddingVertical: 8 }}>
            <View style={{ padding: 24 }}>
              <Animated.View style={[styles.iconRing, { transform: [{ scale: status === 'authenticating' ? pulse : 1 }] }]}>
                <Icon size={38} color={colors.turquoise} />
              </Animated.View>

              <Text style={styles.title}>Bem-vindo de volta</Text>
              <Text style={styles.subtitle}>Confirme sua identidade para continuar</Text>

              <View style={styles.statusRow}>
                {status === 'authenticating' || status === 'checking' ? (
                  <>
                    <ActivityIndicator size="small" color={colors.turquoise} />
                    <Text style={styles.statusText}>Validando identidade...</Text>
                  </>
                ) : (
                  <Text style={styles.errorText}>Não foi possível confirmar sua identidade</Text>
                )}
              </View>

              {status === 'error' && (
                <TouchableOpacity onPress={runAuth} activeOpacity={0.75}>
                  <Text style={styles.retryHint}>
                    Toque para tentar novamente ({remaining} {remaining === 1 ? 'tentativa restante' : 'tentativas restantes'})
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          </Card>
        </View>

        <View style={styles.bottomBlock}>
          <TouchableOpacity style={styles.fallbackBtn} onPress={() => logout()} activeOpacity={0.8}>
            <Text style={styles.fallbackText}>Entrar com Email e Senha</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    </ScreenBackground>
  );
}
