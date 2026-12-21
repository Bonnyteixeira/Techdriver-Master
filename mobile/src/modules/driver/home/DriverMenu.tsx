import React, { useEffect, useRef } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, Modal, Image,
  Animated, ScrollView, Dimensions, TouchableWithoutFeedback,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useThemedStyles, useTheme, ThemeColors } from '@shared/theme';
import { Routes } from '@navigation/routes';
import { useAuth } from '@core/auth/AuthContext';
import { useLanguage } from '@core/localization/LanguageContext';
import { useAppStore } from '@store/app.store';
import { useDriverStore } from '../store/driver.store';
import { useHideStatusBarOnVisible } from '@shared/hooks/useHideStatusBarOnVisible';

const { width: SW } = Dimensions.get('window');
const MENU_W = Math.min(SW * 0.82, 340);

// ─── Icon components ────────────────────────────────────────────────────────
function MIcon({ name, color }: { name: string; color?: string }) {
  const { colors } = useTheme();
  const c = color ?? colors.turquoise;
  const bw = 1.5;
  const S = 20;

  switch (name) {
    case 'services':
      return (
        <View style={{ width: S, height: S, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: 17, height: 17, borderRadius: 8.5, borderWidth: bw, borderColor: c, alignItems: 'center', justifyContent: 'center' }}>
            <View style={{ width: bw, height: 8, backgroundColor: c }} />
            <View style={{ position: 'absolute', width: 8, height: bw, backgroundColor: c }} />
          </View>
        </View>
      );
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
    case 'car':
      return (
        <View style={{ width: S, height: S, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ position: 'absolute', top: 3, left: 3, width: 13, height: 6, borderTopLeftRadius: 3, borderTopRightRadius: 3, borderWidth: bw, borderBottomWidth: 0, borderColor: c }} />
          <View style={{ width: 18, height: 7, borderRadius: 2, borderWidth: bw, borderColor: c, marginTop: 4 }} />
          <View style={{ flexDirection: 'row', justifyContent: 'space-around', width: 14, marginTop: 1 }}>
            <View style={{ width: 5, height: 5, borderRadius: 2.5, borderWidth: bw, borderColor: c }} />
            <View style={{ width: 5, height: 5, borderRadius: 2.5, borderWidth: bw, borderColor: c }} />
          </View>
        </View>
      );
    case 'chart':
      return (
        <View style={{ width: S, height: S, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: 2, paddingBottom: 2 }}>
          <View style={{ width: 4, height: 7, borderWidth: bw, borderColor: c }} />
          <View style={{ width: 4, height: 11, borderWidth: bw, borderColor: c }} />
          <View style={{ width: 4, height: 16, borderWidth: bw, borderColor: c }} />
          <View style={{ width: 4, height: 9, borderWidth: bw, borderColor: c }} />
        </View>
      );
    case 'trophy':
      return (
        <View style={{ width: S, height: S, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: 12, height: 9, borderBottomLeftRadius: 6, borderBottomRightRadius: 6, borderWidth: bw, borderColor: c }} />
          <View style={{ position: 'absolute', top: 4, left: 1, width: 4, height: 5, borderTopLeftRadius: 3, borderBottomLeftRadius: 3, borderWidth: bw, borderRightWidth: 0, borderColor: c }} />
          <View style={{ position: 'absolute', top: 4, right: 1, width: 4, height: 5, borderTopRightRadius: 3, borderBottomRightRadius: 3, borderWidth: bw, borderLeftWidth: 0, borderColor: c }} />
          <View style={{ width: bw, height: 4, backgroundColor: c }} />
          <View style={{ width: 9, height: bw, backgroundColor: c, borderRadius: 1 }} />
        </View>
      );
    case 'doc':
      return (
        <View style={{ width: S, height: S, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: 13, height: 17, borderRadius: 2, borderWidth: bw, borderColor: c, padding: 3 }}>
            <View style={{ width: '90%', height: bw, backgroundColor: c, marginBottom: 3 }} />
            <View style={{ width: '70%', height: bw, backgroundColor: c, marginBottom: 3 }} />
            <View style={{ width: '90%', height: bw, backgroundColor: c }} />
          </View>
        </View>
      );
    case 'bank':
      return (
        <View style={{ width: S, height: S, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: 17, height: 2, backgroundColor: c, borderRadius: 1, marginBottom: 2 }} />
          <View style={{ flexDirection: 'row', gap: 4, flex: 1, alignItems: 'flex-end', marginBottom: 1 }}>
            <View style={{ width: 2, height: 8, backgroundColor: c }} />
            <View style={{ width: 2, height: 8, backgroundColor: c }} />
            <View style={{ width: 2, height: 8, backgroundColor: c }} />
          </View>
          <View style={{ width: 17, height: 2, backgroundColor: c, borderRadius: 1 }} />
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
    case 'sound':
      return (
        <View style={{ width: S, height: S, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: 2 }}>
          <View style={{ width: 3, height: 8, borderRadius: 1.5, backgroundColor: c }} />
          <View style={{ width: 3, height: 16, borderRadius: 1.5, backgroundColor: c }} />
          <View style={{ width: 3, height: 11, borderRadius: 1.5, backgroundColor: c }} />
          <View style={{ width: 3, height: 15, borderRadius: 1.5, backgroundColor: c }} />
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
    editBtn: {
      width: 32, height: 32, borderRadius: 8,
      backgroundColor: c.authBorder,
      alignItems: 'center', justifyContent: 'center',
    },
    editIcon: { fontSize: 16, color: c.turquoiseText },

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
interface DriverMenuProps {
  visible: boolean;
  onClose: () => void;
  // Fechamento causado por abrir uma página do menu — diferente de fechar de
  // propósito (✕ / toque no overlay). A Home usa isso pra lembrar que o menu
  // estava aberto e reabri-lo quando a página voltar (setinha / botão físico
  // de voltar); sem isso, a única saída de qualquer página do menu era cair
  // direto no mapa e ter que abrir o menu de novo pra ir pra próxima.
  onNavigate?: () => void;
}

function DriverMenu({ visible, onClose, onNavigate }: DriverMenuProps) {
  useHideStatusBarOnVisible(visible);
  const navigation = useNavigation<any>();
  const { user } = useAuth();
  const { t } = useLanguage();
  const { colors, theme } = useTheme();
  const styles = useThemedStyles(createStyles);
  // Gold: este painel usa authBg (claro/creme) e NÃO passa por
  // ScreenBackground (é um drawer próprio) — então o patch automático de
  // Gold não alcança aqui. Mesmo raciocínio de PassengerMenu: texto dourado
  // sobre fundo claro fica ilegível, então esses pontos usam authText só
  // no Gold, preservando o acento normal nos outros 2 temas.
  const accentText = theme === 'gold' ? colors.authText : colors.turquoise;
  const unreadNotifications = useAppStore((s) => s.unreadNotifications);
  // Perfil do motorista já buscado uma vez por sessão pela Home
  // (motoristaService.getMe → driver.store) — é de onde vem a foto do
  // autocadastro; o User do AuthContext não guarda imagem nenhuma.
  const driverProfile = useDriverStore((s) => s.driverProfile);
  const fotoPerfil = driverProfile?.profilePhotoUrl ?? null;
  const nomeExibido = driverProfile?.name ?? user?.name ?? null;
  const slideX = useRef(new Animated.Value(-MENU_W)).current;
  const overlayOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(slideX, { toValue: visible ? 0 : -MENU_W, duration: 270, useNativeDriver: true }),
      Animated.timing(overlayOpacity, { toValue: visible ? 0.55 : 0, duration: 270, useNativeDriver: true }),
    ]).start();
  }, [visible]);

  const nav = (route: string) => {
    // Fecha o painel antes de navegar (o Modal é uma janela nativa por cima
    // de tudo — sem isso a tela nova entraria por trás dele), mas avisa a Home
    // que foi saída por navegação, pra o menu voltar ao voltar.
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

          {/* ── Profile card ── */}
          <View style={styles.profileCard}>
            {/* Foto real do motorista (selfie do autocadastro, GET
                /motoristas/me) — a inicial só entra como fallback pra quem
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
                {(nomeExibido ?? 'Motorista').toUpperCase()}
              </Text>
              <Text style={styles.profileDetail} numberOfLines={1}>✉  {user?.email ?? ''}</Text>
              <Text style={styles.profileDetail}>☏  {user?.phone ?? ''}</Text>
            </View>
            <TouchableOpacity style={styles.editBtn} onPress={() => nav(Routes.DRIVER_EDIT_PROFILE)} activeOpacity={0.75}>
              <Text style={[styles.editIcon, { color: accentText }]}>✎</Text>
            </TouchableOpacity>
          </View>

          {/* ── Menu list ── */}
          <ScrollView style={styles.list} showsVerticalScrollIndicator={false} bounces={false}>
            <MenuItem icon="bell" label={t('menu.notifications')} badge={unreadNotifications} onPress={() => nav(Routes.DRIVER_NOTIFICATIONS)} />
            <MenuItem icon="clock" label={t('menu.history')} onPress={() => nav(Routes.DRIVER_HISTORY)} />
            <MenuItem icon="chat" label={t('menu.pendingRatings')} onPress={() => nav(Routes.DRIVER_RATE_PASSENGER_LATER)} />
            <MenuItem icon="wallet" label={t('menu.wallet')} onPress={() => nav(Routes.DRIVER_WALLET)} />
            <MenuItem icon="card" label={t('menu.planPayments')} onPress={() => nav(Routes.DRIVER_PLAN_AND_PAYMENTS)} />
            <MenuItem icon="services" label={t('menu.myServices')} onPress={() => nav(Routes.DRIVER_MY_SERVICES)} />
            <MenuItem icon="add-user" label={t('menu.referrals')} onPress={() => nav(Routes.DRIVER_REFERRALS)} />
            <MenuItem icon="car" label={t('menu.vehicleInfo')} onPress={() => nav(Routes.DRIVER_VEHICLE)} />
            <MenuItem icon="chart" label={t('menu.earnings')} onPress={() => nav(Routes.DRIVER_EARNINGS)} />
            <MenuItem icon="trophy" label={t('menu.progression')} onPress={() => nav(Routes.DRIVER_PROGRESSION)} />
          <MenuItem icon="chart" label={t('menu.performance')} onPress={() => nav(Routes.DRIVER_PERFORMANCE)} />
            <MenuItem icon="doc" label={t('menu.documents')} onPress={() => nav(Routes.DRIVER_DOCUMENTS)} />
            <MenuItem icon="question" label={t('menu.faq')} onPress={() => nav(Routes.DRIVER_FAQ)} />
            <MenuItem icon="shield" label={t('menu.sos')} onPress={() => nav(Routes.DRIVER_SOS)} />
            <MenuItem icon="globe" label={t('menu.language')} onPress={() => nav(Routes.DRIVER_LANGUAGE)} />
            <MenuItem icon="palette" label={t('menu.appearance')} onPress={() => nav(Routes.THEME_SETTINGS)} />
            <MenuItem icon="lock" label={t('menu.security')} onPress={() => nav(Routes.SECURITY_SETTINGS)} />
            <MenuItem icon="sound" label={t('menu.notificationSound')} onPress={() => nav(Routes.DRIVER_SOUND_GALLERY)} />
            <MenuItem icon="bank" label={t('menu.paymentMethods')} onPress={() => nav(Routes.DRIVER_PAYMENT_METHODS)} />
            <MenuItem icon="chat" label={t('menu.complaint')} onPress={() => nav(Routes.DRIVER_COMPLAINTS)} />
            <MenuItem icon="doc" label={t('menu.lostFound')} onPress={() => nav(Routes.DRIVER_LOST_ITEMS)} />
            <MenuItem icon="info" label={t('menu.about')} onPress={() => nav(Routes.DRIVER_ABOUT)} />
            <View style={styles.divider} />
            <MenuItem icon="trash" label={t('menu.deleteAccount')} onPress={() => nav(Routes.DRIVER_DELETE_ACCOUNT)} />
            <MenuItem icon="logout" label={t('menu.logout')} onPress={() => nav(Routes.DRIVER_LOGOUT)} />
          </ScrollView>

          {/* ── Footer ── */}
          <View style={styles.footer}>
            <View style={styles.supportRow}>
              <MIcon name="headphones" color={colors.turquoise} />
              <View style={{ marginLeft: 10, flex: 1 }}>
                <Text style={styles.supportTitle}>{t('menu.needHelp')}</Text>
                <Text style={styles.supportSub}>{t('menu.support24h')}</Text>
              </View>
              <TouchableOpacity style={styles.contactBtn} activeOpacity={0.8}>
                <Text style={[styles.contactText, { color: accentText }]}>{t('menu.contact')}</Text>
              </TouchableOpacity>
            </View>
            <Text style={[styles.version, { color: accentText }]}>TechDriver v1.0.0</Text>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

export default React.memo(DriverMenu);
