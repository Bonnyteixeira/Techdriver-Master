import React, { useEffect, useState } from 'react';
import {
  View, Image, Text, StyleSheet, TouchableOpacity,
  KeyboardAvoidingView, Platform, useWindowDimensions,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Input } from '@shared/components/Input';
import { Checkbox } from '@shared/components/Checkbox';
import { useThemedStyles, useTheme, ThemeColors } from '@shared/theme';
import { Routes } from '@navigation/routes';
import { useAuth } from '@core/auth/AuthContext';
import { validateLogin } from '@modules/auth/auth.schema';
import { secureStorage } from '@core/storage/secureStore';
import { authService } from '@core/auth/auth.service';
import { biometrics, BiometricIconType } from '@core/security/biometrics';
import { Fingerprint, ScanFace } from 'lucide-react-native';
import { rotaDaEtapa } from '@modules/auth/login-steps/loginSteps';
import { isTenantIndisponivel, rotaServicoIndisponivel } from '@modules/shared/service-unavailable/serviceAvailability';

type LoginForm = { email: string; password: string };

// ─── Ícone desenhado com Views (mesmo padrão do resto do app — ver
// driver/home/HomeScreen.tsx — sem lib de ícones no projeto) ────────────────
function EyeIcon({ open, color }: { open: boolean; color: string }) {
  if (!open) {
    return (
      <View style={{ width: 20, height: 20, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ width: 18, height: 12, borderRadius: 8, borderWidth: 1.6, borderColor: color }} />
        <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: color, position: 'absolute' }} />
        <View style={{ position: 'absolute', width: 22, height: 1.6, backgroundColor: color, transform: [{ rotate: '45deg' }] }} />
      </View>
    );
  }
  return (
    <View style={{ width: 20, height: 20, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: 18, height: 12, borderRadius: 8, borderWidth: 1.6, borderColor: color, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: color }} />
      </View>
    </View>
  );
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: c.authBg },
    bg: { position: 'absolute', top: 0, left: 0 },

    content: { flex: 1, padding: 20, position: 'relative' },

    // Bloco de cima (título/inputs/checkbox) — independente do botão.
    // Mexer em SÓ este marginTop desce/sobe o bloco, sem nunca afetar a
    // posição do botão abaixo (ver bottomBlock, ancorado à parte).
    topBlock: { marginTop: 240 },
    headline: { fontSize: 20, fontWeight: '800', color: c.text, marginBottom: 2, letterSpacing: -0.3, textAlign: 'center' },
    sub: { fontSize: 12.5, color: c.authTextSecondary, marginBottom: 14, textAlign: 'center' },

    fieldWrap: { marginBottom: 0, position: 'relative' },
    // zIndex/elevation: sem isso, o toque no ícone às vezes "vazava" pro
    // TextInput por baixo (irmão absoluto na mesma área), focando o campo e
    // reabrindo o teclado em vez de só alternar mostrar/ocultar.
    eyeBtn: { position: 'absolute', right: 14, top: 16, bottom: 0, justifyContent: 'center', paddingHorizontal: 4, zIndex: 10, elevation: 10 },

    optionsRow: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
      marginTop: 0, marginBottom: 4,
    },
    // O Checkbox tem um label com flex:1 por dentro, que brigava com
    // qualquer flexShrink/maxWidth externo (ambíguo pro motor de layout) e
    // fazia o "Esqueci minha senha" sumir por completo. Largura fixa em
    // pixel elimina a ambiguidade — sem flex nenhum disputando espaço.
    checkboxShrink: { width: 168 },
    forgot: { color: c.turquoiseText, fontWeight: '600', fontSize: 11.5, flexShrink: 0, flexGrow: 0 },

    // Botão + rodapé — posição fixa, desacoplada do bloco de cima.
    bottomBlock: { position: 'absolute', left: 20, right: 20, bottom: 60 },

    btnPrimary: {
      backgroundColor: c.turquoise,
      borderRadius: 14,
      paddingVertical: 13,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      marginBottom: 12,
      shadowColor: c.turquoise,
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.35,
      shadowRadius: 12,
      elevation: 8,
    },
    btnDisabled: { opacity: 0.55 },
    btnPrimaryText: { color: c.black, fontSize: 16, fontWeight: '800', letterSpacing: 0.2 },
    btnArrow: { color: c.black, fontSize: 17, fontWeight: '800' },

    btnBio: {
      borderRadius: 14,
      paddingVertical: 12,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      borderWidth: 1.5,
      borderColor: c.turquoise + '88',
      backgroundColor: c.turquoise + '14',
    },
    btnBioText: { fontSize: 14.5, fontWeight: '700' },
    bioMessage: { color: c.error, fontSize: 12, fontWeight: '600', textAlign: 'center', marginTop: 8 },
  });
}

