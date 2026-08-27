import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, TextInput, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import {
  Info, Ban, FileText, BarChart3, Car, Lock, Wallet, MessageSquare,
  ChevronRight, Check, Fingerprint, ShieldCheck, CheckCircle2, KeyRound,
} from 'lucide-react-native';
import { useTheme, ThemeColors, ThemeMode } from '@shared/theme';
import { ScreenBackground, ScreenHeader, LOGO_SAFE_TOP, SectionTitle, GradientHairline } from '@shared/components';
import ScreenModal from '@shared/components/Modal/Modal';
import { useAuth } from '@core/auth/AuthContext';
import { authService } from '@core/auth/auth.service';
import { biometrics } from '@core/security/biometrics';
import { accountDeletionService, AccountDeletionReason, AccountDeletionRequest } from './services/accountDeletion.service';
import { walletService } from '../wallet/wallet.service';
import { complaintsService } from '../complaints/services/complaints.service';

const CONSEQUENCES = [
  { icon: Ban, text: 'Encerramento do acesso ao aplicativo' },
  { icon: FileText, text: 'Arquivamento documental conforme exigências legais' },
  { icon: BarChart3, text: 'Preservação do histórico de corridas para auditoria' },
  { icon: Wallet, text: 'Perda de créditos e cashback disponíveis na carteira' },
  { icon: Lock, text: 'Encerramento da sessão em todos os dispositivos' },
];

const OPEN_COMPLAINT_STATUSES = new Set(['ABERTO', 'EM_ATENDIMENTO', 'AGUARDANDO_CLIENTE']);

const fmtCurrency = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

