import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, Image, ActivityIndicator, Alert, RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import * as ImagePicker from 'expo-image-picker';
import {
  Camera, ImageIcon, Pencil, ChevronRight, Wallet, ShieldCheck, Fingerprint,
  KeyRound, Globe, Palette, Bell, LifeBuoy, FileText, LogOut, Route as RouteIcon,
  MapPin, Building2, ScrollText, Download,
} from 'lucide-react-native';
import { useTheme, ThemeColors, ThemeMode } from '@shared/theme';
import { ScreenBackground, ScreenHeader, LOGO_SAFE_TOP, SectionTitle, GradientHairline } from '@shared/components';
import ScreenModal from '@shared/components/Modal/Modal';
import Input from '@shared/components/Input';
import { useAuth } from '@core/auth/AuthContext';
import { usePassengerStore } from '@modules/passenger/store/passenger.store';
import { Routes } from '@navigation/routes';
import { maskPhone } from '@shared/utils/masks';
import { profileService, PassengerProfile, PassengerStats } from './services/profile.service';
import { walletService } from '@modules/passenger/wallet/wallet.service';
import { createSosService, EmergencyContact } from '@modules/shared/sos/sos.service';
import { createAboutService, AboutPolicy, getAppBuildInfo } from '@modules/shared/about/about.service';

const fmtBRL = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const fmtDate = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('pt-BR') : '—');
const fmtYear = (iso: string) => new Date(iso).getFullYear();

type OtpFlow = { kind: 'phone' | 'email'; step: 'value' | 'code'; value: string; code: string; sentTo?: string; error: string | null; busy: boolean } | null;

