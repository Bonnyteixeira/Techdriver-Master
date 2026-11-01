import React, { useState } from 'react';
import {
  View, Text, TouchableOpacity, KeyboardAvoidingView, Platform, ScrollView, ActivityIndicator,
} from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { KeyRound } from 'lucide-react-native';
import { Input } from '@shared/components/Input';
import PasswordStrengthMeter from '@shared/components/PasswordStrengthMeter';
import { ScreenBackground, ScreenHeader } from '@shared/components';
import { useTheme, useThemedStyles } from '@shared/theme';
import { useAuth } from '@core/auth/AuthContext';
import { authService } from '@core/auth/auth.service';
import { Routes } from '@navigation/routes';
import { createStepStyles } from './stepStyles';
import { mensagemErroEtapa, rotaDaEtapa } from './loginSteps';

// P0-15 / TELA-02 — PASSWORD_CHANGE_REQUIRED. O backend (GATE HR, "Forçar
// troca de senha no primeiro acesso") devolve { passwordChangeRequired,
// tempToken }; a política de senha do tenant é validada no servidor — a
// mensagem de recusa dele é mostrada como veio. Depois da troca o backend
// ainda pode exigir MFA (mesmo gate do login).
export default function PasswordChangeRequiredScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { tempToken } = (route.params ?? {}) as { tempToken: string };
  const { continueLogin } = useAuth();
  const styles = useThemedStyles(createStepStyles);
  const { colors, theme } = useTheme();
  const accentText = theme === 'gold' ? colors.authText : colors.turquoiseText;

  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [restart, setRestart] = useState(false);

  const voltarAoLogin = () => navigation.reset({ index: 0, routes: [{ name: Routes.LOGIN }] });

  const handleSave = async () => {
    if (!password) { setError('Informe a nova senha.'); return; }
    if (password !== confirm) { setError('As senhas não coincidem.'); return; }
    setError(null);
    setLoading(true);
    try {
      const step = await continueLogin(() => authService.completePasswordChange(tempToken, password, confirm));
      const next = rotaDaEtapa(step);
      if (next) navigation.replace(next.name, next.params);
    } catch (err: any) {
      const e = mensagemErroEtapa(err);
      setError(e.message);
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
            <ScreenHeader title="Troca de senha obrigatória" subtitle="Defina uma senha só sua" onBack={voltarAoLogin} />
            <View style={styles.card}>
              <View style={styles.iconRing}>
                <KeyRound size={26} color={colors.turquoise} strokeWidth={2} />
              </View>
              <Text style={styles.title}>Crie uma nova senha</Text>
              <Text style={styles.body}>
                Por segurança, a senha recebida precisa ser trocada antes do primeiro acesso.
              </Text>
              {!restart && (
                <>
                  <Input dark label="Nova senha" value={password} onChangeText={setPassword} secureTextEntry placeholder="Nova senha" />
                  <PasswordStrengthMeter password={password} dark />
                  <Input dark label="Confirmar nova senha" value={confirm} onChangeText={setConfirm} secureTextEntry placeholder="Repita a senha" />
                  <TouchableOpacity style={[styles.btn, loading && styles.btnDisabled]} onPress={handleSave} disabled={loading} activeOpacity={0.85}>
                    {loading ? <ActivityIndicator color={colors.black} /> : <Text style={styles.btnText}>Salvar e entrar</Text>}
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
