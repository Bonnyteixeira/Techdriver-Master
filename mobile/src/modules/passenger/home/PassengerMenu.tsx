import React, { useEffect, useRef } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, Modal, Image,
  Animated, ScrollView, Dimensions, TouchableWithoutFeedback,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useThemedStyles, useTheme, ThemeColors } from '@shared/theme';
import { Routes } from '@navigation/routes';
import { useAuth } from '@core/auth/AuthContext';
import { useAppStore } from '@store/app.store';
import { useHideStatusBarOnVisible } from '@shared/hooks/useHideStatusBarOnVisible';
import { usePassengerStore } from '../store/passenger.store';

const { width: SW } = Dimensions.get('window');
const MENU_W = Math.min(SW * 0.82, 340);

// ─── Icon components ────────────────────────────────────────────────────────────
function MIcon({ name, color }: { name: string; color: string }) {
  const c = color;
  const bw = 1.5;
  const S = 20;

  switch (name) {
    case 'bell':
      return (
        <View style={{ width: S, height: S, alignItems: 'center', justifyContent: 'flex-end' }}>
          <View style={{ width: 12, height: 9, borderTopLeftRadius: 6, borderTopRightRadius: 6, borderWidth: bw, borderBottomWidth: 0, borderColor: c, marginTop: 3 }} />
          <View style={{ width: 17, height: 2.5, backgroundColor: c, borderRadius: 1 }} />
          <View style={{ width: 5, height: 5, borderRadius: 2.5, borderWidth: bw, borderColor: c, marginTop: 1.5 }} />
        </View>
      );
    case 'clock':
      return (
        <View style={{ width: S, height: S, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: 17, height: 17, borderRadius: 8.5, borderWidth: bw, borderColor: c, alignItems: 'center', paddingTop: 2.5 }}>
            <View style={{ width: bw, height: 5.5, backgroundColor: c, borderRadius: 1 }} />
            <View style={{ width: 4.5, height: bw, backgroundColor: c, borderRadius: 1, alignSelf: 'center', marginTop: -(bw / 2), marginLeft: 4 }} />
          </View>
        </View>
      );
    case 'calendar':
      return (
        <View style={{ width: S, height: S, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: 17, height: 15, borderRadius: 3, borderWidth: bw, borderColor: c, marginTop: 2 }}>
            <View style={{ height: bw, backgroundColor: c, marginTop: 3 }} />
            <View style={{ width: 4, height: 3.5, backgroundColor: c, borderRadius: 1, marginTop: 2.5, marginLeft: 2.5 }} />
          </View>
          <View style={{ position: 'absolute', top: 0, left: 5, width: bw, height: 4, backgroundColor: c, borderRadius: 1 }} />
          <View style={{ position: 'absolute', top: 0, right: 5, width: bw, height: 4, backgroundColor: c, borderRadius: 1 }} />
        </View>
      );
    case 'wallet':
      return (
        <View style={{ width: S, height: S, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: 18, height: 12, borderRadius: 3, borderWidth: bw, borderColor: c }}>
            <View style={{ position: 'absolute', right: 2, top: 2, width: 6, height: 5, borderRadius: 2, borderWidth: bw, borderColor: c }} />
          </View>
          <View style={{ position: 'absolute', top: 3, left: 1, width: 16, height: 2, backgroundColor: c, borderRadius: 1 }} />
        </View>
      );
    case 'card':
      return (
        <View style={{ width: S, height: S, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: 18, height: 12, borderRadius: 3, borderWidth: bw, borderColor: c }}>
            <View style={{ width: '100%', height: 3.5, backgroundColor: c, marginTop: 2.5 }} />
          </View>
        </View>
      );
    case 'add-user':
      return (
        <View style={{ width: S, height: S, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: 8, height: 8, borderRadius: 4, borderWidth: bw, borderColor: c, position: 'absolute', top: 0, left: 2 }} />
          <View style={{ width: 13, height: 6, borderTopLeftRadius: 6, borderTopRightRadius: 4, borderWidth: bw, borderBottomWidth: 0, borderColor: c, position: 'absolute', bottom: 2, left: 0 }} />
          <View style={{ position: 'absolute', right: 0, top: 2, alignItems: 'center', justifyContent: 'center', width: 8 }}>
            <View style={{ width: bw, height: 8, backgroundColor: c }} />
            <View style={{ position: 'absolute', width: 8, height: bw, backgroundColor: c }} />
          </View>
        </View>
      );
    case 'user':
      return (
        <View style={{ width: S, height: S, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: 8, height: 8, borderRadius: 4, borderWidth: bw, borderColor: c, marginBottom: 1.5 }} />
          <View style={{ width: 15, height: 8, borderTopLeftRadius: 7.5, borderTopRightRadius: 7.5, borderWidth: bw, borderBottomWidth: 0, borderColor: c }} />
        </View>
      );
    case 'heart':
      return (
        <View style={{ width: S, height: S, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ flexDirection: 'row', marginTop: 2 }}>
            <View style={{ width: 8, height: 8, borderRadius: 4, borderWidth: bw, borderColor: c, marginRight: -2 }} />
            <View style={{ width: 8, height: 8, borderRadius: 4, borderWidth: bw, borderColor: c, marginLeft: -2 }} />
          </View>
          <View style={{ width: 0, height: 0, borderLeftWidth: 8, borderRightWidth: 8, borderTopWidth: 8, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderTopColor: c, marginTop: -3 }} />
        </View>
      );
    case 'question':
      return (
        <View style={{ width: S, height: S, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: 17, height: 17, borderRadius: 8.5, borderWidth: bw, borderColor: c, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontSize: 11, color: c, fontWeight: '700', lineHeight: 13 }}>?</Text>
          </View>
        </View>
      );
    case 'shield':
      return (
        <View style={{ width: S, height: S, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: 14, height: 16, borderTopLeftRadius: 7, borderTopRightRadius: 7, borderBottomLeftRadius: 2, borderBottomRightRadius: 2, borderWidth: bw, borderColor: c, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontSize: 10, color: c, fontWeight: '900', lineHeight: 12 }}>!</Text>
          </View>
        </View>
      );
    case 'lock':
      return (
        <View style={{ width: S, height: S, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: 10, height: 8, borderTopLeftRadius: 5, borderTopRightRadius: 5, borderWidth: bw, borderBottomWidth: 0, borderColor: c, marginBottom: -1 }} />
          <View style={{ width: 15, height: 11, borderRadius: 3, borderWidth: bw, borderColor: c, alignItems: 'center', justifyContent: 'center' }}>
            <View style={{ width: 2, height: 4, backgroundColor: c, borderRadius: 1 }} />
          </View>
        </View>
      );
    case 'globe':
      return (
        <View style={{ width: S, height: S, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: 17, height: 17, borderRadius: 8.5, borderWidth: bw, borderColor: c, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
            <View style={{ width: bw, height: 17, backgroundColor: c, position: 'absolute' }} />
            <View style={{ width: 17, height: bw, backgroundColor: c, position: 'absolute' }} />
          </View>
        </View>
      );
    case 'chat':
      return (
        <View style={{ width: S, height: S, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: 17, height: 12, borderRadius: 4, borderWidth: bw, borderColor: c }}>
            <View style={{ position: 'absolute', bottom: -5, left: 3, width: 0, height: 0, borderLeftWidth: 5, borderRightWidth: 0, borderTopWidth: 5, borderLeftColor: c, borderRightColor: 'transparent', borderTopColor: 'transparent' }} />
          </View>
        </View>
      );
    case 'bag':
      return (
        <View style={{ width: S, height: S, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: 9, height: 4, borderTopLeftRadius: 2, borderTopRightRadius: 2, borderWidth: bw, borderBottomWidth: 0, borderColor: c, marginBottom: -bw }} />
          <View style={{ width: 15, height: 11, borderRadius: 3, borderWidth: bw, borderColor: c, alignItems: 'center', justifyContent: 'center' }}>
            <View style={{ width: '55%', height: bw, backgroundColor: c }} />
          </View>
        </View>
      );
    case 'building':
      return (
        <View style={{ width: S, height: S, alignItems: 'center', justifyContent: 'flex-end' }}>
          <View style={{ width: 18, height: 15, borderWidth: bw, borderColor: c, borderBottomWidth: 0, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-around', paddingHorizontal: 2, paddingTop: 3 }}>
            <View style={{ width: 3.5, height: 5, borderWidth: bw, borderColor: c }} />
            <View style={{ width: 3.5, height: 5, borderWidth: bw, borderColor: c }} />
            <View style={{ width: 3.5, height: 5, borderWidth: bw, borderColor: c }} />
          </View>
        </View>
      );
    case 'info':
      return (
        <View style={{ width: S, height: S, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: 17, height: 17, borderRadius: 8.5, borderWidth: bw, borderColor: c, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontSize: 11, color: c, fontStyle: 'italic', fontWeight: '700', lineHeight: 13 }}>i</Text>
          </View>
        </View>
      );
    case 'palette':
      return (
        <View style={{ width: S, height: S, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: 16, height: 16, borderRadius: 8, borderWidth: bw, borderColor: c, alignItems: 'center', justifyContent: 'center' }}>
            <View style={{ width: 7, height: 7, borderRadius: 3.5, backgroundColor: c }} />
          </View>
        </View>
      );
    case 'trash':
      return (
        <View style={{ width: S, height: S, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: 10, height: 2, backgroundColor: c, borderRadius: 1, marginBottom: 2 }} />
          <View style={{ width: 13, height: 12, borderRadius: 2, borderWidth: bw, borderColor: c, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', paddingHorizontal: 2 }}>
            <View style={{ width: bw, height: 7, backgroundColor: c }} />
            <View style={{ width: bw, height: 7, backgroundColor: c }} />
            <View style={{ width: bw, height: 7, backgroundColor: c }} />
          </View>
        </View>
      );
    case 'logout':
      return (
        <View style={{ width: S, height: S, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: 11, height: 14, borderTopLeftRadius: 2, borderBottomLeftRadius: 2, borderWidth: bw, borderRightWidth: 0, borderColor: c, position: 'absolute', left: 1 }} />
          <View style={{ position: 'absolute', right: 0, flexDirection: 'row', alignItems: 'center' }}>
            <View style={{ width: 9, height: bw, backgroundColor: c }} />
            <View style={{ width: 0, height: 0, borderTopWidth: 4.5, borderBottomWidth: 4.5, borderLeftWidth: 6, borderTopColor: 'transparent', borderBottomColor: 'transparent', borderLeftColor: c }} />
          </View>
        </View>
      );
    case 'headphones':
      return (
        <View style={{ width: S, height: S, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: 15, height: 8, borderTopLeftRadius: 8, borderTopRightRadius: 8, borderWidth: bw, borderBottomWidth: 0, borderColor: c, marginBottom: -1 }} />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', width: 15 }}>
            <View style={{ width: 4, height: 6, borderRadius: 2, borderWidth: bw, borderColor: c }} />
            <View style={{ width: 4, height: 6, borderRadius: 2, borderWidth: bw, borderColor: c }} />
          </View>
        </View>
      );
    default:
      return <View style={{ width: S, height: S, borderRadius: S / 2, borderWidth: bw, borderColor: c }} />;
  }
}

// ─── Menu item row ───────────────────────────────────────────────────────────
const MenuItem = React.memo(function MenuItem({
  icon, label, badge, onPress, danger = false,
}: { icon: string; label: string; badge?: number; onPress: () => void; danger?: boolean }) {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const iconColor = danger ? colors.error : colors.turquoise;
  return (
    <TouchableOpacity style={styles.item} onPress={onPress} activeOpacity={0.65}>
      <MIcon name={icon} color={iconColor} />
      <Text style={[styles.itemLabel, danger && { color: colors.error }]}>{label}</Text>
      {badge ? (
        <View style={styles.badge}><Text style={styles.badgeText}>{badge}</Text></View>
      ) : null}
      <Text style={[styles.chevron, danger && { color: colors.error }]}>›</Text>
    </TouchableOpacity>
  );
});

// ─── Styles factory ──────────────────────────────────────────────────────────
function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    panel: {
      position: 'absolute',
      top: 0, bottom: 0, left: 0,
      width: MENU_W,
      backgroundColor: c.authBg,
      borderRightWidth: 1,
      borderRightColor: c.authBorder,
    },
    closeBtn: {
      position: 'absolute',
      top: 48, right: 14,
      width: 32, height: 32, borderRadius: 16,
      backgroundColor: c.authBorder + '80',
      alignItems: 'center', justifyContent: 'center',
      zIndex: 10,
    },
    closeX: { color: c.authTextSecondary, fontSize: 14, fontWeight: '600' },

    profileCard: {
      flexDirection: 'row',
      alignItems: 'center',
      margin: 16,
      marginTop: 52,
      padding: 14,
      borderRadius: 14,
      backgroundColor: c.authSurface,
      borderWidth: 1,
      borderColor: c.turquoise + '55',
    },
    avatarCircle: {
      width: 54, height: 54, borderRadius: 27,
      backgroundColor: c.turquoise + '33',
      borderWidth: 2, borderColor: c.turquoise,
      alignItems: 'center', justifyContent: 'center',
      marginRight: 12,
    },
    avatarLetter: { fontSize: 22, fontWeight: '700', color: c.turquoiseText },
    avatarPhoto: {
      width: 54, height: 54, borderRadius: 27,
      borderWidth: 2, borderColor: c.turquoise,
      marginRight: 12,
    },
    profileInfo: { flex: 1 },
    profileName: { fontSize: 14, fontWeight: '700', color: c.authText, marginBottom: 4 },
    profileDetail: { fontSize: 11, color: c.authTextSecondary, marginBottom: 2 },

    list: { flex: 1 },
    item: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 20,
      paddingVertical: 14,
      borderBottomWidth: 1,
      borderBottomColor: c.authBorder + '88',
      gap: 14,
    },
    itemLabel: { flex: 1, fontSize: 14, color: c.authText, fontWeight: '500' },
    badge: {
      backgroundColor: c.turquoise,
      borderRadius: 9,
      minWidth: 18, height: 18,
      alignItems: 'center', justifyContent: 'center',
      paddingHorizontal: 4,
    },
    badgeText: { fontSize: 10, fontWeight: '700', color: c.black },
    chevron: { fontSize: 20, color: c.authTextSecondary, lineHeight: 22 },
    divider: { height: 1, backgroundColor: c.authBorder, marginVertical: 4 },

    footer: {
      borderTopWidth: 1,
      borderTopColor: c.authBorder,
      padding: 16,
      paddingBottom: 28,
    },
    supportRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
    supportTitle: { fontSize: 13, fontWeight: '600', color: c.authText },
    supportSub: { fontSize: 11, color: c.authTextSecondary, marginTop: 1 },
    contactBtn: {
      paddingHorizontal: 14, paddingVertical: 8,
      borderRadius: 8,
      borderWidth: 1.5, borderColor: c.turquoise,
      alignItems: 'center', justifyContent: 'center',
    },
    contactText: { fontSize: 13, fontWeight: '600', color: c.turquoiseText },
    version: { textAlign: 'center', fontSize: 12, color: c.turquoiseText, marginTop: 6 },
  });
}

// ─── Main drawer ─────────────────────────────────────────────────────────────
interface PassengerMenuProps {
  visible: boolean;
  onClose: () => void;
  // Fechamento causado por abrir uma página do menu — diferente de fechar de
  // propósito (✕ / toque no overlay). A Home usa isso pra lembrar que o menu
  // estava aberto e reabri-lo quando a página voltar, mesmo padrão de
  // DriverMenu.tsx.
  onNavigate?: () => void;
}

function PassengerMenu({ visible, onClose, onNavigate }: PassengerMenuProps) {
  useHideStatusBarOnVisible(visible);
  const navigation = useNavigation<any>();
  const { user } = useAuth();
  const { colors, theme } = useTheme();
  const styles = useThemedStyles(createStyles);
  // Gold: este painel usa authBg (claro/creme) e NÃO passa por
  // ScreenBackground (é um drawer próprio) — o patch automático de Gold não
  // alcança aqui. Mesmo raciocínio do texto (profileName/itemLabel/
  // supportTitle, já usando authText acima): dourado sobre fundo claro fica
  // ilegível, então estes pontos usam authText só no Gold.
  const accentText = theme === 'gold' ? colors.authText : colors.turquoise;
  // Perfil do passageiro já buscado uma vez por sessão pela Home
  // (passengerService.getMe → passenger.store) — é de onde vem a foto do
  // autocadastro; o User do AuthContext não guarda imagem nenhuma.
  const passengerProfile = usePassengerStore((s) => s.passengerProfile);
  const fotoPerfil = passengerProfile?.profilePhotoUrl ?? null;
  const nomeExibido = passengerProfile?.name ?? user?.name ?? null;
  const unreadNotifications = useAppStore((s) => s.unreadNotifications);
  const slideX = useRef(new Animated.Value(-MENU_W)).current;
  const overlayOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(slideX, { toValue: visible ? 0 : -MENU_W, duration: 270, useNativeDriver: true }),
      Animated.timing(overlayOpacity, { toValue: visible ? 0.55 : 0, duration: 270, useNativeDriver: true }),
    ]).start();
  }, [visible]);

  const nav = (route: string) => {
    (onNavigate ?? onClose)();
    setTimeout(() => navigation.navigate(route), 120);
  };

  return (
    <Modal transparent visible={visible} animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
        <TouchableWithoutFeedback onPress={onClose}>
          <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: '#000', opacity: overlayOpacity }]} />
        </TouchableWithoutFeedback>

        <Animated.View style={[styles.panel, { transform: [{ translateX: slideX }] }]}>
          {/* ── Close button ── */}
          <TouchableOpacity onPress={onClose} style={styles.closeBtn} activeOpacity={0.7}>
            <Text style={styles.closeX}>✕</Text>
          </TouchableOpacity>

          {/* ── Profile card — abre a Central "Meu Perfil" (BR-PERFIL-*),
              não mais direto pra tela de edição (essa agora vive dentro
              dela, junto com telefone/e-mail via OTP, segurança etc.) ── */}
          <TouchableOpacity style={styles.profileCard} onPress={() => nav(Routes.PASSENGER_PROFILE)} activeOpacity={0.85}>
            {/* Foto real do passageiro (selfie do autocadastro, GET
                /passengers/me) — a inicial só entra como fallback pra quem
                ainda não tem foto gravada. */}
            {fotoPerfil ? (
              <Image source={{ uri: fotoPerfil }} style={styles.avatarPhoto} />
            ) : (
              <View style={styles.avatarCircle}>
                <Text style={[styles.avatarLetter, { color: accentText }]}>{(nomeExibido ?? 'U').charAt(0).toUpperCase()}</Text>
              </View>
            )}
            <View style={styles.profileInfo}>
              <Text style={styles.profileName} numberOfLines={1}>
                {(nomeExibido ?? 'Passageiro').toUpperCase()}
              </Text>
              <Text style={styles.profileDetail} numberOfLines={1}>✉  {user?.email ?? ''}</Text>
              <Text style={styles.profileDetail}>☏  {user?.phone ?? ''}</Text>
            </View>
          </TouchableOpacity>

          {/* ── Menu list ── */}
          <ScrollView style={styles.list} showsVerticalScrollIndicator={false} bounces={false}>
            <MenuItem icon="user" label="Meu Perfil" onPress={() => nav(Routes.PASSENGER_PROFILE)} />
            <MenuItem icon="bell" label="Notificações" badge={unreadNotifications} onPress={() => nav(Routes.PASSENGER_NOTIFICATIONS)} />
            <MenuItem icon="clock" label="Histórico" onPress={() => nav(Routes.PASSENGER_HISTORY)} />
            <MenuItem icon="calendar" label="Corridas agendadas" onPress={() => nav(Routes.PASSENGER_SCHEDULED_RIDES)} />
            <MenuItem icon="wallet" label="Carteira" onPress={() => nav(Routes.PASSENGER_WALLET)} />
            <MenuItem icon="card" label="Formas de Pagamento" onPress={() => nav(Routes.PASSENGER_PAYMENTS)} />
            <MenuItem icon="add-user" label="Indicação" onPress={() => nav(Routes.PASSENGER_REFERRALS)} />
            <MenuItem icon="heart" label="Favoritos" onPress={() => nav(Routes.PASSENGER_FAVORITES)} />
            <MenuItem icon="question" label="FAQ" onPress={() => nav(Routes.PASSENGER_FAQ)} />
            <MenuItem icon="shield" label="SOS" onPress={() => nav(Routes.PASSENGER_SOS)} />
            <MenuItem icon="globe" label="Alterar idioma" onPress={() => nav(Routes.PASSENGER_LANGUAGE)} />
            <MenuItem icon="palette" label="Aparência" onPress={() => nav(Routes.THEME_SETTINGS)} />
            <MenuItem icon="lock" label="Segurança" onPress={() => nav(Routes.SECURITY_SETTINGS)} />
            <MenuItem icon="chat" label="Fazer uma reclamação" onPress={() => nav(Routes.PASSENGER_COMPLAINTS)} />
            <MenuItem icon="bag" label="Objetos Perdidos" onPress={() => nav(Routes.PASSENGER_LOST_FOUND)} />
            <MenuItem icon="building" label="Central da Cidade" onPress={() => nav(Routes.PASSENGER_CITY_CENTER)} />
            <MenuItem icon="info" label="Sobre" onPress={() => nav(Routes.PASSENGER_ABOUT)} />
            <View style={styles.divider} />
            <MenuItem icon="trash" label="Excluir conta" onPress={() => nav(Routes.PASSENGER_DELETE_ACCOUNT)} />
            <MenuItem icon="logout" label="Sair" onPress={() => nav(Routes.PASSENGER_LOGOUT)} />
          </ScrollView>

          {/* ── Footer ── */}
          <View style={styles.footer}>
            <View style={styles.supportRow}>
              <MIcon name="headphones" color={colors.turquoise} />
              <View style={{ marginLeft: 10, flex: 1 }}>
                <Text style={styles.supportTitle}>Precisa de ajuda?</Text>
                <Text style={styles.supportSub}>Fale com o suporte 24h</Text>
              </View>
              <TouchableOpacity style={styles.contactBtn} activeOpacity={0.8}>
                <Text style={[styles.contactText, { color: accentText }]}>Contato</Text>
              </TouchableOpacity>
            </View>
            <Text style={[styles.version, { color: accentText }]}>TechDriver v1.0.0</Text>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

export default React.memo(PassengerMenu);