// "Meu Perfil" — Central de Informações Pessoais do passageiro (acessada
// pelo menu lateral). Cardless, mesmo padrão premium já usado em
// SegurancaScreen/AparenciaScreen (tipografia + linhas em gradiente, sem
// Card) — a spec pediu "nada de card pesado/borda grossa/layout antigo",
// e este É o padrão que o app já adotou pra isso. Não recria nada que já
// existe: senha/biometria/Face ID vivem em SECURITY_SETTINGS, idioma/tema/
// notificações nas telas próprias, contato de emergência no módulo SOS,
// carteira no módulo Carteira, termos/política no módulo Sobre — aqui só
// resume e linka pra cada um (BR-PERFIL-006/007/008).
export default function ProfileScreen() {
  const navigation = useNavigation<any>();
  const { colors, theme } = useTheme();
  const s = useMemo(() => createStyles(colors, theme), [colors, theme]);
  // Gold: fundo real (ver ScreenBackground) é claro/creme — texto na cor de
  // acento (dourado) fica ilegível ali (relatado pelo usuário). Ícones/
  // botões continuam dourados (ok); só TEXTO usa esta variante, escura no
  // Gold e idêntica ao acento nos outros 2 temas.
  const accentText = theme === 'gold' ? colors.authText : colors.turquoise;
  const accentStar = theme === 'gold' ? colors.authText : (colors.starGold ?? '#EAB308');
  // Idem pro valor "normal" (colors.text) — o patch de Gold do
  // ScreenBackground só alcança componentes que chamam useTheme() por conta
  // própria DENTRO da árvore dele; FieldRow/JourneyTile recebem `colors` já
  // resolvido como prop (calculado aqui, ANTES do ScreenBackground), então
  // nunca veem o patch. Resolvendo aqui mesmo, na origem.
  const textColor = theme === 'gold' ? colors.authText : colors.text;
  const { user, refreshUser } = useAuth();
  const setPassengerProfile = usePassengerStore((st) => st.setPassengerProfile);
  const cachedTenantId = usePassengerStore((st) => st.passengerProfile?.tenantId);
  const sosService = useMemo(() => createSosService('passengers'), []);
  const aboutService = useMemo(() => createAboutService('passengers'), []);

  const [profile, setProfile] = useState<PassengerProfile | null>(null);
  const [stats, setStats] = useState<PassengerStats | null>(null);
  const [walletBalance, setWalletBalance] = useState<number | null>(null);
  const [contact, setContact] = useState<EmergencyContact | null>(null);
  const [policies, setPolicies] = useState<AboutPolicy[]>([]);
  const [tenantName, setTenantName] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorState, setErrorState] = useState<'offline' | 'error' | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [otp, setOtp] = useState<OtpFlow>(null);
  const [requestingData, setRequestingData] = useState(false);

  const build = getAppBuildInfo();

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setErrorState(null);
    try {
      const [profileData, statsData, walletData, contacts, about] = await Promise.all([
        profileService.getProfile(),
        profileService.getStats(),
        walletService.getWallet().catch(() => null),
        sosService.listContacts().catch(() => []),
        aboutService.load().catch(() => null),
      ]);
      setProfile(profileData);
      setStats(statsData);
      setWalletBalance(walletData ? walletData.wallet.balance : null);
      setContact(contacts[0] ?? null);
      setPolicies(about?.politicas ?? []);
      setTenantName(about?.operacao?.nome ?? null);
    } catch (err: any) {
      setErrorState(err?.message === 'Network Error' ? 'offline' : 'error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [sosService, aboutService]);

  useEffect(() => { load(); }, [load]);
  useFocusEffect(useCallback(() => { load(true); }, [load]));

  const onRefresh = () => { setRefreshing(true); load(true); };

  // BR-PERFIL-002: propaga a mudança pro resto do app na hora — Home/Menu
  // lateral leem o avatar/nome do passengerProfile cacheado, não desta tela.
  const syncEverywhere = useCallback((patch: Partial<PassengerProfile>) => {
    setProfile((p) => (p ? { ...p, ...patch } : p));
    if (patch.profilePhotoUrl !== undefined || patch.name !== undefined) {
      setPassengerProfile({
        id: profile?.id ?? '', tenantId: cachedTenantId ?? '',
        name: patch.name ?? profile?.name ?? '', profilePhotoUrl: patch.profilePhotoUrl ?? profile?.profilePhotoUrl ?? null,
      });
    }
    void refreshUser();
  }, [profile, setPassengerProfile, cachedTenantId, refreshUser]);

  const applyNewPhoto = async (base64: string) => {
    setPhotoBusy(true);
    try {
      const result = await profileService.updatePhoto(base64);
      syncEverywhere({ profilePhotoUrl: result.profilePhotoUrl, photoUpdatedAt: result.photoUpdatedAt });
    } catch (err: any) {
      Alert.alert('Não foi possível atualizar a foto', err?.response?.data?.message ?? 'Tente novamente.');
    } finally {
      setPhotoBusy(false);
    }
  };

  const handleTakePhoto = async () => {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') { Alert.alert('Permissão necessária', 'Ative o acesso à câmera nas configurações.'); return; }
    const result = await ImagePicker.launchCameraAsync({ allowsEditing: true, aspect: [1, 1], quality: 0.7, base64: true });
    if (!result.canceled && result.assets[0]?.base64) await applyNewPhoto(result.assets[0].base64);
  };

  const handlePickPhoto = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') { Alert.alert('Permissão necessária', 'Ative o acesso à galeria nas configurações.'); return; }
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.7, base64: true });
    if (!result.canceled && result.assets[0]?.base64) await applyNewPhoto(result.assets[0].base64);
  };

  // ─── Troca de telefone/e-mail — BR-PERFIL-004/005 (OTP por e-mail) ───────
  const openOtp = (kind: 'phone' | 'email') => setOtp({ kind, step: 'value', value: '', code: '', error: null, busy: false });
  const closeOtp = () => setOtp(null);

  const submitOtpValue = async () => {
    if (!otp) return;
    setOtp({ ...otp, busy: true, error: null });
    try {
      const res = otp.kind === 'phone'
        ? await profileService.requestPhoneOtp(otp.value)
        : await profileService.requestEmailOtp(otp.value);
      setOtp({ ...otp, busy: false, step: 'code', sentTo: res.sentTo });
    } catch (err: any) {
      setOtp({ ...otp, busy: false, error: err?.response?.data?.message ?? 'Não foi possível enviar o código.' });
    }
  };

  const submitOtpCode = async () => {
    if (!otp) return;
    setOtp({ ...otp, busy: true, error: null });
    try {
      const updated = otp.kind === 'phone'
        ? await profileService.confirmPhoneOtp(otp.code)
        : await profileService.confirmEmailOtp(otp.code);
      setProfile(updated);
      void refreshUser();
      setOtp(null);
    } catch (err: any) {
      setOtp({ ...otp, busy: false, error: err?.response?.data?.message ?? 'Código inválido.' });
    }
  };

  const handleRequestData = () => {
    Alert.alert(
      'Solicitar meus dados',
      'Vamos registrar uma solicitação de acesso aos seus dados pessoais (LGPD). Você será avisado quando estiver pronta.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Solicitar', onPress: async () => {
            setRequestingData(true);
            try {
              await profileService.requestDataExport();
              Alert.alert('Solicitação registrada', 'Você será notificado quando os dados estiverem prontos.');
            } catch (err: any) {
              Alert.alert('Não foi possível registrar', err?.response?.data?.message ?? 'Tente novamente.');
            } finally {
              setRequestingData(false);
            }
          },
        },
      ],
    );
  };

  if (loading) {
    return (
      <ScreenBackground>
        <SafeAreaView style={s.container}>
          <View style={s.centered}><ActivityIndicator size="large" color={colors.turquoise} /></View>
        </SafeAreaView>
      </ScreenBackground>
    );
  }

  if (errorState || !profile || !stats) {
    return (
      <ScreenBackground>
        <SafeAreaView style={s.container}>
          <ScreenHeader title="Meu Perfil" onBack={() => navigation.goBack()} />
          <View style={s.centered}>
            <Text style={s.errorTitle}>{errorState === 'offline' ? 'Sem conexão' : 'Não foi possível carregar seu perfil'}</Text>
            <Text style={s.errorSubtitle}>
              {errorState === 'offline' ? 'Verifique sua internet e tente novamente.' : 'Algo deu errado ao buscar seus dados.'}
            </Text>
            <TouchableOpacity style={s.retryBtn} onPress={() => load()} activeOpacity={0.85}>
              <Text style={s.retryBtnText}>Tentar novamente</Text>
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </ScreenBackground>
    );
  }

  const badge = statusBadge(profile.status);

  return (
    <ScreenBackground>
      <SafeAreaView style={s.container}>
        <ScrollView
          contentContainerStyle={s.scroll}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.turquoise} />}
        >
          <ScreenHeader title="Meu Perfil" subtitle="Gerencie suas informações pessoais." onBack={() => navigation.goBack()} />

          {/* ── Hero: foto + nome + status + jornada resumida ───────────── */}
          <View style={s.hero}>
            <TouchableOpacity activeOpacity={0.85} onPress={handlePickPhoto} disabled={photoBusy}>
              {profile.profilePhotoUrl ? (
                <Image source={{ uri: profile.profilePhotoUrl }} style={s.avatarImg} />
              ) : (
                <View style={s.avatar}><Text style={s.avatarText}>{profile.name[0]?.toUpperCase() ?? '?'}</Text></View>
              )}
              {photoBusy && <View style={s.avatarOverlay}><ActivityIndicator color={colors.text} /></View>}
            </TouchableOpacity>
            <View style={s.photoActionsRow}>
              <TouchableOpacity style={s.photoAction} activeOpacity={0.75} onPress={handleTakePhoto} disabled={photoBusy}>
                <Camera size={14} color={colors.turquoise} />
                <Text style={[s.photoActionText, { color: accentText }]}>Câmera</Text>
              </TouchableOpacity>
              <TouchableOpacity style={s.photoAction} activeOpacity={0.75} onPress={handlePickPhoto} disabled={photoBusy}>
                <ImageIcon size={14} color={colors.turquoise} />
                <Text style={[s.photoActionText, { color: accentText }]}>Galeria</Text>
              </TouchableOpacity>
            </View>

            <Text style={s.name}>{profile.name}</Text>
            <View style={[s.statusBadge, { borderColor: badge.color }]}>
              <View style={[s.statusDot, { backgroundColor: badge.color }]} />
              <Text style={[s.statusText, { color: badge.color }]}>{badge.label}</Text>
            </View>

            <View style={s.statsRow}>
              <View style={s.statItem}><Text style={s.statValue}>{stats.totalRides}</Text><Text style={s.statLabel}>Corridas</Text></View>
              <View style={s.statSep} />
              <View style={s.statItem}><Text style={s.statValue}>★ {stats.rating.toFixed(1)}</Text><Text style={s.statLabel}>Avaliação</Text></View>
              <View style={s.statSep} />
              <View style={s.statItem}><Text style={s.statValue}>{fmtYear(stats.memberSince)}</Text><Text style={s.statLabel}>Cliente desde</Text></View>
            </View>
          </View>

          <GradientHairline color={colors.authBorder} />

          {/* ── Dados Pessoais ───────────────────────────────────────────── */}
          <SectionTitle icon={ShieldCheck} label="Dados Pessoais" />
          <FieldRow label="Nome completo" value={profile.name} colors={colors} textColor={textColor} />
          <FieldRow label="CPF" value={profile.cpf ? maskCpf(profile.cpf) : '—'} colors={colors} textColor={textColor} locked />
          <FieldRow label="Data de nascimento" value={fmtDate(profile.birthDate)} colors={colors} textColor={textColor} locked />
          <FieldRow
            label="Telefone" value={profile.phone ? maskPhone(profile.phone) : 'Não cadastrado'} colors={colors} textColor={textColor}
            onEdit={() => openOtp('phone')} accentText={accentText}
          />
          <FieldRow label="E-mail" value={profile.email} colors={colors} textColor={textColor} onEdit={() => openOtp('email')} accentText={accentText} />
          <TouchableOpacity style={s.editProfileBtn} activeOpacity={0.85} onPress={() => navigation.navigate(Routes.PASSENGER_EDIT_PROFILE)}>
            <Pencil size={14} color={colors.turquoise} />
            <Text style={[s.editProfileBtnText, { color: accentText }]}>Editar nome e endereço</Text>
          </TouchableOpacity>

          <GradientHairline color={colors.authBorder} />

          {/* ── Segurança da Conta ───────────────────────────────────────── */}
          <SectionTitle icon={KeyRound} label="Segurança da Conta" />
          <NavRow icon={KeyRound} title="Trocar perfil" description="Use a mesma conta como passageiro ou motorista." colors={colors} textColor={textColor} onPress={() => navigation.navigate(Routes.SWITCH_PROFILE)} />
          <NavRow icon={KeyRound} title="Alterar senha" description="Defina uma nova senha de acesso." colors={colors} textColor={textColor} onPress={() => navigation.navigate(Routes.CHANGE_PASSWORD)} />
          <NavRow icon={Fingerprint} title="Biometria e Face ID" description="Ative o login rápido pelo seu aparelho." colors={colors} textColor={textColor} onPress={() => navigation.navigate(Routes.SECURITY_SETTINGS)} />

          <GradientHairline color={colors.authBorder} />

          {/* ── Preferências ─────────────────────────────────────────────── */}
          <SectionTitle icon={Globe} label="Preferências" />
          <NavRow icon={Globe} title="Idioma" description={user?.preferredLanguage ?? 'Português (Brasil)'} colors={colors} textColor={textColor} onPress={() => navigation.navigate(Routes.PASSENGER_LANGUAGE)} />
          <NavRow icon={Palette} title="Tema" description={themeLabel(user?.preferredTheme)} colors={colors} textColor={textColor} onPress={() => navigation.navigate(Routes.THEME_SETTINGS)} />
          <NavRow icon={Bell} title="Notificações" description="Alertas, som e preferências de aviso." colors={colors} textColor={textColor} onPress={() => navigation.navigate(Routes.PASSENGER_NOTIFICATIONS)} />

          <GradientHairline color={colors.authBorder} />

          {/* ── Sua Avaliação ────────────────────────────────────────────── */}
          <View style={s.ratingHero}>
            <Text style={[s.ratingValue, { color: accentStar }]}>★ {stats.rating.toFixed(1)}</Text>
            <Text style={s.ratingCount}>{stats.ratingsCount} {stats.ratingsCount === 1 ? 'avaliação' : 'avaliações'}</Text>
          </View>

          <GradientHairline color={colors.authBorder} />

          {/* ── Minha Jornada ────────────────────────────────────────────── */}
          <SectionTitle icon={RouteIcon} label="Minha Jornada" />
          <View style={s.journeyRow}>
            <JourneyTile icon={RouteIcon} value={String(stats.totalRides)} label="Corridas" colors={colors} textColor={textColor} />
            <JourneyTile icon={MapPin} value={`${stats.kmPercorridos.toFixed(0)} km`} label="Percorridos" colors={colors} textColor={textColor} />
            <JourneyTile icon={Building2} value={stats.cidade ?? '—'} label="Cidade" colors={colors} textColor={textColor} />
          </View>

          <GradientHairline color={colors.authBorder} />

          {/* ── Carteira TechDriver ──────────────────────────────────────── */}
          <SectionTitle icon={Wallet} label="Carteira TechDriver" />
          <View style={s.walletRow}>
            <View>
              <Text style={s.walletLabel}>Saldo disponível</Text>
              <Text style={s.walletValue}>{walletBalance !== null ? fmtBRL(walletBalance) : '—'}</Text>
            </View>
            <TouchableOpacity style={s.walletBtn} activeOpacity={0.85} onPress={() => navigation.navigate(Routes.PASSENGER_WALLET)}>
              <Text style={s.walletBtnText}>Ver Carteira</Text>
              <ChevronRight size={16} color={colors.black} />
            </TouchableOpacity>
          </View>

          <GradientHairline color={colors.authBorder} />

          {/* ── Contato de Emergência ────────────────────────────────────── */}
          <SectionTitle icon={LifeBuoy} label="Contato de Emergência" />
          {contact ? (
            <View style={s.contactBox}>
              <Text style={s.contactName}>{contact.nome}</Text>
              <Text style={s.contactMeta}>{contact.parentesco} · {maskPhone(contact.telefone)}</Text>
            </View>
          ) : (
            <Text style={s.contactEmpty}>Nenhum contato cadastrado ainda — usado pelo SOS em caso de emergência.</Text>
          )}
          <NavRow icon={LifeBuoy} title="Editar Contato" description="Gerenciar contatos de emergência do SOS." colors={colors} textColor={textColor} onPress={() => navigation.navigate(Routes.PASSENGER_SOS_CONTACTS)} />

          <GradientHairline color={colors.authBorder} />

          {/* ── Privacidade e Dados ──────────────────────────────────────── */}
          <SectionTitle icon={ScrollText} label="Privacidade e Dados" />
          {policies.map((p) => (
            <NavRow
              key={p.id} icon={FileText} title={p.tipo} description={p.versao ? `Versão ${p.versao}` : 'Documento institucional'}
              colors={colors} textColor={textColor} onPress={() => navigation.navigate(Routes.PASSENGER_ABOUT_POLICY, { id: p.id, titulo: p.tipo })}
            />
          ))}
          <NavRow
            icon={Download} title="Solicitar Meus Dados" description="Peça acesso aos seus dados pessoais (LGPD)."
            colors={colors} textColor={textColor} onPress={requestingData ? () => {} : handleRequestData}
          />

          <GradientHairline color={colors.authBorder} />

          {/* ── Conta ────────────────────────────────────────────────────── */}
          <SectionTitle icon={ShieldCheck} label="Conta" />
          <FieldRow label="ID do usuário" value={profile.id} colors={colors} textColor={textColor} small />
          <FieldRow label="Versão do aplicativo" value={build.versao} colors={colors} textColor={textColor} small />
          <FieldRow label="Tenant" value={tenantName ?? '—'} colors={colors} textColor={textColor} small />

          <View style={{ height: 8 }} />
          <NavRow icon={LogOut} title="Sair da conta" description="Encerrar sua sessão neste aparelho." colors={colors} textColor={textColor} danger onPress={() => navigation.navigate(Routes.PASSENGER_LOGOUT)} />

          <View style={{ height: 24 }} />
        </ScrollView>

        {/* ── Modal de troca de telefone/e-mail (OTP por e-mail) ──────────── */}
        <ScreenModal
          visible={!!otp}
          title={otp?.kind === 'phone' ? 'Trocar telefone' : 'Trocar e-mail'}
          message={
            otp?.step === 'value'
              ? (otp?.kind === 'phone' ? 'Enviaremos um código de confirmação para o seu e-mail cadastrado.' : 'Enviaremos um código de confirmação para o e-mail novo, pra confirmar que ele é seu.')
              : `Digite o código de 6 dígitos enviado para ${otp?.sentTo}.`
          }
          onClose={closeOtp}
          onConfirm={otp?.busy ? undefined : (otp?.step === 'value' ? submitOtpValue : submitOtpCode)}
          confirmLabel={otp?.busy ? 'Enviando...' : (otp?.step === 'value' ? 'Enviar código' : 'Confirmar')}
        >
          {otp?.step === 'value' ? (
            <Input
              dark
              label={otp.kind === 'phone' ? 'Novo telefone' : 'Novo e-mail'}
              value={otp.value}
              onChangeText={(v) => setOtp({ ...otp, value: otp.kind === 'phone' ? maskPhone(v) : v })}
              keyboardType={otp.kind === 'phone' ? 'phone-pad' : 'email-address'}
              autoCapitalize="none"
              placeholder={otp.kind === 'phone' ? '(00) 00000-0000' : 'novo@email.com'}
              error={otp.error ?? undefined}
            />
          ) : otp ? (
            <Input
              dark
              label="Código de confirmação"
              value={otp.code}
              onChangeText={(v) => setOtp({ ...otp, code: v.replace(/\D/g, '').slice(0, 6) })}
              keyboardType="number-pad"
              maxLength={6}
              placeholder="000000"
              error={otp.error ?? undefined}
            />
          ) : null}
        </ScreenModal>
      </SafeAreaView>
    </ScreenBackground>
  );
}

