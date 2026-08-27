import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, Switch, ActivityIndicator, Alert, Linking, TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import {
  ShieldCheck, Fingerprint, Smartphone, Clock, KeyRound, Laptop2, History as HistoryIcon,
  ChevronRight, LogOut, RotateCcw, Lock, Share2, Settings2, FileText, Check, X,
} from 'lucide-react-native';
import { useTheme, ThemeColors, ThemeMode } from '@shared/theme';
import { ScreenBackground, ScreenHeader, LOGO_SAFE_TOP, SectionTitle, GradientHairline } from '@shared/components';
import ScreenModal from '@shared/components/Modal/Modal';
import { useAuth } from '@core/auth/AuthContext';
import { authService, AccessHistoryEvent, ConnectedDevice } from '@core/auth/auth.service';
import { biometrics } from '@core/security/biometrics';
import BiometricScanScreen from '@modules/auth/biometric/BiometricScanScreen';
import { device } from '@core/security/device';
import { secureStorage } from '@core/storage/secureStore';
import { createAboutService, AboutPolicy } from '@modules/shared/about/about.service';
import { Routes } from '@navigation/routes';
import { USER_ROLE } from '@core/config/constants';

const AUTO_LOCK_OPTIONS: { minutes: number; label: string }[] = [
  { minutes: 0, label: 'Nunca' },
  { minutes: 1, label: '1 minuto' },
  { minutes: 5, label: '5 minutos' },
  { minutes: 15, label: '15 minutos' },
  { minutes: 30, label: '30 minutos' },
];

const ACTION_LABELS: Record<string, string> = {
  LOGIN_SUCCESS: 'Login realizado',
  LOGIN_FAILED: 'Tentativa de login falhou',
  LOGOUT: 'Sessão encerrada',
  MFA_SUCCESS: 'Verificação em duas etapas confirmada',
  MFA_FAILED: 'Código de verificação incorreto',
  PASSWORD_CHANGED: 'Senha alterada',
  PASSWORD_RESET: 'Senha redefinida',
  BIOMETRIC_ENABLED: 'Biometria ativada',
  BIOMETRIC_DISABLED: 'Biometria desativada',
  BIOMETRIC_LOGIN_SUCCESS: 'Login por biometria',
  BIOMETRIC_LOGIN_FAILED: 'Tentativa de login por biometria falhou',
  BIOMETRIC_DEVICE_MISMATCH: 'Login por biometria bloqueado (novo aparelho)',
};

function actionLabel(action: string): string {
  return ACTION_LABELS[action] ?? action;
}

function relativeTime(iso: string): string {
  const min = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (min < 1) return 'agora mesmo';
  if (min < 60) return `há ${min} ${min === 1 ? 'minuto' : 'minutos'}`;
  const h = Math.round(min / 60);
  if (h < 24) return `há ${h} ${h === 1 ? 'hora' : 'horas'}`;
  const d = Math.round(h / 24);
  return `há ${d} ${d === 1 ? 'dia' : 'dias'}`;
}

