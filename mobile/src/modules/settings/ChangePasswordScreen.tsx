import React, { useMemo, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { Eye, EyeOff, CheckCircle2 } from 'lucide-react-native';
import { useTheme, ThemeColors, ThemeMode } from '@shared/theme';
import { ScreenBackground, ScreenHeader, LOGO_SAFE_TOP } from '@shared/components';
import { PasswordStrengthMeter } from '@shared/components/PasswordStrengthMeter';
import { useAuth } from '@core/auth/AuthContext';
import { authService } from '@core/auth/auth.service';

// Regra REAL do backend (ChangePasswordDto — 8+ caracteres, maiúscula,
// minúscula, número, símbolo). O PasswordStrengthMeter exibido abaixo pede
// 12+ (régua do wizard de cadastro) como orientação visual mais rigorosa,
// mas quem decide se o botão habilita é sempre esta regra, a que o backend
// de fato aceita — nunca as duas divergindo silenciosamente.
const STRONG_PASSWORD = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&]).{8,}$/;

export default function ChangePasswordScreen() {
  const navigation = useNavigation<any>();
  const { colors, theme } = useTheme();
  const s = useMemo(() => createStyles(colors, theme), [colors, theme]);
  const textColor = theme === 'gold' ? colors.authText : colors.text;
  const { setBiometricEnabledLocal, refreshUser } = useAuth();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const passwordsMatch = confirmPassword.length > 0 && newPassword === confirmPassword;
  const canSubmit = currentPassword.length > 0 && STRONG_PASSWORD.test(newPassword) && passwordsMatch && !busy;

  const handleSubmit = async () => {
    if (!canSubmit) return;
    setBusy(true);
    setError(null);
    try {
      await authService.changePassword({ currentPassword, newPassword, confirmPassword });
      // BR-BIO-005: o backend já desativa a biometria ao trocar a senha —
      // reflete isso na hora na UI, sem esperar um refetch.
      setBiometricEnabledLocal(false);
      await refreshUser().catch(() => {});
      setDone(true);
    } catch (err: any) {
      setError(err?.response?.data?.message ?? 'Não foi possível alterar sua senha. Tente novamente.');
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <ScreenBackground>
        <SafeAreaView style={s.container}>
          <View style={s.doneWrap}>
            <View style={s.doneIcon}><CheckCircle2 size={40} color={colors.turquoise} /></View>
            <Text style={s.doneTitle}>Senha alterada com sucesso</Text>
            <Text style={s.doneSubtitle}>Por segurança, o login com biometria foi desativado neste aparelho — você pode reativá-lo na tela de Segurança.</Text>
            <TouchableOpacity style={s.doneBtn} activeOpacity={0.85} onPress={() => navigation.goBack()}>
              <Text style={s.doneBtnText}>Voltar para Segurança</Text>
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </ScreenBackground>
    );
  }

  return (
    <ScreenBackground>
      <SafeAreaView style={s.container}>
        <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          <ScreenHeader title="Alterar Senha" subtitle="Confirme sua senha atual e defina uma nova." onBack={() => navigation.goBack()} />

          <Text style={s.label}>Senha Atual</Text>
          <View style={s.inputWrap}>
            <TextInput
              value={currentPassword}
              onChangeText={setCurrentPassword}
              secureTextEntry={!showCurrent}
              placeholder="Digite sua senha atual"
              placeholderTextColor={colors.authPlaceholder}
              style={[s.input, { color: textColor }]}
              editable={!busy}
            />
            <TouchableOpacity onPress={() => setShowCurrent((v) => !v)} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
              {showCurrent ? <EyeOff size={18} color={colors.authTextSecondary} /> : <Eye size={18} color={colors.authTextSecondary} />}
            </TouchableOpacity>
          </View>

          <Text style={[s.label, { marginTop: 20 }]}>Nova Senha</Text>
          <View style={s.inputWrap}>
            <TextInput
              value={newPassword}
              onChangeText={setNewPassword}
              secureTextEntry={!showNew}
              placeholder="Digite a nova senha"
              placeholderTextColor={colors.authPlaceholder}
              style={[s.input, { color: textColor }]}
              editable={!busy}
            />
            <TouchableOpacity onPress={() => setShowNew((v) => !v)} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
              {showNew ? <EyeOff size={18} color={colors.authTextSecondary} /> : <Eye size={18} color={colors.authTextSecondary} />}
            </TouchableOpacity>
          </View>
          <View style={{ marginTop: 10 }}>
            <PasswordStrengthMeter password={newPassword} />
          </View>

          <Text style={[s.label, { marginTop: 20 }]}>Confirmar Nova Senha</Text>
          <View style={[s.inputWrap, confirmPassword.length > 0 && !passwordsMatch && { borderColor: colors.error }]}>
            <TextInput
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              secureTextEntry={!showNew}
              placeholder="Repita a nova senha"
              placeholderTextColor={colors.authPlaceholder}
              style={[s.input, { color: textColor }]}
              editable={!busy}
            />
          </View>
          {confirmPassword.length > 0 && !passwordsMatch && <Text style={s.mismatch}>As senhas não coincidem.</Text>}

          {error && <Text style={s.error}>{error}</Text>}

          <TouchableOpacity style={[s.submitBtn, !canSubmit && s.submitBtnDisabled]} activeOpacity={0.85} onPress={handleSubmit} disabled={!canSubmit}>
            {busy ? <ActivityIndicator color={colors.black} /> : <Text style={s.submitBtnText}>Salvar Nova Senha</Text>}
          </TouchableOpacity>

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

    label: { fontSize: 11, fontWeight: '700', color: c.authTextSecondary, textTransform: 'uppercase', letterSpacing: 0.6, marginBottom: 8 },
    inputWrap: {
      flexDirection: 'row', alignItems: 'center', gap: 10,
      borderWidth: 1, borderColor: c.authBorder, borderRadius: 14,
      paddingHorizontal: 14, paddingVertical: 12, backgroundColor: c.authBg,
    },
    input: { flex: 1, fontSize: 14.5 },
    mismatch: { fontSize: 12, color: c.error, marginTop: 6 },
    error: { fontSize: 12.5, color: c.error, marginTop: 16, textAlign: 'center' },

    submitBtn: {
      marginTop: 28, backgroundColor: c.turquoise, borderRadius: 14, paddingVertical: 15, alignItems: 'center',
      shadowColor: c.turquoiseDark, shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.22, shadowRadius: 10, elevation: 3,
    },
    submitBtnDisabled: { opacity: 0.4 },
    submitBtnText: { fontSize: 15, fontWeight: '700', color: c.black },

    doneWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 },
    doneIcon: { width: 76, height: 76, borderRadius: 38, backgroundColor: c.turquoise + '1A', alignItems: 'center', justifyContent: 'center', marginBottom: 20 },
    doneTitle: { fontSize: 19, fontWeight: '800', color: textColor, textAlign: 'center' },
    doneSubtitle: { fontSize: 13, color: c.authTextSecondary, textAlign: 'center', marginTop: 10, lineHeight: 19 },
    doneBtn: { marginTop: 28, backgroundColor: c.turquoise, borderRadius: 14, paddingVertical: 14, paddingHorizontal: 28 },
    doneBtnText: { fontSize: 14, fontWeight: '700', color: c.black },
  });
}
