import React, { useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, KeyboardAvoidingView,
  Platform, ScrollView, ActivityIndicator,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { KeyRound, Mail, CheckCircle2 } from 'lucide-react-native';
import { Input } from '@shared/components/Input';
import { ScreenBackground, ScreenHeader, LOGO_SAFE_TOP } from '@shared/components';
import { useTheme, useThemedStyles, ThemeColors } from '@shared/theme';
import { authService } from '@core/auth/auth.service';
import { validateForgotPassword } from '@modules/auth/auth.schema';

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    safe: { flex: 1 },
    scroll: { flexGrow: 1, paddingHorizontal: 20, paddingTop: LOGO_SAFE_TOP + 28, paddingBottom: 32 },

    // Card translúcido sobre o background ilustrado do sistema — nunca um
    // painel opaco colado no topo (cobriria a logomarca da imagem de fundo).
    card: {
      backgroundColor: c.authSurface + 'D9',
      borderRadius: 20,
      borderWidth: 1,
      borderColor: c.authBorder,
      padding: 22,
    },
    iconRing: {
      width: 60, height: 60, borderRadius: 30, alignSelf: 'flex-start',
      alignItems: 'center', justifyContent: 'center',
      backgroundColor: c.turquoise + '1A',
      borderWidth: 1, borderColor: c.turquoise + '3D',
      marginBottom: 18,
    },
    title: { fontSize: 20, fontWeight: '800', color: c.authText, letterSpacing: -0.3, marginBottom: 8 },
    body: { fontSize: 13.5, color: c.authTextSecondary, lineHeight: 21, marginBottom: 22 },

    btn: {
      backgroundColor: c.turquoise, borderRadius: 14, paddingVertical: 15,
      flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
      marginTop: 6,
      shadowColor: c.turquoiseDark, shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.24, shadowRadius: 10, elevation: 4,
    },
    btnDisabled: { opacity: 0.4 },
    btnText: { color: c.black, fontSize: 15, fontWeight: '800', letterSpacing: 0.2 },

    errorText: { fontSize: 12.5, color: c.error, marginTop: 14, textAlign: 'center' },

    ghostBtn: { marginTop: 16, paddingVertical: 12, alignItems: 'center' },
    ghostText: { fontSize: 13, fontWeight: '700' },

    // Estado "enviado"
    sentCard: { alignItems: 'center', paddingVertical: 34 },
    sentBadge: {
      width: 80, height: 80, borderRadius: 40, backgroundColor: c.turquoise,
      alignItems: 'center', justifyContent: 'center', marginBottom: 22,
      shadowColor: c.turquoise, shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.4, shadowRadius: 16, elevation: 8,
    },
    sentTitle: { fontSize: 20, fontWeight: '800', color: c.authText, marginBottom: 10, textAlign: 'center' },
    sentBody: { fontSize: 13.5, color: c.authTextSecondary, textAlign: 'center', lineHeight: 21, marginBottom: 8 },
    sentEmail: { fontSize: 13.5, fontWeight: '700', color: c.authText },
  });
}

export default function ForgotPasswordScreen() {
  const navigation = useNavigation<any>();
  const styles = useThemedStyles(createStyles);
  const { colors, theme } = useTheme();
  // Gold: o background real do sistema é claro/creme — o turquesa de acento em
  // texto fica ilegível ali (mesmo raciocínio de ScreenBackground/LoginScreen).
  const accentText = theme === 'gold' ? colors.authText : colors.turquoiseText;

  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  const handleSend = async () => {
    const errs = validateForgotPassword({ email });
    if (errs.email) { setError(errs.email); return; }

    setError(undefined);
    setLoading(true);
    try {
      await authService.forgotPassword(email.trim());
      setSent(true);
    } catch (err: any) {
      const status = err?.response?.status;
      if (status === 429) {
        setError('Muitas tentativas. Aguarde alguns minutos e tente novamente.');
      } else if (err?.response) {
        // O servidor respondeu — seguimos para o sucesso genérico (não revela
        // se o e-mail existe, mesmo padrão anti-enumeração do backend).
        setSent(true);
      } else {
        setError('Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScreenBackground>
      <SafeAreaView style={styles.safe}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
          <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            <ScreenHeader
              title="Esqueci minha senha"
              subtitle="Recupere o acesso à sua conta"
              onBack={() => navigation.goBack()}
            />

            {sent ? (
              <View style={styles.card}>
                <View style={styles.sentCard}>
                  <View style={styles.sentBadge}>
                    <CheckCircle2 size={40} color={colors.black} strokeWidth={2.5} />
                  </View>
                  <Text style={styles.sentTitle}>E-mail enviado!</Text>
                  <Text style={styles.sentBody}>
                    Se houver uma conta associada a{'\n'}
                    <Text style={styles.sentEmail}>{email.trim()}</Text>, você receberá um link
                    para redefinir sua senha em instantes.
                  </Text>
                  <Text style={[styles.sentBody, { marginTop: 12 }]}>
                    Não esqueça de verificar a caixa de spam.
                  </Text>

                  <TouchableOpacity style={[styles.btn, { alignSelf: 'stretch', marginTop: 22 }]} onPress={() => navigation.goBack()} activeOpacity={0.85}>
                    <Text style={styles.btnText}>Voltar ao login</Text>
                  </TouchableOpacity>

                  <TouchableOpacity style={styles.ghostBtn} onPress={() => { setSent(false); setEmail(''); }} activeOpacity={0.7}>
                    <Text style={[styles.ghostText, { color: accentText }]}>Usar outro e-mail</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ) : (
              <View style={styles.card}>
                <View style={styles.iconRing}>
                  <KeyRound size={26} color={colors.turquoise} strokeWidth={2} />
                </View>

                <Text style={styles.title}>Redefinir senha</Text>
                <Text style={styles.body}>
                  Informe o e-mail cadastrado na sua conta e enviaremos um link seguro para você criar uma nova senha.
                </Text>

                <Input
                  dark
                  label="E-mail"
                  value={email}
                  onChangeText={(v) => { setEmail(v); if (error) setError(undefined); }}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  placeholder="seu@email.com"
                  error={error}
                  editable={!loading}
                  onSubmitEditing={handleSend}
                  returnKeyType="send"
                />

                <TouchableOpacity
                  style={[styles.btn, (loading || !email) && styles.btnDisabled]}
                  onPress={handleSend}
                  disabled={loading || !email}
                  activeOpacity={0.85}
                >
                  {loading ? (
                    <ActivityIndicator color={colors.black} />
                  ) : (
                    <>
                      <Mail size={17} color={colors.black} strokeWidth={2.4} />
                      <Text style={styles.btnText}>Enviar link de recuperação</Text>
                    </>
                  )}
                </TouchableOpacity>

                <TouchableOpacity style={styles.ghostBtn} onPress={() => navigation.goBack()} activeOpacity={0.7}>
                  <Text style={[styles.ghostText, { color: accentText }]}>Lembrei minha senha — voltar ao login</Text>
                </TouchableOpacity>
              </View>
            )}
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </ScreenBackground>
  );
}