// Central "Excluir Conta" — mesmo padrão editorial/sem caixas do app
// motorista (mobile/src/modules/driver/account/DeleteAccountScreen.tsx).
// Não recria autenticação (reaproveita biometrics/authService.verifyPassword)
// nem o motor de solicitação (backend/src/lgpd — reaproveitado via
// accountDeletionService, espelhando o do motorista sobre o mesmo backend).
export default function DeleteAccountScreen() {
  const navigation = useNavigation<any>();
  const { colors, theme } = useTheme();
  const s = useMemo(() => createStyles(colors, theme), [colors, theme]);
  // Gold: fundo real (ver ScreenBackground) é claro/creme — texto na cor de
  // acento (dourado)/valor normal fica ilegível ali sem este cálculo local.
  const accentText = theme === 'gold' ? colors.authText : colors.turquoiseText;
  const textColor = theme === 'gold' ? colors.authText : colors.text;
  const { biometricEnabled, logout } = useAuth();

  const [loadingChecks, setLoadingChecks] = useState(true);
  const [activeRide, setActiveRide] = useState(false);
  const [walletBalance, setWalletBalance] = useState<number | null>(null);
  const [openComplaints, setOpenComplaints] = useState(0);

  const [reasons, setReasons] = useState<AccountDeletionReason[]>([]);
  const [reasonId, setReasonId] = useState<string | null>(null);
  const [reasonPickerOpen, setReasonPickerOpen] = useState(false);
  const [comments, setComments] = useState('');

  const [identityConfirmed, setIdentityConfirmed] = useState(false);
  const [passwordPromptOpen, setPasswordPromptOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [identityBusy, setIdentityBusy] = useState(false);
  const [identityError, setIdentityError] = useState<string | null>(null);

  const [acknowledged, setAcknowledged] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [result, setResult] = useState<AccountDeletionRequest | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    Promise.all([
      accountDeletionService.temCorridaEmAndamento().catch(() => false),
      walletService.getWallet().catch(() => null),
      complaintsService.list().catch(() => []),
      accountDeletionService.listReasons().catch(() => []),
    ]).then(([ride, wallet, complaints, reasonList]) => {
      setActiveRide(ride);
      setWalletBalance(wallet ? wallet.wallet.balance : null);
      setOpenComplaints(complaints.filter((c) => OPEN_COMPLAINT_STATUSES.has(c.status)).length);
      setReasons(reasonList);
    }).finally(() => setLoadingChecks(false));
  }, []);

  const selectedReason = reasons.find((r) => r.id === reasonId) ?? null;

  const canSubmit = !activeRide && !!reasonId && identityConfirmed && acknowledged && !submitting;

  const handleConfirmIdentity = async () => {
    setIdentityError(null);
    if (biometricEnabled) {
      setIdentityBusy(true);
      try {
        const ok = await biometrics.authenticate('Confirme sua identidade para continuar');
        if (ok) setIdentityConfirmed(true);
        else setIdentityError('Não foi possível confirmar sua identidade.');
      } finally {
        setIdentityBusy(false);
      }
    } else {
      setPassword('');
      setPasswordPromptOpen(true);
    }
  };

  const handleConfirmPassword = async () => {
    if (!password) return;
    setIdentityBusy(true);
    setIdentityError(null);
    try {
      const ok = await authService.verifyPassword(password);
      if (ok) {
        setIdentityConfirmed(true);
        setPasswordPromptOpen(false);
      } else {
        setIdentityError('Senha incorreta.');
      }
    } catch {
      setIdentityError('Não foi possível confirmar. Tente novamente.');
    } finally {
      setIdentityBusy(false);
    }
  };

  const handleSubmit = async () => {
    if (!canSubmit || !reasonId) return;
    setConfirmOpen(false);
    setSubmitting(true);
    setSubmitError(null);
    try {
      const data = await accountDeletionService.create(reasonId, comments || undefined);
      setResult(data);
    } catch (err: any) {
      setSubmitError(err?.response?.data?.message ?? 'Não foi possível registrar sua solicitação. Tente novamente.');
    } finally {
      setSubmitting(false);
    }
  };

  // Mesmo raciocínio do app motorista (BR-DEL-008): a sessão só é encerrada
  // de fato quando o passageiro sai da tela de sucesso — encerrar antes disso
  // o tiraria da tela antes de conseguir ler o protocolo.
  const handleFinish = async () => {
    setLoggingOut(true);
    try {
      await authService.logoutAllDevices();
    } catch {
      // mesmo se falhar, ainda vale encerrar localmente
    } finally {
      logout();
    }
  };

  if (result) {
    return (
      <ScreenBackground>
        <SafeAreaView style={s.container}>
          <View style={s.successWrap}>
            <View style={s.successIcon}><CheckCircle2 size={44} color={colors.turquoise} /></View>
            <Text style={s.successTitle}>Sua solicitação foi registrada com sucesso.</Text>
            <Text style={s.protocol}>Protocolo #{result.protocolo}</Text>
            <Text style={s.successBody}>
              Nossa equipe processará sua solicitação conforme as políticas da plataforma.
            </Text>
            <TouchableOpacity style={s.finishBtn} activeOpacity={0.85} onPress={handleFinish} disabled={loggingOut}>
              {loggingOut ? <ActivityIndicator color={colors.black} /> : <Text style={s.finishBtnText}>Entendi, sair</Text>}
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
          <ScreenHeader title="Excluir Conta" subtitle="Solicite o encerramento permanente da sua conta TechDriver." onBack={() => navigation.goBack()} />

          <View style={s.infoBlock}>
            <Info size={18} color={colors.authTextSecondary} />
            <Text style={s.infoText}>
              A exclusão da conta é uma ação permanente e poderá impactar seu acesso aos serviços da plataforma.
            </Text>
          </View>

          <GradientHairline />

          <SectionTitle icon={FileText} label="O que acontece após a exclusão" />
          <View>
            {CONSEQUENCES.map((item, i) => (
              <View key={item.text} style={[s.consequenceRow, i < CONSEQUENCES.length - 1 && s.consequenceBorder]}>
                <item.icon size={16} color={colors.turquoise} />
                <Text style={s.consequenceText}>{item.text}</Text>
              </View>
            ))}
          </View>

          <GradientHairline />

          <SectionTitle icon={BarChart3} label="Verificações Operacionais" />
          {loadingChecks ? (
            <ActivityIndicator color={colors.turquoise} style={{ marginVertical: 8 }} />
          ) : (
            <View style={{ gap: 12 }}>
              <View style={s.checkRow}>
                <Wallet size={15} color={colors.authTextSecondary} />
                <Text style={s.checkLabel}>Carteira disponível</Text>
                <Text style={s.checkValue}>{walletBalance !== null ? fmtCurrency(walletBalance) : '—'}</Text>
              </View>
              <View style={s.checkRow}>
                <Car size={15} color={colors.authTextSecondary} />
                <Text style={s.checkLabel}>Corridas em andamento</Text>
                <Text style={[s.checkValue, activeRide && { color: colors.warning }]}>{activeRide ? '1' : 'Nenhuma'}</Text>
              </View>
              <View style={s.checkRow}>
                <MessageSquare size={15} color={colors.authTextSecondary} />
                <Text style={s.checkLabel}>Chamados abertos</Text>
                <Text style={s.checkValue}>{openComplaints}</Text>
              </View>
            </View>
          )}

          {activeRide && (
            <View style={s.blockBanner}>
              <Text style={s.blockBannerText}>
                Você tem uma corrida em andamento. Aguarde ela finalizar antes de solicitar a exclusão da sua conta.
              </Text>
            </View>
          )}

          <GradientHairline />

          <SectionTitle icon={ChevronRight} label="Motivo da Solicitação" />
          <TouchableOpacity style={s.selectRow} activeOpacity={0.75} onPress={() => setReasonPickerOpen(true)} disabled={reasons.length === 0}>
            <Text style={[s.selectText, !selectedReason && { color: colors.authPlaceholder }]}>
              {selectedReason ? selectedReason.nome : 'Selecione um motivo'}
            </Text>
            <ChevronRight size={18} color={colors.authTextSecondary} />
          </TouchableOpacity>

          <Text style={[s.label, { marginTop: 22 }]}>Comentários adicionais</Text>
          <TextInput
            value={comments}
            onChangeText={setComments}
            placeholder="Deseja compartilhar mais detalhes?"
            placeholderTextColor={colors.authPlaceholder}
            multiline
            numberOfLines={4}
            style={s.textarea}
          />

          <GradientHairline />

          <SectionTitle icon={ShieldCheck} label="Confirmação de Segurança" />
          <Text style={s.confirmDesc}>Por segurança, confirme sua identidade antes de continuar.</Text>
          <TouchableOpacity
            style={[s.identityBtn, identityConfirmed && s.identityBtnDone]}
            activeOpacity={0.85}
            onPress={handleConfirmIdentity}
            disabled={identityBusy || identityConfirmed}
          >
            {identityBusy ? <ActivityIndicator color={colors.turquoise} /> : identityConfirmed ? (
              <>
                <Check size={16} color={colors.turquoise} />
                <Text style={[s.identityBtnText, { color: accentText }]}>Identidade confirmada</Text>
              </>
            ) : biometricEnabled ? (
              <>
                <Fingerprint size={16} color={colors.text} />
                <Text style={s.identityBtnText}>Confirmar com Biometria</Text>
              </>
            ) : (
              <>
                <KeyRound size={16} color={colors.text} />
                <Text style={s.identityBtnText}>Confirmar com Senha</Text>
              </>
            )}
          </TouchableOpacity>
          {identityError && <Text style={s.errorText}>{identityError}</Text>}

          <GradientHairline />

          <TouchableOpacity style={s.checkboxRow} activeOpacity={0.8} onPress={() => setAcknowledged((v) => !v)}>
            <View style={[s.checkbox, acknowledged && { backgroundColor: colors.turquoise, borderColor: colors.turquoise }]}>
              {acknowledged && <Check size={13} color={colors.black} />}
            </View>
            <Text style={s.checkboxText}>Estou ciente de que esta ação poderá ser irreversível.</Text>
          </TouchableOpacity>

          {submitError && <Text style={[s.errorText, { textAlign: 'center', marginTop: 14 }]}>{submitError}</Text>}

          <TouchableOpacity
            style={[s.submitBtn, !canSubmit && s.submitBtnDisabled]}
            activeOpacity={0.85}
            onPress={() => setConfirmOpen(true)}
            disabled={!canSubmit}
          >
            {submitting ? <ActivityIndicator color={colors.black} /> : <Text style={s.submitBtnText}>Solicitar Exclusão da Conta</Text>}
          </TouchableOpacity>

          <View style={{ height: 24 }} />
        </ScrollView>

        <ScreenModal
          visible={reasonPickerOpen}
          title="Motivo da Solicitação"
          onClose={() => setReasonPickerOpen(false)}
        >
          <View style={{ marginBottom: 4 }}>
            {reasons.map((r) => (
              <TouchableOpacity
                key={r.id}
                style={s.reasonOption}
                activeOpacity={0.75}
                onPress={() => { setReasonId(r.id); setReasonPickerOpen(false); }}
              >
                <Text style={s.reasonOptionText}>{r.nome}</Text>
                {r.id === reasonId && <Check size={16} color={colors.turquoise} />}
              </TouchableOpacity>
            ))}
          </View>
        </ScreenModal>

        <ScreenModal
          visible={passwordPromptOpen}
          title="Confirmação de Segurança"
          message="Digite sua senha atual para confirmar sua identidade."
          onClose={() => setPasswordPromptOpen(false)}
          onConfirm={handleConfirmPassword}
          confirmLabel="Confirmar"
          cancelLabel="Cancelar"
        >
          <TextInput
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            placeholder="Senha"
            placeholderTextColor={colors.authPlaceholder}
            editable={!identityBusy}
            style={[s.passwordInput, { borderColor: colors.authBorder, color: textColor, backgroundColor: colors.authBg }]}
          />
          {identityError && <Text style={s.errorText}>{identityError}</Text>}
          {identityBusy && <ActivityIndicator color={colors.turquoise} style={{ marginTop: 8 }} />}
        </ScreenModal>

        <ScreenModal
          visible={confirmOpen}
          title="Confirmar Solicitação"
          message="Deseja realmente solicitar a exclusão da sua conta?"
          onClose={() => setConfirmOpen(false)}
          onConfirm={handleSubmit}
          confirmLabel="Confirmar"
          cancelLabel="Cancelar"
        />
      </SafeAreaView>
    </ScreenBackground>
  );
}