function statusBadge(status: PassengerProfile['status']): { label: string; color: string } {
  switch (status) {
    case 'ATIVO': return { label: 'Conta Verificada', color: '#22C55E' };
    case 'PENDENTE': return { label: 'Verificação Pendente', color: '#EAB308' };
    case 'BLOQUEADO': return { label: 'Conta Bloqueada', color: '#EF4444' };
    default: return { label: 'Conta Inativa', color: '#EF4444' };
  }
}

function themeLabel(theme?: string): string {
  switch (theme) {
    case 'dark': return 'Dark Blue';
    case 'gold': return 'Gold Premium';
    case 'light': return 'Light';
    default: return 'Automático';
  }
}

function maskCpf(cpf: string): string {
  const d = cpf.replace(/\D/g, '');
  if (d.length !== 11) return cpf;
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
}

function FieldRow({ label, value, colors, onEdit, locked, small, accentText, textColor }: {
  label: string; value: string; colors: ThemeColors; onEdit?: () => void; locked?: boolean; small?: boolean; accentText?: string; textColor?: string;
}) {
  const s = fieldStyles;
  return (
    <View style={s.row}>
      <View style={{ flex: 1 }}>
        <Text style={[s.label, { color: colors.authTextSecondary }]}>{label}</Text>
        <Text style={[small ? s.valueSmall : s.value, { color: textColor ?? colors.text }]} numberOfLines={small ? 1 : undefined} selectable={small}>{value}</Text>
      </View>
      {onEdit && (
        <TouchableOpacity style={s.editBtn} activeOpacity={0.75} onPress={onEdit} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
          <Pencil size={14} color={colors.turquoise} />
          {/* Texto "Alterar" — usa accentText (preto no Gold, ver ProfileScreen)
              em vez do ícone acima (que continua dourado; contraste de ícone
              não é o problema relatado, só texto). */}
          <Text style={[s.editText, { color: accentText ?? colors.turquoise }]}>Alterar</Text>
        </TouchableOpacity>
      )}
      {locked && <Text style={[s.lockedText, { color: colors.authTextSecondary }]}>Somente leitura</Text>}
    </View>
  );
}

