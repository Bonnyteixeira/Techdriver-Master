import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView, ActivityIndicator, Image } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { ShieldCheck } from 'lucide-react-native';
import { useTheme, ThemeColors, ThemeMode } from '@shared/theme';
import { ScreenBackground, ScreenHeader, LOGO_SAFE_TOP } from '@shared/components';
import { useAuth } from '@core/auth/AuthContext';
import { authService, MfaSetupData } from '@core/auth/auth.service';

// Verificação em Duas Etapas — integra o MFA/TOTP que já existe no backend
// (mfa.setup/verify-setup, mesmo usado no login obrigatório de admins). Não
// recria nada: só chama as rotas de self-service (@Post auth/mfa/setup e
// auth/mfa/verify-setup, sem @Roles — qualquer usuário autenticado já podia
// usar, só não havia tela mobile pra isso).
export default function TwoFactorSetupScreen() {
  const navigation = useNavigation<any>();
  const { colors, theme } = useTheme();
  const s = useMemo(() => createStyles(colors, theme), [colors, theme]);
  const textColor = theme === 'gold' ? colors.authText : colors.text;
  const { refreshUser } = useAuth();

  const [setupData, setSetupData] = useState<MfaSetupData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    authService.mfaSetup()
      .then(setSetupData)
      .catch(() => setLoadError(true))
      .finally(() => setLoading(false));
  }, []);

  const handleConfirm = async () => {
    if (code.length !== 6 || busy) return;
    setBusy(true);
    setError(null);
    try {
      await authService.mfaVerifySetup(code);
      await refreshUser().catch(() => {});
      navigation.goBack();
    } catch (err: any) {
      setError(err?.response?.data?.message ?? 'Código inválido. Confira o app autenticador e tente novamente.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScreenBackground>
      <SafeAreaView style={s.container}>
        <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          <ScreenHeader title="Verificação em Duas Etapas" subtitle="Escaneie o QR code com um aplicativo autenticador." onBack={() => navigation.goBack()} />

          {loading ? (
            <ActivityIndicator color={colors.turquoise} style={{ marginTop: 30 }} />
          ) : loadError || !setupData ? (
            <Text style={s.errorText}>Não foi possível gerar o código de configuração. Tente novamente mais tarde.</Text>
          ) : (
            <>
              <View style={s.qrWrap}>
                <Image source={{ uri: setupData.qrCode }} style={s.qrImage} resizeMode="contain" />
              </View>

              <Text style={s.helperText}>
                Abra o Google Authenticator, Microsoft Authenticator ou similar e escaneie o código acima. Se preferir, digite a chave manualmente:
              </Text>
              <View style={s.secretBox}>
                <Text style={s.secretText} selectable>{setupData.secret}</Text>
              </View>

              <Text style={[s.label, { marginTop: 26 }]}>Código de 6 dígitos</Text>
              <TextInput
                value={code}
                onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, 6))}
                keyboardType="number-pad"
                maxLength={6}
                placeholder="000000"
                placeholderTextColor={colors.authPlaceholder}
                style={[s.codeInput, { color: textColor, borderColor: colors.authBorder, backgroundColor: colors.authBg }]}
              />

              {error && <Text style={s.errorText}>{error}</Text>}

              <TouchableOpacity
                style={[s.confirmBtn, (code.length !== 6 || busy) && s.confirmBtnDisabled]}
                activeOpacity={0.85}
                onPress={handleConfirm}
                disabled={code.length !== 6 || busy}
              >
                {busy ? <ActivityIndicator color={colors.black} /> : (
                  <>
                    <ShieldCheck size={16} color={colors.black} />
                    <Text style={s.confirmBtnText}>Ativar Verificação</Text>
                  </>
                )}
              </TouchableOpacity>
            </>
          )}

          <View style={{ height: 24 }} />
        </ScrollView>
      </SafeAreaView>
    </ScreenBackground>
  );
}

function createStyles(c: ThemeColors, theme: ThemeMode) {
  const textColor = theme === 'gold' ? c.authText : c.text;
  return StyleSheet.create({
    container: { flex: 1 },
    scroll: { paddingHorizontal: 20, paddingTop: LOGO_SAFE_TOP + 28, paddingBottom: 16 },

    qrWrap: { alignItems: 'center', marginTop: 8 },
    qrImage: { width: 210, height: 210, borderRadius: 16, backgroundColor: '#fff' },

    helperText: { fontSize: 12.5, color: c.authTextSecondary, lineHeight: 18, marginTop: 20, textAlign: 'center' },
    secretBox: {
      marginTop: 12, borderRadius: 12, borderWidth: 1, borderColor: c.authBorder,
      backgroundColor: c.authSurface + 'A0', paddingVertical: 12, paddingHorizontal: 16, alignItems: 'center',
    },
    secretText: { fontSize: 13, fontWeight: '700', color: textColor, letterSpacing: 1.2 },

    label: { fontSize: 11, fontWeight: '700', color: c.authTextSecondary, textTransform: 'uppercase', letterSpacing: 0.6, marginBottom: 8 },
    codeInput: {
      borderWidth: 1, borderRadius: 14, paddingVertical: 14, textAlign: 'center',
      fontSize: 22, fontWeight: '800', letterSpacing: 8,
    },

    errorText: { fontSize: 12.5, color: c.error, textAlign: 'center', marginTop: 14 },

    confirmBtn: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
      marginTop: 24, backgroundColor: c.turquoise, borderRadius: 14, paddingVertical: 15,
      shadowColor: c.turquoiseDark, shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.22, shadowRadius: 10, elevation: 3,
    },
    confirmBtnDisabled: { opacity: 0.4 },
    confirmBtnText: { fontSize: 15, fontWeight: '700', color: c.black },
  });
}
