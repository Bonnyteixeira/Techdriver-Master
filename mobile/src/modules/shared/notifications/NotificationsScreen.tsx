import React, { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput, Animated, RefreshControl, AppState } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { Car, Wallet, Settings, AlertTriangle, Bell, Trash2, Search, X, RotateCw } from 'lucide-react-native';
import { useTheme, ThemeColors, ThemeMode } from '@shared/theme';
import { ScreenBackground, ScreenHeader, LOGO_SAFE_TOP } from '@shared/components';
import { Routes } from '@navigation/routes';
import { getSocket, connectSocket } from '@core/api/socket';
import { useAppStore } from '@store/app.store';
import { useAuth } from '@core/auth/AuthContext';
import { notificationsService, RawNotification } from './notifications.service';

export type NotifType = 'ride' | 'promo' | 'payment' | 'system' | 'alert';

export interface Notif {
  id: string;
  type: NotifType;
  title: string;
  body: string;
  time: string;
  fullDate: string;
  read: boolean;
  senderName: string;
  /** Origem do aviso (ex.: SERVICO_PERSONALIZADO) — o detalhe usa para mostrar um atalho. */
  referenceType?: string | null;
}

// O backend não guarda uma "categoria visual" (ride/promo/payment/system/
// alert) — só `referenceType`, um texto livre por caso de uso real
// (driver_document/motorista_status/motorista_mensagem, ver
// backend/src/motoristas/motoristas.service.ts e driver-documents.service.ts).
// Notificações de corrida (dispatch.service.ts) não setam referenceType, daí
// o fallback pra 'ride' — é o caso mais comum sem marcação própria. Uma
// campanha enviada pelo Painel Master (notification-campaigns) grava
// referenceType='notification_campaign' (ver dispatch() em
// notification-campaigns.service.ts) — mapeada como 'promo' aqui.
function inferType(referenceType: string | null): NotifType {
  switch (referenceType) {
    case 'driver_document': return 'alert';
    case 'motorista_mensagem': return 'alert';
    case 'motorista_status': return 'system';
    case 'progressao': return 'system';
    case 'SERVICO_PERSONALIZADO': return 'system';
    case 'notification_campaign': return 'promo';
    default: return 'ride';
  }
}