const fieldStyles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 11 },
  label: { fontSize: 11.5, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.4, marginBottom: 3 },
  value: { fontSize: 15, fontWeight: '600' },
  valueSmall: { fontSize: 12.5, fontWeight: '500' },
  editBtn: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  editText: { fontSize: 12.5, fontWeight: '700' },
  lockedText: { fontSize: 11, fontStyle: 'italic' },
});

function NavRow({ icon: Icon, title, description, colors, onPress, danger, textColor }: {
  icon: React.ComponentType<{ size: number; color: string }>; title: string; description: string; colors: ThemeColors; onPress: () => void; danger?: boolean; textColor?: string;
}) {
  const s = navStyles;
  const tint = danger ? colors.error : colors.turquoise;
  return (
    <TouchableOpacity activeOpacity={0.75} onPress={onPress} style={s.row}>
      <View style={[s.iconWrap, { backgroundColor: tint + '1A' }]}>
        <Icon size={17} color={tint} />
      </View>
      <View style={{ flex: 1, marginLeft: 13, marginRight: 12 }}>
        <Text style={[s.title, { color: danger ? colors.error : (textColor ?? colors.text) }]}>{title}</Text>
        <Text style={[s.description, { color: colors.authTextSecondary }]} numberOfLines={2}>{description}</Text>
      </View>
      <ChevronRight size={18} color={colors.authTextSecondary} />
    </TouchableOpacity>
  );
}