export default function LoginScreen() {
  const navigation = useNavigation<any>();
  const { login, loginWithBiometrics } = useAuth();
  const { width, height } = useWindowDimensions();
  const { theme, assets, colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  // Gold: fundo real (assets.login) é claro/creme — link dourado fica
  // ilegível ali (mesmo raciocínio do ScreenBackground.tsx).
  const accentText = theme === 'gold' ? colors.authText : colors.turquoise;

  const [form, setForm] = useState<LoginForm>({ email: '', password: '' });
  const [errors, setErrors] = useState<Partial<LoginForm>>({});
  const [loading, setLoading] = useState(false);
  const [showPass, setShowPass] = useState(false);
  const [keepConnected, setKeepConnected] = useState(true);

  useEffect(() => {
    secureStorage.getRememberMe().then(setKeepConnected).catch(() => {});
  }, []);

  const toggleKeepConnected = () => {
    const next = !keepConnected;
    setKeepConnected(next);
    // Mesma chave de "Permanecer Conectado" (Central de Segurança/Encerrar
    // Sessão) — controla se o AuthContext restaura a sessão salva no próximo
    // boot do app (ver AuthContext.tsx). Antes deste wire, o checkbox só
    // mudava visualmente e "Manter conectado" nunca desligava nada de verdade.
    secureStorage.setRememberMe(next).catch(() => {});
  };

  // Login pela digital/rosto (passageiro e motorista — mesma tela). Pedido do
  // dono (2026-11-18): o botão aparece SEMPRE que o aparelho tem biometria
  // cadastrada — antes só aparecia se ela já tivesse sido ativada neste
  // aparelho, e quem nunca ativou não via opção nenhuma. Sem a credencial
  // ainda, o toque explica que a 1ª vez é com senha e reabre a oferta de
  // ativação logo após esse login (a digital precisa ficar vinculada à conta
  // — nunca dá pra pular a senha na primeira vez).
  const [bioIcon, setBioIcon] = useState<BiometricIconType | null>(null);
  const [bioCredencial, setBioCredencial] = useState(false);
  const [bioLoading, setBioLoading] = useState(false);
  const [bioMessage, setBioMessage] = useState<string | null>(null);
  const [bioAviso, setBioAviso] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const [hasCredential, available] = await Promise.all([
          authService.hasBiometricLoginCredential(),
          biometrics.isAvailable(),
        ]);
        if (available) {
          setBioCredencial(hasCredential);
          setBioIcon(await biometrics.getIconType());
        }
      } catch {
        // sem biometria — só o login por e-mail e senha
      }
    })();
  }, []);

  const handleBiometricLogin = async () => {
    setBioMessage(null);
    if (!bioCredencial) {
      await secureStorage.clearBiometricPromptSeen().catch(() => {});
      setBioAviso(`Para ativar o acesso por ${bioIcon === 'face' ? 'reconhecimento facial' : 'digital'}, entre uma vez com e-mail e senha. Logo em seguida vamos pedir a sua ${bioIcon === 'face' ? 'face' : 'digital'} para ativar.`);
      return;
    }
    setBioLoading(true);
    try {
      await loginWithBiometrics();
    } catch (err: any) {
      const code = err?.message;
      if (code === 'biometric_cancelled') return;
      if (code === 'biometric_unavailable') {
        setBioIcon(null);
        setBioMessage('A biometria deste aparelho precisa ser ativada de novo. Entre com e-mail e senha.');
      } else if (code === 'biometric_needs_password') {
        setBioMessage('Entre com e-mail e senha para concluir o acesso.');
      } else {
        setBioMessage(err?.response?.data?.message ?? 'Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.');
      }
    } finally {
      setBioLoading(false);
    }
  };

  const handleLogin = async () => {
    const errs = validateLogin(form);
    if (Object.keys(errs).length) { setErrors(errs); return; }
    setLoading(true);
    try {
      // P0-15 — MFA/troca obrigatória de senha: segue para a etapa pedida pelo
      // backend em vez de montar uma sessão com token indefinido.
      const step = await login(form);
      const next = rotaDaEtapa(step);
      if (next) navigation.navigate(next.name, next.params);
    } catch (err: any) {
      // Um catch genérico aqui sempre mostrava "e-mail ou senha incorretos"
      // pra QUALQUER erro (rede fora do ar, timeout, bug de mapeamento de
      // resposta) — escondendo a causa real. Só a credencial errada (401)
      // deve mostrar essa mensagem específica.
      const status = err?.response?.status;
      // RN-036 / TELA-09 — operação da cidade ainda não pronta.
      if (isTenantIndisponivel(err)) {
        const r = rotaServicoIndisponivel(err);
        navigation.navigate(r.name, r.params);
        return;
      }
      if (status === 401) {
        setErrors({ password: 'E-mail ou senha incorretos' });
      } else {
        setErrors({ password: err?.response?.data?.message ?? 'Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.' });
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={[styles.root, { width, height }]}>
      <Image
        key={theme}
        source={assets.login}
        style={[styles.bg, { width, height }]}
        resizeMode="cover"
      />

      <SafeAreaView style={{ flex: 1 }} edges={['bottom']}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.content}
        >

          <View style={styles.topBlock}>
            <Text style={styles.headline}>Bem-vindo de volta!</Text>
            <Text style={styles.sub}>Faça login para continuar.</Text>

            <View style={styles.fieldWrap}>
              <Input
                dark
                label="Email Cadastrado"
                value={form.email}
                onChangeText={(v) => setForm({ ...form, email: v })}
                keyboardType="email-address"
                autoCapitalize="none"
                placeholder="seu@email.com"
                error={errors.email}
              />
            </View>

            <View style={styles.fieldWrap}>
              <Input
                dark
                label="Senha"
                value={form.password}
                onChangeText={(v) => setForm({ ...form, password: v })}
                secureTextEntry={!showPass}
                placeholder="Digite sua senha"
                error={errors.password}
              />
              <TouchableOpacity style={styles.eyeBtn} onPress={() => setShowPass((v) => !v)} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                <EyeIcon open={showPass} color={colors.turquoise} />
              </TouchableOpacity>
            </View>

            <View style={styles.optionsRow}>
              <View style={styles.checkboxShrink}>
                <Checkbox checked={keepConnected} onToggle={toggleKeepConnected} dark>
                  Manter conectado
                </Checkbox>
              </View>
              <TouchableOpacity onPress={() => navigation.navigate(Routes.FORGOT_PASSWORD)}>
                <Text style={[styles.forgot, { color: accentText }]}>Esqueci minha senha</Text>
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.bottomBlock}>
            <TouchableOpacity
              style={[styles.btnPrimary, loading && styles.btnDisabled]}
              onPress={handleLogin}
              activeOpacity={0.85}
              disabled={loading}
            >
              <Text style={styles.btnPrimaryText}>{loading ? 'Entrando...' : 'Entrar'}</Text>
              {!loading && <Text style={styles.btnArrow}>→</Text>}
            </TouchableOpacity>

            {bioIcon && (
              <TouchableOpacity
                style={[styles.btnBio, bioLoading && styles.btnDisabled]}
                onPress={handleBiometricLogin}
                activeOpacity={0.85}
                disabled={bioLoading || loading}
                accessibilityRole="button"
              >
                {bioIcon === 'face'
                  ? <ScanFace size={20} color={accentText} />
                  : <Fingerprint size={20} color={accentText} />}
                <Text style={[styles.btnBioText, { color: accentText }]}>
                  {bioLoading ? 'Entrando...' : bioIcon === 'face' ? 'Entrar com reconhecimento facial' : 'Entrar com digital'}
                </Text>
              </TouchableOpacity>
            )}
            {bioMessage && <Text style={styles.bioMessage}>{bioMessage}</Text>}
            {bioAviso && !bioMessage && (
              <Text style={[styles.bioMessage, { color: accentText }]} accessibilityLiveRegion="polite">{bioAviso}</Text>
            )}
          </View>

        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}
