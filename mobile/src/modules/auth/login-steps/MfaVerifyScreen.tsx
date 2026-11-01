import React, { useEffect, useState } from 'react';
import {
  View, Text, TouchableOpacity, KeyboardAvoidingView, Platform, ScrollView, ActivityIndicator, Image,
} from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ShieldCheck } from 'lucide-react-native';
import { Input } from '@shared/components/Input';
import { ScreenBackground, ScreenHeader } from '@shared/components';
import { useTheme, useThemedStyles } from '@shared/theme';
import { useAuth } from '@core/auth/AuthContext';
import { authService, MfaSetupData } from '@core/auth/auth.service';
import { Routes } from '@navigation/routes';
import { createStepStyles } from './stepStyles';
import { mensagemErroEtapa, rotaDaEtapa } from './loginSteps';

// P0-15 / TELA-01 — MFA_VERIFY. Dois modos:
//  - verify: o usuário já tem app autenticador; digita o código de 6 dígitos.
//  - setup: o perfil/tenant exige MFA e ele ainda não configurou — mostra o
//    QR/segredo para cadastrar no app autenticador e confirma com o código.
export default function MfaVerifyScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { tempToken, mode } = (route.params ?? {}) as { tempToken: string; mode: 'verify' | 'setup' };
  const { continueLogin } = useAuth();
  const styles = useThemedStyles(createStepStyles);
  const { colors, theme } = useTheme();
  const accentText = theme === 'gold' ? colors.authText : colors.turquoiseText;

  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [restart, setRestart] = useState(false);
  const [setup, setSetup] = useState<MfaSetupData | null>(null);
  const [setupLoading, setSetupLoading] = useState(mode === 'setup');

  useEffect(() => {
    if (mode !== 'setup') return;
    authService.startMfaSetup(tempToken)
      .then(setSetup)
      .catch((err) => { const e = mensagemErroEtapa(err); setError(e.message); setRestart(e.restart); })
      .finally(() => setSetupLoading(false));
  }, [mode, tempToken]);

  const voltarAoLogin = () => navigation.reset({ index: 0, routes: [{ name: Routes.LOGIN }] });

  const handleConfirm = async () => {
    const limpo = code.replace(/\D/g, '');
    if (limpo.length !== 6) { setError('Digite o código de 6 dígitos do app autenticador.'); return; }
    setError(null);
    setLoading(true);
    try {
      const step = await continueLogin(() => (mode === 'setup'
        ? authService.completeMfaSetup(tempToken, limpo)
        : authService.validateMfa(tempToken, limpo)));
      const next = rotaDaEtapa(step);
      if (next) navigation.replace(next.name, next.params);
    } catch (err: any) {
      const e = mensagemErroEtapa(err);
      setError(err?.response?.status === 401 && !e.restart ? 'Código inválido. Confira o app autenticador e tente de novo.' : e.message);
      setRestart(e.restart);
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScreenBackground>
      <SafeAreaView style={styles.safe}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
          <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
            <ScreenHeader
              title="Verificação em duas etapas"
              subtitle={mode === 'setup' ? 'Configure o app autenticador' : 'Confirme que é você'}
              onBack={voltarAoLogin}
            />
            <View style={styles.card}>
              <View style={styles.iconRing}>
                <ShieldCheck size={26} color={colors.turquoise} strokeWidth={2} />
              </View>
              <Text style={styles.title}>{mode === 'setup' ? 'Ative o MFA para continuar' : 'Digite o código'}</Text>
              <Text style={styles.body}>
                {mode === 'setup'
                  ? 'Sua conta exige verificação em duas etapas. Leia o QR code (ou digite a chave) no seu app autenticador e informe o código gerado.'
                  : 'Abra o seu app autenticador e digite o código de 6 dígitos desta conta.'}
              </Text>

              {mode === 'setup' && setupLoading && <ActivityIndicator color={colors.turquoise} style={{ marginBottom: 16 }} />}
              {mode === 'setup' && setup && (
                <>
                  {!!setup.qrCode && <Image source={{ uri: setup.qrCode }} style={styles.qr} resizeMode="contain" />}
                  <Text style={styles.mono} selectable>{setup.secret}</Text>
                </>
              )}

              {!restart && (
                <>
                  <Input
                    dark
                    label="Código de verificação"
                    value={code}
                    onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, 6))}
                    keyboardType="number-pad"
                    maxLength={6}
                    placeholder="000000"
                    autoFocus
                  />
                  <TouchableOpacity
                    style={[styles.btn, (loading || (mode === 'setup' && !setup)) && styles.btnDisabled]}
                    onPress={handleConfirm}
                    disabled={loading || (mode === 'setup' && !setup)}
                    activeOpacity={0.85}
                  >
                    {loading ? <ActivityIndicator color={colors.black} /> : <Text style={styles.btnText}>Confirmar</Text>}
                  </TouchableOpacity>
                </>
              )}

              {error && <Text style={styles.errorText}>{error}</Text>}

              <TouchableOpacity style={styles.ghostBtn} onPress={voltarAoLogin} activeOpacity={0.7}>
                <Text style={[styles.ghostText, { color: accentText }]}>Voltar ao login</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </ScreenBackground>
  );
}