function timeAgo(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const min = Math.floor(diffMs / 60000);
  if (min < 1) return 'agora';
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h}h`;
  const d = Math.floor(h / 24);
  if (d === 1) return 'ontem';
  return `${d}d`;
}

function mapNotification(raw: RawNotification): Notif {
  return {
    id: raw.id,
    type: inferType(raw.referenceType),
    title: raw.title,
    body: raw.body,
    time: timeAgo(raw.createdAt),
    fullDate: new Date(raw.createdAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }),
    read: raw.isRead,
    senderName: raw.senderName ?? 'Sistema TechDriver',
    referenceType: raw.referenceType ?? null,
  };
}

export const TYPE_ICON: Record<NotifType, any> = {
  ride: Car, promo: Bell, payment: Wallet, system: Settings, alert: AlertTriangle,
};

export const TYPE_LABEL: Record<NotifType, string> = {
  ride: 'Corrida', promo: 'Aviso', payment: 'Pagamento', system: 'Sistema', alert: 'Alerta',
};

function SkeletonRow({ index }: { index: number }) {
  const { colors, theme } = useTheme();
  const s = createStyles(colors, theme);
  const pulse = useRef(new Animated.Value(0.4)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 650, delay: index * 90, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.4, duration: 650, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, []);

  return (
    <Animated.View style={[s.skeletonRow, { opacity: pulse }]}>
      <View style={s.skeletonIcon} />
      <View style={{ flex: 1 }}>
        <View style={s.skeletonLine} />
        <View style={[s.skeletonLine, { width: '70%', marginTop: 8 }]} />
      </View>
    </Animated.View>
  );
}

export default function NotificationsScreen() {
  const navigation = useNavigation<any>();
  const { colors, theme } = useTheme();
  const s = createStyles(colors, theme);
  const accentText = theme === 'gold' ? colors.authText : colors.turquoiseText;
  const { user } = useAuth();
  const detailRoute = user?.role === 'driver' ? Routes.DRIVER_NOTIFICATION_DETAIL : Routes.PASSENGER_NOTIFICATION_DETAIL;
  const setUnreadNotifications = useAppStore((st) => st.setUnreadNotifications);
  const [notifs, setNotifs] = useState<Notif[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(false);
  const [query, setQuery] = useState('');
  const loadedOnceRef = useRef(false);

  const load = useCallback((opts: { silent?: boolean } = {}) => {
    if (!opts.silent) setLoading(!loadedOnceRef.current);
    setError(false);
    return notificationsService.list({ limit: 50 })
      .then(({ data, meta }) => {
        setNotifs(data.map(mapNotification));
        setUnreadNotifications(meta.unread);
        loadedOnceRef.current = true;
      })
      .catch(() => setError(true))
      .finally(() => {
        setLoading(false);
        setRefreshing(false);
      });
  }, [setUnreadNotifications]);

  useEffect(() => { load(); }, [load]);

  // Cenário 5 — persistência: nada depende do push chegar. Voltar do
  // background/dias offline sempre resincroniza com o banco (fonte real).
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active' && loadedOnceRef.current) load({ silent: true });
    });
    return () => sub.remove();
  }, [load]);

  // Cenário 1 — app aberto: atualiza a lista na hora, sem esperar reabrir a
  // tela (mesma conexão de usePushNotifications.ts/useRideSocket.ts).
  useEffect(() => {
    const socket = getSocket();
    connectSocket();
    const handleNew = (raw: RawNotification) => {
      setNotifs((prev) => (prev.some((n) => n.id === raw.id) ? prev : [mapNotification(raw), ...prev]));
    };
    socket.on('notification.new', handleNew);
    return () => { socket.off('notification.new', handleNew); };
  }, []);

  const unreadCount = notifs.filter((n) => !n.read).length;
  const readCount = notifs.length - unreadCount;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return notifs;
    return notifs.filter((n) => n.title.toLowerCase().includes(q) || n.body.toLowerCase().includes(q));
  }, [notifs, query]);

  const openNotif = (n: Notif) => {
    if (!n.read) {
      setNotifs((prev) => prev.map((x) => (x.id === n.id ? { ...x, read: true } : x)));
      setUnreadNotifications(Math.max(0, unreadCount - 1));
      notificationsService.markRead(n.id).catch(() => {});
    }
    navigation.navigate(detailRoute, { notif: { ...n, read: true } });
  };

  const markAllRead = () => {
    setNotifs((prev) => prev.map((n) => ({ ...n, read: true })));
    setUnreadNotifications(0);
    notificationsService.markAllRead().catch(() => {});
  };

  const deleteRead = () => {
    setNotifs((prev) => prev.filter((n) => !n.read));
    notificationsService.deleteRead().catch(() => {});
  };

  // Segurar em cima da mensagem e excluí-la — igual apps modernos de e-mail.
  const deleteOne = (n: Notif) => {
    setNotifs((prev) => prev.filter((x) => x.id !== n.id));
    if (!n.read) setUnreadNotifications(Math.max(0, unreadCount - 1));
    notificationsService.deleteOne(n.id).catch(() => {});
  };

  return (
    <ScreenBackground>
    <SafeAreaView style={s.container}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={s.scroll}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={colors.turquoise} />}
      >
        <ScreenHeader
          title="Notificações"
          subtitle="Fique por dentro de tudo que acontece."
          onBack={() => navigation.goBack()}
          right={
            <TouchableOpacity onPress={markAllRead} disabled={unreadCount === 0} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
              <Text style={[s.markAllText, unreadCount === 0 && { opacity: 0.3 }]}>Ler todas</Text>
            </TouchableOpacity>
          }
        />

        <View style={s.searchBox}>
          <Search size={16} color={colors.authPlaceholder} />
          <TextInput
            style={s.searchInput}
            placeholder="Pesquisar notificações..."
            placeholderTextColor={colors.authPlaceholder}
            value={query}
            onChangeText={setQuery}
            returnKeyType="search"
          />
          {query.length > 0 && (
            <TouchableOpacity onPress={() => setQuery('')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <X size={15} color={colors.authPlaceholder} />
            </TouchableOpacity>
          )}
        </View>

        <View style={s.countersRow}>
          <View style={s.counterCard}>
            <Text style={[s.counterValue, { color: accentText }]}>{unreadCount}</Text>
            <Text style={s.counterLabel}>Não Lidas</Text>
          </View>
          <View style={s.counterCard}>
            <Text style={s.counterValue}>{readCount}</Text>
            <Text style={s.counterLabel}>Lidas</Text>
          </View>
          <View style={s.counterCard}>
            <Text style={s.counterValue}>{notifs.length}</Text>
            <Text style={s.counterLabel}>Total</Text>
          </View>
        </View>

        {readCount > 0 && (
          <TouchableOpacity style={s.deleteReadRow} onPress={deleteRead} activeOpacity={0.7} hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}>
            <Trash2 size={13} color={colors.authTextSecondary} />
            <Text style={s.deleteReadText}>Excluir lidas ({readCount})</Text>
          </TouchableOpacity>
        )}

        {loading && (
          <View>
            {[0, 1, 2, 3].map((i) => <SkeletonRow key={i} index={i} />)}
          </View>
        )}

        {!loading && error && (
          <View style={s.empty}>
            <View style={s.emptyIcon}><AlertTriangle size={22} color={colors.error} /></View>
            <Text style={s.emptyTitle}>Não deu pra carregar</Text>
            <Text style={s.emptyBody}>Verifique sua conexão e tente de novo.</Text>
            <TouchableOpacity style={s.retryBtn} onPress={() => load()} activeOpacity={0.8}>
              <RotateCw size={14} color={colors.black} />
              <Text style={s.retryText}>Tentar novamente</Text>
            </TouchableOpacity>
          </View>
        )}

        {!loading && !error && notifs.length === 0 && (
          <View style={s.empty}>
            <View style={s.emptyIcon}><Bell size={22} color={colors.authTextSecondary} /></View>
            <Text style={s.emptyTitle}>Você ainda não possui notificações.</Text>
          </View>
        )}

        {!loading && !error && notifs.length > 0 && filtered.length === 0 && (
          <View style={s.empty}>
            <Text style={s.emptyBody}>Nenhum resultado pra "{query}".</Text>
          </View>
        )}

        {!loading && !error && filtered.length > 0 && (
          <View>
            {filtered.map((n, i) => {
              const Icon = TYPE_ICON[n.type];
              return (
                <TouchableOpacity
                  key={n.id}
                  onPress={() => openNotif(n)}
                  onLongPress={() => deleteOne(n)}
                  delayLongPress={350}
                  activeOpacity={0.6}
                  style={[s.row, i < filtered.length - 1 && s.rowBorder, n.read && s.rowRead]}
                >
                  <View style={[s.iconWrap, n.read && s.iconWrapRead]}>
                    <Icon size={16} color={n.read ? colors.authPlaceholder : colors.authTextSecondary} />
                  </View>
                  <View style={s.body}>
                    <View style={s.titleRow}>
                      <Text style={s.title} numberOfLines={1}>{n.title}</Text>
                      <Text style={s.time}>{n.time}</Text>
                    </View>
                    <Text style={s.text} numberOfLines={2}>{n.body}</Text>
                    <Text style={[s.status, n.read ? s.statusRead : s.statusUnread]}>{n.read ? 'Lida' : 'Não Lida'}</Text>
                  </View>
                  {!n.read && <View style={s.unreadDot} />}
                </TouchableOpacity>
              );
            })}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
    </ScreenBackground>
  );
}

function createStyles(c: ThemeColors, theme: ThemeMode) {
  const textColor = theme === 'gold' ? c.authText : c.text;
  const accentText = theme === 'gold' ? c.authText : c.turquoiseText;
  return StyleSheet.create({
    container: { flex: 1 },
    scroll: { paddingHorizontal: 20, paddingTop: LOGO_SAFE_TOP + 28, paddingBottom: 40 },

    markAllText: { fontSize: 13, color: accentText, fontWeight: '600' },

    searchBox: {
      flexDirection: 'row', alignItems: 'center', gap: 8,
      backgroundColor: c.authSurface + 'B3',
      borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, borderColor: c.text + '14',
      paddingHorizontal: 14, height: 44, marginTop: 20, marginBottom: 14,
    },
    searchInput: { flex: 1, fontSize: 14, color: c.black, padding: 0 },

    countersRow: { flexDirection: 'row', gap: 10, marginBottom: 16 },
    counterCard: {
      flex: 1, alignItems: 'center', paddingVertical: 12, borderRadius: 16,
      backgroundColor: c.authSurface + 'A8', borderWidth: StyleSheet.hairlineWidth, borderColor: c.text + '10',
    },
    counterValue: { fontSize: 18, fontWeight: '800', color: c.black, marginBottom: 2 },
    counterLabel: { fontSize: 10, color: c.authTextSecondary, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.3 },

    deleteReadRow: {
      flexDirection: 'row', alignItems: 'center', gap: 6,
      alignSelf: 'flex-end', marginBottom: 12,
    },
    deleteReadText: { fontSize: 12, color: c.authTextSecondary, fontWeight: '500' },

    empty: { alignItems: 'center', paddingTop: 40, paddingBottom: 20 },
    emptyIcon: {
      width: 52, height: 52, borderRadius: 26,
      backgroundColor: c.authSurface + 'B3',
      alignItems: 'center', justifyContent: 'center', marginBottom: 16,
    },
    emptyTitle: { fontSize: 16, fontWeight: '700', color: textColor, marginBottom: 6, textAlign: 'center' },
    emptyBody: { fontSize: 13, color: c.authTextSecondary, textAlign: 'center' },
    retryBtn: {
      flexDirection: 'row', alignItems: 'center', gap: 8,
      backgroundColor: c.turquoise, paddingHorizontal: 18, paddingVertical: 10,
      borderRadius: 14, marginTop: 16,
    },
    retryText: { fontSize: 13, fontWeight: '700', color: c.black },

    skeletonRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 16 },
    skeletonIcon: { width: 32, height: 32, borderRadius: 16, backgroundColor: c.authSurface, marginRight: 12 },
    skeletonLine: { height: 10, borderRadius: 5, backgroundColor: c.authSurface, width: '90%' },

    row: {
      flexDirection: 'row', alignItems: 'flex-start',
      paddingVertical: 16,
    },
    rowBorder: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.text + '14' },
    // Efeito "lida" — perde um pouco de peso visual, mas continua legível
    // (a distinção principal vem da cor do título/corpo, não só opacidade).
    rowRead: { opacity: 0.7 },

    iconWrap: {
      width: 32, height: 32, borderRadius: 16,
      backgroundColor: c.authBg + '60',
      alignItems: 'center', justifyContent: 'center',
      marginRight: 12, flexShrink: 0, marginTop: 1,
    },
    iconWrapRead: { backgroundColor: 'transparent' },
    body: { flex: 1 },
    titleRow: { flexDirection: 'row', alignItems: 'baseline', marginBottom: 3 },
    // Texto da mensagem sempre em preto (fixo, não muda por tema) — negrito
    // no título. Lida x não lida se distingue pela opacidade da linha
    // (rowRead acima), não mais pela cor do texto.
    title: { flex: 1, fontSize: 14, fontWeight: '700', color: c.black, marginRight: 8 },
    time: { fontSize: 11, color: c.authPlaceholder, flexShrink: 0 },
    text: { fontSize: 13, color: c.black, lineHeight: 18 },
    status: { fontSize: 10, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.4, marginTop: 5 },
    statusUnread: { color: accentText },
    statusRead: { color: c.authPlaceholder },
    unreadDot: {
      width: 6, height: 6, borderRadius: 3, backgroundColor: c.turquoise,
      marginLeft: 8, marginTop: 6, flexShrink: 0,
    },
  });
}