function createStyles(c: ThemeColors, theme: ThemeMode) {
  const textColor = theme === 'gold' ? c.authText : c.text;
  const accentText = theme === 'gold' ? c.authText : c.turquoiseText;
  return StyleSheet.create({
    container: { flex: 1 },
    scroll: { paddingHorizontal: 20, paddingTop: LOGO_SAFE_TOP + 28, paddingBottom: 16 },

    infoBlock: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
    infoText: { flex: 1, fontSize: 13, color: c.authTextSecondary, lineHeight: 19 },

    consequenceRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
    consequenceBorder: { borderBottomWidth: 1, borderBottomColor: c.authBorder },
    consequenceText: { flex: 1, fontSize: 13.5, color: textColor, fontWeight: '600' },

    checkRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    checkLabel: { flex: 1, fontSize: 13, color: c.authTextSecondary },
    checkValue: { fontSize: 13.5, fontWeight: '700', color: textColor },

    blockBanner: { marginTop: 16, borderRadius: 12, borderWidth: 1, borderColor: c.warning + '40', backgroundColor: c.warning + '12', padding: 14 },
    blockBannerText: { fontSize: 12.5, color: c.warning, lineHeight: 18 },

    selectRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: c.authBorder, paddingVertical: 14 },
    selectText: { fontSize: 14.5, color: textColor, fontWeight: '600' },

    label: { fontSize: 11, fontWeight: '700', color: c.authTextSecondary, textTransform: 'uppercase', letterSpacing: 0.6, marginBottom: 10 },
    textarea: {
      fontSize: 14, color: textColor, minHeight: 90, textAlignVertical: 'top',
      borderBottomWidth: 1, borderBottomColor: c.authBorder, paddingVertical: 8,
    },

    confirmDesc: { fontSize: 12.5, color: c.authTextSecondary, lineHeight: 18, marginBottom: 14 },
    identityBtn: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9,
      borderWidth: 1, borderColor: c.authBorder, borderRadius: 14, paddingVertical: 14,
    },
    identityBtnDone: { borderColor: c.turquoise },
    identityBtnText: { fontSize: 14, fontWeight: '700', color: textColor },
    errorText: { fontSize: 12, color: c.error, marginTop: 8 },

    checkboxRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginTop: 6 },
    checkbox: { width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, borderColor: c.authBorder, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
    checkboxText: { flex: 1, fontSize: 13, color: textColor, lineHeight: 19 },

    submitBtn: {
      marginTop: 26, backgroundColor: c.turquoise, borderRadius: 14, paddingVertical: 16, alignItems: 'center',
      shadowColor: c.turquoiseDark, shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.22, shadowRadius: 10, elevation: 3,
    },
    submitBtnDisabled: { opacity: 0.35 },
    submitBtnText: { fontSize: 15, fontWeight: '700', color: c.black },

    reasonOption: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: c.authBorder },
    reasonOptionText: { fontSize: 14.5, color: textColor, fontWeight: '600' },

    passwordInput: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 14, marginBottom: 4 },

    successWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 },
    successIcon: { width: 82, height: 82, borderRadius: 41, backgroundColor: c.turquoise + '1A', alignItems: 'center', justifyContent: 'center', marginBottom: 22 },
    successTitle: { fontSize: 18, fontWeight: '800', color: textColor, textAlign: 'center', lineHeight: 25 },
    protocol: { fontSize: 15, fontWeight: '700', color: accentText, marginTop: 14 },
    successBody: { fontSize: 13, color: c.authTextSecondary, textAlign: 'center', marginTop: 14, lineHeight: 19 },
    finishBtn: { marginTop: 30, backgroundColor: c.turquoise, borderRadius: 14, paddingVertical: 15, paddingHorizontal: 32 },
    finishBtnText: { fontSize: 14.5, fontWeight: '700', color: c.black },
  });
}
