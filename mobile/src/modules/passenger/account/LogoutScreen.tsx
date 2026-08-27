import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, Switch, ActivityIndicator, Image } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import {
  DoorOpen, UserCircle2, MapPin, History as HistoryIcon, Info,
  CheckCircle2, Smartphone, Fingerprint, ShieldCheck,
} from 'lucide-react-native';
import { useTheme, ThemeColors, ThemeMode } from '@shared/theme';
import { ScreenBackground, ScreenHeader, LOGO_SAFE_TOP, SectionTitle, GradientHairline } from '@shared/components';
import { useAuth } from '@core/auth/AuthContext';
import { authService } from '@core/auth/auth.service';
import { secureStorage } from '@core/storage/secureStore';
import { useAppStore } from '@store/app.store';
import { usePassengerStore } from '@modules/passenger/store/passenger.store';

const PRESERVED_ITEMS = [
  'Seus dados permanecerão salvos',
  'Suas preferências serão mantidas',
  'Seu histórico não será apagado',
  'Você poderá entrar novamente quando desejar',
];

const LOGIN_ACTIONS = new Set(['LOGIN_SUCCESS', 'BIOMETRIC_LOGIN_SUCCESS']);

function formatDateTime(iso: string): string {
  const d = new Date(iso);
  return `${d.toLocaleDateString('pt-BR')} às ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
}

// "Encerrar Sessão" — mesmo padrão editorial/cardless do app motorista
// (mobile/src/modules/driver/account/LogoutScreen.tsx), substituindo o
// antigo modal simples "Deseja sair?". Não recria o logout em si —
// reaproveita integralmente useAuth().logout() com preserveBiometrics=true
// (BR-LOGOUT-006) — preserva tema/idioma/som e a preferência de biometria;
// só o token é revogado.
export default function LogoutScreen() {
  const navigation = useNavigation<any>();
  const { colors, theme } = useTheme();
  const s = useMemo(() => createStyles(colors, theme), [colors, theme]);
  const textColor = theme === 'gold' ? colors.authText : colors.text;
  // Gold: fundo real é claro/creme — texto dourado fica ilegível ali.
  const accentText = theme === 'gold' ? colors.authText : colors.turquoise;
  const { user, biometricEnabled, logout } = useAuth();
  const { setDevHomeRole, setPendingRole, city } = useAppStore();
  const fotoPerfil = usePassengerStore((st) => st.passengerProfile?.profilePhotoUrl);

  const [loading, setLoading] = useState(false);
  const [rememberMe, setRememberMeState] = useState(true);
  const [lastAccessAt, setLastAccessAt] = useState<string | null>(null);

  useEffect(() => {
    secureStorage.getRememberMe().then(setRememberMeState).catch(() => {});
    authService.getMyAccessHistory(1, 10)
      .then((r) => setLastAccessAt(r.data.find((ev) => LOGIN_ACTIONS.has(ev.action))?.createdAt ?? null))
      .catch(() => {});
  }, []);

  const handleToggleRememberMe = (next: boolean) => {
    // BR-LOGOUT — só controla a persistência local da sessão neste aparelho
    // (mesma chave de "Permanecer Conectado" na Central de Segurança), nunca
    // apaga credenciais salvas.
    setRememberMeState(next);
    secureStorage.setRememberMe(next).catch(() => {});
  };

  const handleLogout = async () => {
    if (loading) return;
    setLoading(true);
    setDevHomeRole(null);
    setPendingRole(null);
    await logout({ preserveBiometrics: true });
  };

  return (
    <ScreenBackground>
      <SafeAreaView style={s.container}>
        <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
          <ScreenHeader
            title="Encerrar Sessão"
            subtitle="Você está prestes a sair da sua conta TechDriver."
            onBack={() => navigation.goBack()}
          />

          {/* ── Foto do passageiro (mesmo cache do menu lateral/"Meu Perfil",
              nunca uma nova busca) — o ícone de porta vira um selo, em vez de
              substituir a identidade de quem está saindo. ── */}
          <View style={s.hero}>
            <View style={s.heroAvatarWrap}>
              {fotoPerfil ? (
                <Image source={{ uri: fotoPerfil }} style={s.heroAvatarImg} />
              ) : (
                <View style={s.heroIcon}>
                  <Text style={[s.heroAvatarLetter, { color: accentText }]}>{(user?.name ?? '?')[0]?.toUpperCase()}</Text>
                </View>
              )}
              <View style={s.heroBadge}>
                <DoorOpen size={14} color={colors.black} />
              </View>
            </View>
          </View>

          {/* ── Informações da Sessão ── */}
          <SectionTitle icon={UserCircle2} label="Informações da Sessão" />
          <View style={{ gap: 14 }}>
            <SessionRow icon={UserCircle2} label="Nome" value={user?.name ?? '—'} colors={colors} textColor={textColor} />
            <SessionRow icon={ShieldCheck} label="Perfil ativo" value="Passageiro" colors={colors} textColor={textColor} />
            <SessionRow icon={MapPin} label="Cidade atual" value={city || '—'} colors={colors} textColor={textColor} />
            <SessionRow icon={HistoryIcon} label="Último acesso" value={lastAccessAt ? formatDateTime(lastAccessAt) : '—'} colors={colors} textColor={textColor} />
          </View>

          <GradientHairline />

          {/* ── Bloco Informativo ── */}
          <View style={s.infoBlock}>
            <Info size={16} color={colors.authTextSecondary} style={{ marginTop: 1 }} />
            <Text style={s.infoText}>
              Ao encerrar sua sessão você será desconectado deste dispositivo. Se desejar acessar
              novamente será necessário realizar autenticação utilizando seu método configurado.
            </Text>
          </View>

          <GradientHairline />

          {/* ── O que permanece ── */}
          <SectionTitle icon={CheckCircle2} label="O que permanece" />
          <View>
            {PRESERVED_ITEMS.map((item, i) => (
              <View key={item} style={[s.preservedRow, i < PRESERVED_ITEMS.length - 1 && s.preservedBorder]}>
                <CheckCircle2 size={16} color={colors.success} />
                <Text style={s.preservedText}>{item}</Text>
              </View>
            ))}
          </View>

          <GradientHairline />

          {/* ── Lembrar Conta ── */}
          <SettingsRow
            icon={Smartphone}
            title="Lembrar minha conta neste dispositivo"
            description="Facilita futuros acessos utilizando biometria."
            colors={colors}
            textColor={textColor}
          >
            <Switch
              value={rememberMe}
              onValueChange={handleToggleRememberMe}
              trackColor={{ true: colors.turquoise, false: colors.border }}
              thumbColor={colors.background}
            />
          </SettingsRow>

          {(biometricEnabled || user?.mfaEnabled) && (
            <>
              <GradientHairline />
              <SectionTitle icon={ShieldCheck} label="Segurança" />
              <View style={{ gap: 10 }}>
                {biometricEnabled && (
                  <View style={s.securityRow}>
                    <Fingerprint size={15} color={colors.success} />
                    <Text style={s.securityText}>Biometria habilitada</Text>
                  </View>
                )}
                {user?.mfaEnabled && (
                  <View style={s.securityRow}>
                    <ShieldCheck size={15} color={colors.success} />
                    <Text style={s.securityText}>Verificação em duas etapas ativa</Text>
                  </View>
                )}
              </View>
            </>
          )}

          {/* ── Ações ── */}
          <View style={s.actions}>
            <TouchableOpacity style={s.btnCancel} onPress={() => navigation.goBack()} activeOpacity={0.8} disabled={loading}>
              <Text style={s.btnCancelText}>Cancelar</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[s.btnLogout, loading && s.btnDisabled]}
              onPress={handleLogout}
              disabled={loading}
              activeOpacity={0.88}
            >
              {loading ? <ActivityIndicator color={colors.black} /> : <Text style={s.btnLogoutText}>Encerrar Sessão</Text>}
            </TouchableOpacity>
          </View>

          <View style={{ height: 24 }} />
        </ScrollView>
      </SafeAreaView>
    </ScreenBackground>
  );
}

function SessionRow({ icon: Icon, label, value, colors, textColor }: {
  icon: React.ComponentType<{ size: number; color: string }>; label: string; value: string; colors: ThemeColors; textColor?: string;
}) {
  const s = rowStyles;
  return (
    <View style={s.row}>
      <View style={[s.iconWrap, { backgroundColor: colors.turquoise + '1A' }]}>
        <Icon size={16} color={colors.turquoise} />
      </View>
      <View style={{ flex: 1, marginLeft: 13 }}>
        <Text style={[s.label, { color: colors.authTextSecondary }]}>{label}</Text>
        <Text style={[s.value, { color: textColor ?? colors.text }]} numberOfLines={1}>{value}</Text>
      </View>
    </View>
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

const rowStyles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  iconWrap: { width: 38, height: 38, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 11, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5 },
  value: { fontSize: 14.5, fontWeight: '700', marginTop: 3 },
  title: { fontSize: 14, fontWeight: '700' },
  description: { fontSize: 12, marginTop: 3, lineHeight: 16 },
});

function createStyles(c: ThemeColors, theme: ThemeMode) {
  const textColor = theme === 'gold' ? c.authText : c.text;
  return StyleSheet.create({
    container: { flex: 1 },
    scroll: { paddingHorizontal: 20, paddingTop: LOGO_SAFE_TOP + 28, paddingBottom: 16 },

    hero: { alignItems: 'center', marginBottom: 30 },
    heroAvatarWrap: { position: 'relative' },
    heroIcon: {
      width: 96, height: 96, borderRadius: 48,
      backgroundColor: c.turquoise + '18',
      borderWidth: 1, borderColor: c.turquoise + '40',
      alignItems: 'center', justifyContent: 'center',
    },
    heroAvatarImg: {
      width: 96, height: 96, borderRadius: 48,
      borderWidth: 1.5, borderColor: c.turquoise + '60',
    },
    heroAvatarLetter: { fontSize: 34, fontWeight: '700', color: c.turquoiseText },
    heroBadge: {
      position: 'absolute', bottom: -2, right: -2,
      width: 30, height: 30, borderRadius: 15,
      backgroundColor: c.turquoise,
      borderWidth: 2, borderColor: c.authBg,
      alignItems: 'center', justifyContent: 'center',
    },

    infoBlock: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
    infoText: { flex: 1, fontSize: 13, color: c.authTextSecondary, lineHeight: 19 },

    preservedRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
    preservedBorder: { borderBottomWidth: 1, borderBottomColor: c.authBorder },
    preservedText: { flex: 1, fontSize: 13.5, color: textColor, fontWeight: '600' },

    securityRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    securityText: { fontSize: 13, color: textColor, fontWeight: '600' },

    actions: { marginTop: 34, gap: 12 },
    btnLogout: {
      backgroundColor: c.turquoise,
      borderRadius: 14, paddingVertical: 16, alignItems: 'center',
      shadowColor: c.turquoiseDark, shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.22, shadowRadius: 10, elevation: 3,
    },
    btnDisabled: { opacity: 0.6 },
    btnLogoutText: { color: c.black, fontSize: 15.5, fontWeight: '700' },
    btnCancel: {
      borderRadius: 14, paddingVertical: 16, alignItems: 'center',
      borderWidth: 1, borderColor: c.authBorder,
    },
    btnCancelText: { color: textColor, fontSize: 15, fontWeight: '600' },
  });
}