const navStyles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10 },
  iconWrap: { width: 38, height: 38, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 14, fontWeight: '700' },
  description: { fontSize: 12, marginTop: 3, lineHeight: 16 },
});

function JourneyTile({ icon: Icon, value, label, colors, textColor }: {
  icon: React.ComponentType<{ size: number; color: string }>; value: string; label: string; colors: ThemeColors; textColor?: string;
}) {
  return (
    <View style={journeyStyles.tile}>
      <Icon size={18} color={colors.turquoise} />
      <Text style={[journeyStyles.value, { color: textColor ?? colors.text }]} numberOfLines={1}>{value}</Text>
      <Text style={[journeyStyles.label, { color: colors.authTextSecondary }]}>{label}</Text>
    </View>
  );
}

const journeyStyles = StyleSheet.create({
  tile: { flex: 1, alignItems: 'center', gap: 6 },
  value: { fontSize: 15, fontWeight: '800' },
  label: { fontSize: 11, fontWeight: '600' },
});

function createStyles(c: ThemeColors, theme: ThemeMode) {
  const textColor = theme === 'gold' ? c.authText : c.text;
  return StyleSheet.create({
    container: { flex: 1 },
    scroll: { paddingHorizontal: 20, paddingTop: LOGO_SAFE_TOP + 12, paddingBottom: 16 },
    centered: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 },

    errorTitle: { fontSize: 17, fontWeight: '700', color: textColor, marginBottom: 8, textAlign: 'center' },
    errorSubtitle: { fontSize: 13, color: c.authTextSecondary, textAlign: 'center', lineHeight: 19, marginBottom: 20 },
    retryBtn: { backgroundColor: c.turquoise, borderRadius: 12, paddingVertical: 12, paddingHorizontal: 24 },
    retryBtnText: { fontSize: 14, fontWeight: '700', color: c.black },

    hero: { alignItems: 'center', paddingTop: 4 },
    avatar: {
      width: 96, height: 96, borderRadius: 48, backgroundColor: c.turquoise,
      alignItems: 'center', justifyContent: 'center',
      shadowColor: c.turquoise, shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.4, shadowRadius: 14, elevation: 8,
    },
    avatarImg: { width: 96, height: 96, borderRadius: 48, borderWidth: 2, borderColor: c.turquoise },
    avatarText: { fontSize: 38, fontWeight: '700', color: c.black },
    avatarOverlay: {
      position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: 48,
      backgroundColor: '#00000066', alignItems: 'center', justifyContent: 'center',
    },
    photoActionsRow: { flexDirection: 'row', gap: 18, marginTop: 12 },
    photoAction: { flexDirection: 'row', alignItems: 'center', gap: 5 },
    photoActionText: { fontSize: 12.5, fontWeight: '700', color: c.turquoiseText },

    name: { fontSize: 21, fontWeight: '800', color: textColor, marginTop: 16, letterSpacing: -0.3 },
    statusBadge: {
      flexDirection: 'row', alignItems: 'center', gap: 6,
      borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 5, marginTop: 10, marginBottom: 20,
    },
    statusDot: { width: 7, height: 7, borderRadius: 3.5 },
    statusText: { fontSize: 11.5, fontWeight: '700' },

    statsRow: { flexDirection: 'row', alignItems: 'center', width: '100%' },
    statItem: { flex: 1, alignItems: 'center' },
    statValue: { fontSize: 16, fontWeight: '700', color: textColor, marginBottom: 4 },
    statLabel: { fontSize: 11, color: c.authTextSecondary },
    statSep: { width: 1, height: 32, backgroundColor: c.authBorder },

    editProfileBtn: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 8, alignSelf: 'flex-start' },
    editProfileBtnText: { fontSize: 13, fontWeight: '700', color: c.turquoiseText },

    ratingHero: { alignItems: 'center', paddingVertical: 6 },
    ratingValue: { fontSize: 34, fontWeight: '800', color: c.starGoldText ?? '#EAB308', letterSpacing: -0.5 },
    ratingCount: { fontSize: 12.5, color: c.authTextSecondary, marginTop: 6, fontWeight: '600' },

    journeyRow: { flexDirection: 'row', paddingTop: 4 },

    walletRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    walletLabel: { fontSize: 11.5, fontWeight: '600', color: c.authTextSecondary, textTransform: 'uppercase', letterSpacing: 0.4, marginBottom: 4 },
    walletValue: { fontSize: 22, fontWeight: '800', color: textColor },
    walletBtn: {
      flexDirection: 'row', alignItems: 'center', gap: 4,
      backgroundColor: c.turquoise, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 16,
    },
    walletBtnText: { fontSize: 13, fontWeight: '700', color: c.black },

    contactBox: { paddingBottom: 12 },
    contactName: { fontSize: 15, fontWeight: '700', color: textColor },
    contactMeta: { fontSize: 12.5, color: c.authTextSecondary, marginTop: 3 },
    contactEmpty: { fontSize: 12.5, color: c.authTextSecondary, lineHeight: 18, paddingBottom: 12 },
  });
}