function formatDateTime(iso: string): string {
  const d = new Date(iso);
  return `${d.toLocaleDateString('pt-BR')} às ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
}

// Central de Segurança — reconstruída do zero (BR-SEC-*). NÃO recria nada do
// que já existia: biometria (biometrics/device/authService), MFA/TOTP
// (mfa.setup/verify-setup/disable), troca de senha (auth/change-password) e
// histórico (siem_events) já eram reais — esta tela só os administra numa
// interface premium, cardless (mesmo padrão de AparenciaScreen: tipografia +
// linhas em gradiente, sem `Card`).
export default function SegurancaScreen() {
  const navigation = useNavigation<any>();
  const { colors, theme } = useTheme();
  const s = useMemo(() => createStyles(colors, theme), [colors, theme]);
  // Gold: fundo real é claro/creme — texto dourado fica ilegível ali.
  const accentText = theme === 'gold' ? colors.authText : colors.turquoise;
  const textColor = theme === 'gold' ? colors.authText : colors.text;
  const {
    user, biometricEnabled, setBiometricEnabledLocal, refreshUser, logout,
  } = useAuth();

  const [busyBio, setBusyBio] = useState(false);
  const [scanVisible, setScanVisible] = useState(false);
  const [rememberMe, setRememberMeState] = useState(true);
  const [autoLockMinutes, setAutoLockMinutesState] = useState(0);

  const [devices, setDevices] = useState<ConnectedDevice[] | null>(null);
  const [history, setHistory] = useState<AccessHistoryEvent[] | null>(null);
  const [policies, setPolicies] = useState<AboutPolicy[]>([]);
  const isDriver = user?.role === USER_ROLE.DRIVER;
  const aboutService = useMemo(() => createAboutService(isDriver ? 'motoristas' : 'passengers'), [isDriver]);
  const aboutPolicyRoute = isDriver ? Routes.DRIVER_ABOUT_POLICY : Routes.PASSENGER_ABOUT_POLICY;

  const [confirmLogoutAll, setConfirmLogoutAll] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [mfaDisablePassword, setMfaDisablePassword] = useState<string | null>(null);
  const [mfaBusy, setMfaBusy] = useState(false);
  const [mfaError, setMfaError] = useState<string | null>(null);

  useEffect(() => {
    refreshUser().catch(() => {});
    secureStorage.getRememberMe().then(setRememberMeState).catch(() => {});
    secureStorage.getAutoLockMinutes().then(setAutoLockMinutesState).catch(() => {});
    authService.getMyDevices().then(setDevices).catch(() => setDevices([]));
    authService.getMyAccessHistory(1, 15).then((r) => setHistory(r.data)).catch(() => setHistory([]));
    // Conteúdo de políticas (LGPD/Privacidade) — mesmo motor institucional de
    // "Sobre o TechDriver" (@modules/shared/about), compartilhado entre
    // motorista e passageiro.
    aboutService.load().then((data) => {
      const priv = data.politicas.filter((p) => /privacidade|lgpd/i.test(p.tipo));
      setPolicies(priv);
    }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aboutService]);

  // ── Biometria (BR-SEC-001/002/003/004) — lógica idêntica à implementação
  // já existente, só realocada pra esta tela. Não recria, não altera fluxo.
  // A confirmação da digital/rosto em si agora acontece dentro de
  // BiometricScanScreen (tela cheia, "bank-style") em vez de um
  // authenticateAsync() seco — este handler só decide abrir/fechar a tela e
  // falar com o backend depois que ela confirma sucesso.
  const handleToggleBiometric = async (next: boolean) => {
    if (busyBio) return;
    if (next) {
      const available = await biometrics.isAvailable();
      if (!available) {
        Alert.alert('Biometria não disponível', 'Nenhuma biometria foi encontrada neste aparelho. Configure Face ID/Touch ID/Digital nas configurações do sistema antes de ativar.');
        return;
      }
      setScanVisible(true);
      return;
    }
    setBusyBio(true);
    try {
      await authService.disableBiometric();
      setBiometricEnabledLocal(false);
      authService.getMyDevices().then(setDevices).catch(() => {});
    } catch {
      Alert.alert('Não foi possível concluir', 'Tente novamente em instantes.');
    } finally {
      setBusyBio(false);
    }
  };

  const handleScanSuccess = async () => {
    setScanVisible(false);
    setBusyBio(true);
    try {
      const deviceId = await device.getOrCreateDeviceId();
      const info = device.getInfo();
      await authService.enableBiometric(deviceId, [info.brand, info.modelName].filter(Boolean).join(' ') || undefined, info.osName ? `${info.osName} ${info.osVersion ?? ''}`.trim() : undefined);
      setBiometricEnabledLocal(true);
      await secureStorage.setBiometricPromptSeen();
      authService.getMyDevices().then(setDevices).catch(() => {});
      Alert.alert('Biometria ativada', 'Login biométrico ativado com sucesso neste aparelho.');
    } catch {
      Alert.alert('Não foi possível concluir', 'Tente novamente em instantes.');
    } finally {
      setBusyBio(false);
    }
  };

  const handleToggleRememberMe = (next: boolean) => {
    setRememberMeState(next);
    secureStorage.setRememberMe(next).catch(() => {});
  };

  const handleSelectAutoLock = (minutes: number) => {
    setAutoLockMinutesState(minutes);
    secureStorage.setAutoLockMinutes(minutes).catch(() => {});
  };

  // ── Verificação em Duas Etapas (MFA/TOTP já existente — só integra) ──────
  const handleToggleMfa = async (next: boolean) => {
    if (next) {
      navigation.navigate(Routes.TWO_FACTOR_SETUP);
    } else {
      setMfaDisablePassword('');
      setMfaError(null);
    }
  };

  const confirmMfaDisable = async () => {
    if (!mfaDisablePassword) return;
    setMfaBusy(true);
    setMfaError(null);
    try {
      await authService.mfaDisable(mfaDisablePassword);
      await refreshUser();
      setMfaDisablePassword(null);
    } catch (err: any) {
      setMfaError(err?.response?.data?.message ?? 'Não foi possível desativar. Verifique sua senha.');
    } finally {
      setMfaBusy(false);
    }
  };

  const handleLogoutAll = async () => {
    setConfirmLogoutAll(false);
    try {
      await authService.logoutAllDevices();
    } catch {
      // mesmo se a chamada falhar, ainda vale encerrar localmente
    } finally {
      logout();
    }
  };

  const handleReset = () => {
    setConfirmReset(false);
    handleSelectAutoLock(0);
    handleToggleRememberMe(true);
  };

  const openAppSettings = useCallback(() => {
    Linking.openSettings().catch(() => {
      Alert.alert('Não foi possível abrir', 'Acesse as configurações do sistema manualmente.');
    });
  }, []);

  // ── Relatório de Segurança (BR-SEC-013 — calculado, nunca fixo) ──────────
  const indicators = [
    { label: 'Biometria ativa', ok: biometricEnabled },
    { label: 'Dupla autenticação ativa', ok: !!user?.mfaEnabled },
    { label: 'Dispositivo confiável', ok: !!user?.lastDeviceId },
    { label: 'Bloqueio automático configurado', ok: autoLockMinutes > 0 },
  ];
  const score = indicators.filter((i) => i.ok).length;
  const level = score >= 4 ? 'Excelente' : score >= 2 ? 'Bom' : 'Básico';
  const levelColor = score >= 4 ? colors.success : score >= 2 ? colors.turquoise : colors.warning;

  return (
    <ScreenBackground>
      <SafeAreaView style={s.container}>
        <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
          <ScreenHeader title="Segurança" subtitle="Gerencie a proteção da sua conta e seus acessos." onBack={() => navigation.goBack()} />

          {/* ── Relatório de Segurança ──────────────────────────────────── */}
          <View style={s.hero}>
            <Text style={s.heroEyebrow}>Nível de Segurança</Text>
            <Text style={[s.heroLevel, { color: levelColor }]}>{level}</Text>
            <View style={s.indicatorsWrap}>
              {indicators.map((ind) => (
                <View key={ind.label} style={s.indicatorRow}>
                  <View style={[s.indicatorIcon, { backgroundColor: (ind.ok ? colors.success : colors.authTextSecondary) + '20' }]}>
                    {ind.ok ? <Check size={12} color={colors.success} /> : <X size={12} color={colors.authTextSecondary} />}
                  </View>
                  <Text style={[s.indicatorLabel, !ind.ok && { color: colors.authTextSecondary }]}>{ind.label}</Text>
                </View>
              ))}
            </View>
          </View>

          <GradientHairline />

          {/* ── Proteção de Acesso ──────────────────────────────────────── */}
          <SectionTitle icon={ShieldCheck} label="Proteção de Acesso" />

          <SettingsRow
            icon={Fingerprint}
            title="Login com Biometria"
            description="Utilize sua impressão digital ou reconhecimento facial para acessar o aplicativo."
            colors={colors} textColor={textColor}
          >
            <Switch
              value={biometricEnabled}
              onValueChange={handleToggleBiometric}
              disabled={busyBio}
              trackColor={{ true: colors.turquoise, false: colors.border }}
              thumbColor={colors.background}
            />
          </SettingsRow>

          <View style={{ height: 18 }} />

          <SettingsRow icon={Smartphone} title="Permanecer Conectado" description="Manter sua sessão ativa neste dispositivo." colors={colors} textColor={textColor}>
            <Switch
              value={rememberMe}
              onValueChange={handleToggleRememberMe}
              trackColor={{ true: colors.turquoise, false: colors.border }}
              thumbColor={colors.background}
            />
          </SettingsRow>

          <View style={{ height: 18 }} />

          <SettingsRow icon={Clock} title="Bloqueio Automático" description="Solicitar autenticação após período de inatividade." colors={colors} textColor={textColor} />
          <View style={s.chipsRow}>
            {AUTO_LOCK_OPTIONS.map((opt) => {
              const active = opt.minutes === autoLockMinutes;
              return (
                <TouchableOpacity
                  key={opt.minutes}
                  style={[s.chip, active && { backgroundColor: colors.turquoise, borderColor: colors.turquoise }]}
                  activeOpacity={0.8}
                  onPress={() => handleSelectAutoLock(opt.minutes)}
                >
                  <Text style={[s.chipText, active && { color: colors.black }]}>{opt.label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <GradientHairline />

          {/* ── Alteração de Senha ──────────────────────────────────────── */}
          <SectionTitle icon={KeyRound} label="Alteração de Senha" />
          <NavRow
            icon={KeyRound}
            title="Alterar Senha"
            description="Exige sua senha atual e valida a nova em tempo real."
            colors={colors} textColor={textColor}
            onPress={() => navigation.navigate(Routes.CHANGE_PASSWORD)}
          />

          <GradientHairline />

          {/* ── Verificação em Duas Etapas ──────────────────────────────── */}
          <SectionTitle icon={ShieldCheck} label="Verificação em Duas Etapas" />
          <SettingsRow
            icon={ShieldCheck}
            title="Verificação em Duas Etapas"
            description="Adicione uma camada extra de proteção usando um aplicativo autenticador (TOTP)."
            colors={colors} textColor={textColor}
          >
            <Switch
              value={!!user?.mfaEnabled}
              onValueChange={handleToggleMfa}
              trackColor={{ true: colors.turquoise, false: colors.border }}
              thumbColor={colors.background}
            />
          </SettingsRow>

          <GradientHairline />

          {/* ── Dispositivos Conectados ─────────────────────────────────── */}
          <SectionTitle icon={Laptop2} label="Dispositivos Conectados" />
          {devices === null ? (
            <ActivityIndicator color={colors.turquoise} style={{ marginVertical: 10 }} />
          ) : devices.length === 0 ? (
            <Text style={s.emptyText}>Nenhum dispositivo com login biométrico registrado ainda.</Text>
          ) : (
            <View style={{ gap: 14 }}>
              {devices.map((d) => (
                <View key={d.deviceId} style={s.deviceRow}>
                  <View style={s.deviceIconWrap}><Laptop2 size={16} color={colors.turquoise} /></View>
                  <View style={{ flex: 1, marginLeft: 12 }}>
                    <Text style={s.deviceModel}>{d.deviceModel ?? 'Aparelho'}</Text>
                    <Text style={s.deviceMeta}>{[d.platform, d.isCurrentBiometricDevice ? 'Ativo agora' : `Último acesso ${relativeTime(d.lastAccessAt)}`].filter(Boolean).join(' · ')}</Text>
                  </View>
                  {d.isCurrentBiometricDevice && <View style={s.currentBadge}><Text style={[s.currentBadgeText, { color: accentText }]}>Este aparelho</Text></View>}
                </View>
              ))}
            </View>
          )}

          <GradientHairline />

          {/* ── Histórico de Acessos ────────────────────────────────────── */}
          <SectionTitle icon={HistoryIcon} label="Histórico de Acessos" />
          {history === null ? (
            <ActivityIndicator color={colors.turquoise} style={{ marginVertical: 10 }} />
          ) : history.length === 0 ? (
            <Text style={s.emptyText}>Nenhum acesso registrado ainda.</Text>
          ) : (
            <View>
              {history.map((ev, i) => (
                <View key={ev.id} style={s.timelineRow}>
                  <View style={s.timelineRail}>
                    <View style={s.timelineDot} />
                    {i < history.length - 1 && <View style={s.timelineLine} />}
                  </View>
                  <View style={{ flex: 1, paddingBottom: 16 }}>
                    <Text style={s.timelineAction}>{actionLabel(ev.action)}</Text>
                    <Text style={s.timelineMeta}>{formatDateTime(ev.createdAt)}{ev.ip ? ` · ${ev.ip}` : ''}</Text>
                  </View>
                </View>
              ))}
            </View>
          )}

          <GradientHairline />

          {/* ── Central de Privacidade ──────────────────────────────────── */}
          <SectionTitle icon={Lock} label="Central de Privacidade" />
          <NavRow icon={Share2} title="Dados Compartilhados" description="Veja o que é compartilhado com parceiros e prestadores." colors={colors} textColor={textColor} onPress={openAppSettings} />
          <View style={{ height: 14 }} />
          <NavRow icon={Settings2} title="Permissões do Aplicativo" description="Câmera, localização e notificações concedidas ao app." colors={colors} textColor={textColor} onPress={openAppSettings} />
          {policies.map((p) => (
            <React.Fragment key={p.id}>
              <View style={{ height: 14 }} />
              <NavRow
                icon={FileText}
                title={p.tipo}
                description={p.versao ? `Versão ${p.versao}` : 'Conteúdo oficial da TechDriver'}
                colors={colors} textColor={textColor}
                onPress={() => navigation.navigate(aboutPolicyRoute, { id: p.id, titulo: p.tipo })}
              />
            </React.Fragment>
          ))}

          <GradientHairline />

          {/* ── Ações de Segurança ──────────────────────────────────────── */}
          <SectionTitle icon={ShieldCheck} label="Ações de Segurança" />
          <TouchableOpacity style={s.actionBtn} activeOpacity={0.8} onPress={() => logout()}>
            <LogOut size={16} color={colors.text} />
            <Text style={s.actionBtnText}>Sair deste dispositivo</Text>
          </TouchableOpacity>
          <View style={{ height: 12 }} />
          <TouchableOpacity style={[s.actionBtn, s.actionBtnDanger]} activeOpacity={0.8} onPress={() => setConfirmLogoutAll(true)}>
            <LogOut size={16} color={colors.error} />
            <Text style={[s.actionBtnText, { color: colors.error }]}>Encerrar todas as sessões</Text>
          </TouchableOpacity>
          <View style={{ height: 12 }} />
          <TouchableOpacity style={s.actionBtn} activeOpacity={0.8} onPress={() => setConfirmReset(true)}>
            <RotateCcw size={16} color={colors.text} />
            <Text style={s.actionBtnText}>Redefinir Configurações de Segurança</Text>
          </TouchableOpacity>

          <View style={{ height: 24 }} />
        </ScrollView>

        <BiometricScanScreen
          visible={scanVisible}
          onSuccess={handleScanSuccess}
          onCancel={() => setScanVisible(false)}
        />

        <ScreenModal
          visible={confirmLogoutAll}
          title="Encerrar todas as sessões"
          message="Isso vai desconectar todos os dispositivos, incluindo este. Você precisará entrar novamente."
          onClose={() => setConfirmLogoutAll(false)}
          onConfirm={handleLogoutAll}
          confirmLabel="Encerrar Todas"
          cancelLabel="Cancelar"
        />

        <ScreenModal
          visible={confirmReset}
          title="Redefinir Configurações de Segurança"
          message="Isso volta 'Permanecer Conectado' e 'Bloqueio Automático' para o padrão. Biometria e verificação em duas etapas não são alteradas."
          onClose={() => setConfirmReset(false)}
          onConfirm={handleReset}
          confirmLabel="Redefinir"
          cancelLabel="Cancelar"
        />

        <ScreenModal
          visible={mfaDisablePassword !== null}
          title="Desativar verificação em duas etapas"
          message="Confirme sua senha atual para desativar."
          onClose={() => setMfaDisablePassword(null)}
          onConfirm={confirmMfaDisable}
          confirmLabel="Desativar"
          cancelLabel="Cancelar"
        >
          <PasswordConfirmField
            value={mfaDisablePassword ?? ''}
            onChange={setMfaDisablePassword}
            error={mfaError}
            busy={mfaBusy}
            colors={colors} textColor={textColor}
          />
        </ScreenModal>
      </SafeAreaView>
    </ScreenBackground>
  );
}

function SettingsRow({ icon: Icon, title, description, colors, children, textColor }: {
  icon: React.ComponentType<{ size: number; color: string }>; title: string; description: string; colors: ThemeColors; children?: React.ReactNode; textColor?: string;
}) {
  const s = rowStyles;
  return (
    <View style={s.row}>
      <View style={[s.iconWrap, { backgroundColor: colors.turquoise + '1A' }]}>
        <Icon size={17} color={colors.turquoise} />
      </View>
      <View style={{ flex: 1, marginLeft: 13, marginRight: children ? 12 : 0 }}>
        <Text style={[s.title, { color: textColor ?? colors.text }]}>{title}</Text>
        <Text style={[s.description, { color: colors.authTextSecondary }]}>{description}</Text>
      </View>
      {children}
    </View>
  );
}

function NavRow({ icon: Icon, title, description, colors, onPress, textColor }: {
  icon: React.ComponentType<{ size: number; color: string }>; title: string; description: string; colors: ThemeColors; onPress: () => void; textColor?: string;
}) {
  return (
    <TouchableOpacity activeOpacity={0.75} onPress={onPress}>
      <SettingsRow icon={Icon} title={title} description={description} colors={colors} textColor={textColor}>
        <ChevronRight size={18} color={colors.authTextSecondary} />
      </SettingsRow>
    </TouchableOpacity>
  );
}

const rowStyles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  iconWrap: { width: 38, height: 38, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 14, fontWeight: '700' },
  description: { fontSize: 12, marginTop: 3, lineHeight: 16 },
});

// Campo de senha usado dentro do modal de confirmação de desativação de MFA
// — evita criar uma tela inteira só pra isto (BR-SEC-005: exige senha atual).
function PasswordConfirmField({ value, onChange, error, busy, colors, textColor }: {
  value: string; onChange: (v: string) => void; error: string | null; busy: boolean; colors: ThemeColors; textColor?: string;
}) {
  const s = pwFieldStyles;
  return (
    <View style={{ marginBottom: 4 }}>
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder="Senha atual"
        placeholderTextColor={colors.authPlaceholder}
        secureTextEntry
        editable={!busy}
        style={[pwFieldStyles.input, { borderColor: colors.authBorder, color: textColor ?? colors.text, backgroundColor: colors.authBg }]}
      />
      {error && <Text style={[s.error, { color: colors.error }]}>{error}</Text>}
      {busy && <ActivityIndicator color={colors.turquoise} style={{ marginTop: 8 }} />}
    </View>
  );
}

const pwFieldStyles = StyleSheet.create({
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 14 },
  error: { fontSize: 12, marginTop: 6 },
});

function createStyles(c: ThemeColors, theme: ThemeMode) {
  const textColor = theme === 'gold' ? c.authText : c.text;
  return StyleSheet.create({
    container: { flex: 1 },
    scroll: { paddingHorizontal: 20, paddingTop: LOGO_SAFE_TOP + 28, paddingBottom: 16 },

    hero: { alignItems: 'center' },
    heroEyebrow: { fontSize: 10.5, fontWeight: '800', color: c.authTextSecondary, textTransform: 'uppercase', letterSpacing: 1.4 },
    heroLevel: { fontSize: 30, fontWeight: '800', marginTop: 8, letterSpacing: -0.6 },
    indicatorsWrap: { marginTop: 18, width: '100%', gap: 10 },
    indicatorRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    indicatorIcon: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
    indicatorLabel: { fontSize: 13, fontWeight: '600', color: textColor },

    chipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
    chip: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 999, borderWidth: 1, borderColor: c.authBorder, backgroundColor: c.authSurface + 'A0' },
    chipText: { fontSize: 12, fontWeight: '700', color: c.authTextSecondary },

    emptyText: { fontSize: 12.5, color: c.authTextSecondary, fontStyle: 'italic' },

    deviceRow: { flexDirection: 'row', alignItems: 'center' },
    deviceIconWrap: { width: 36, height: 36, borderRadius: 12, backgroundColor: c.turquoise + '1A', alignItems: 'center', justifyContent: 'center' },
    deviceModel: { fontSize: 13.5, fontWeight: '700', color: textColor },
    deviceMeta: { fontSize: 11.5, color: c.authTextSecondary, marginTop: 2 },
    currentBadge: { backgroundColor: c.turquoise + '22', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 4 },
    currentBadgeText: { fontSize: 9.5, fontWeight: '700', color: c.turquoiseText, textTransform: 'uppercase' },

    timelineRow: { flexDirection: 'row' },
    timelineRail: { width: 16, alignItems: 'center' },
    timelineDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: c.turquoise, marginTop: 4 },
    timelineLine: { width: 1.5, flex: 1, backgroundColor: c.authBorder, marginTop: 2 },
    timelineAction: { fontSize: 13, fontWeight: '700', color: textColor, marginLeft: 12 },
    timelineMeta: { fontSize: 11, color: c.authTextSecondary, marginTop: 2, marginLeft: 12 },

    actionBtn: {
      flexDirection: 'row', alignItems: 'center', gap: 10, justifyContent: 'center',
      paddingVertical: 14, borderRadius: 14, borderWidth: 1, borderColor: c.authBorder,
    },
    actionBtnDanger: { borderColor: c.error + '55' },
    actionBtnText: { fontSize: 14, fontWeight: '700', color: textColor },
  });
}
