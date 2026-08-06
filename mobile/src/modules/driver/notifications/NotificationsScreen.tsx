import React, { useEffect, useState, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useTheme, ThemeColors } from '@shared/theme';
import { ScreenBackground } from '@shared/components';
import { api } from '@core/api/axios';
import { Endpoints } from '@core/api/endpoints';

type NotifType = 'ride' | 'promo' | 'payment' | 'system' | 'alert';
type Filter = 'all' | 'unread' | 'ride' | 'payment';

interface Notif {
  id: string;
  type: NotifType;
  title: string;
  body: string;
  time: string;
  read: boolean;
}

interface RawNotification {
  id: string;
  title: string;
  body: string;
  isRead: boolean;
  referenceType: string | null;
  createdAt: string;
}

// O backend não guarda uma "categoria visual" (ride/promo/payment/system/
// alert) — só `referenceType`, um texto livre por caso de uso real
// (driver_document/motorista_status/motorista_mensagem, ver
// backend/src/motoristas/motoristas.service.ts e driver-documents.service.ts).
// Notificações de corrida (dispatch.service.ts) não setam referenceType, daí
// o fallback pra 'ride' — é o caso mais comum sem marcação própria.
function inferType(referenceType: string | null): NotifType {
  switch (referenceType) {
    case 'driver_document': return 'alert';
    case 'motorista_mensagem': return 'alert';
    case 'motorista_status': return 'system';
    default: return 'ride';
  }
}

function timeAgo(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const min = Math.floor(diffMs / 60000);
  if (min < 1) return 'agora';
  if (min < 60) return `${min} min atrás`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h}h atrás`;
  const d = Math.floor(h / 24);
  if (d === 1) return 'Ontem';
  return `${d} dias atrás`;
}

function mapNotification(raw: RawNotification): Notif {
  return {
    id: raw.id,
    type: inferType(raw.referenceType),
    title: raw.title,
    body: raw.body,
    time: timeAgo(raw.createdAt),
    read: raw.isRead,
  };
}

const FILTERS: { key: Filter; label: string }[] = [
  { key: 'all',     label: 'Todas'     },
  { key: 'unread',  label: 'Não lidas' },
  { key: 'ride',    label: 'Corridas'  },
  { key: 'payment', label: 'Pagamentos'},
];

const TYPE_LABEL: Record<NotifType, string> = {
  ride:    'Corrida',
  promo:   'Promoção',
  payment: 'Pagamento',
  system:  'Sistema',
  alert:   'Alerta',
};

export default function NotificationsScreen() {
  const navigation = useNavigation<any>();
  const { colors } = useTheme();
  const s = createStyles(colors);
  const [notifs, setNotifs] = useState<Notif[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<Filter>('all');

  const load = useCallback(() => {
    setLoading(true);
    api.get(Endpoints.NOTIFICATIONS, { params: { limit: 50 } })
      .then(({ data }) => setNotifs((data.data as RawNotification[]).map(mapNotification)))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { load(); }, [load]);

  const TYPE_COLOR: Record<NotifType, string> = {
    ride:    colors.pinOrigin,
    promo:   colors.turquoise,
    payment: colors.success,
    system:  colors.warning,
    alert:   colors.error,
  };

  const filtered = notifs.filter((n) => {
    if (filter === 'unread')  return !n.read;
    if (filter === 'ride')    return n.type === 'ride';
    if (filter === 'payment') return n.type === 'payment';
    return true;
  });

  const unreadCount = notifs.filter((n) => !n.read).length;

  const markRead = (id: string) => {
    setNotifs((prev) => prev.map((n) => n.id === id ? { ...n, read: true } : n));
    api.post(Endpoints.NOTIFICATION_READ(id)).catch(() => {});
  };

  const markAllRead = () => {
    setNotifs((prev) => prev.map((n) => ({ ...n, read: true })));
    api.post(Endpoints.NOTIFICATIONS_READ_ALL).catch(() => {});
  };

  return (
    <ScreenBackground>
    <SafeAreaView style={s.container}>
      <View style={s.header}>
        <TouchableOpacity style={s.backBtn} onPress={() => navigation.goBack()}>
          <Text style={s.backText}>‹</Text>
        </TouchableOpacity>
        <View style={s.headerCenter}>
          <Text style={s.headerTitle}>Notificações</Text>
          {unreadCount > 0 && (
            <View style={s.headerBadge}>
              <Text style={s.headerBadgeText}>{unreadCount}</Text>
            </View>
          )}
        </View>
        <TouchableOpacity onPress={markAllRead} disabled={unreadCount === 0}>
          <Text style={[s.markAllText, unreadCount === 0 && { opacity: 0.3 }]}>Ler todas</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={s.filtersScroll}
        contentContainerStyle={s.filtersContent}
      >
        {FILTERS.map((f) => (
          <TouchableOpacity
            key={f.key}
            style={[s.filterBtn, filter === f.key && s.filterBtnActive]}
            onPress={() => setFilter(f.key)}
            activeOpacity={0.8}
          >
            <Text style={[s.filterText, filter === f.key && s.filterTextActive]}>
              {f.label}
              {f.key === 'unread' && unreadCount > 0 ? ` (${unreadCount})` : ''}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={s.list}>
        {loading && (
          <View style={s.empty}><ActivityIndicator color={colors.turquoise} /></View>
        )}

        {!loading && filtered.length === 0 && (
          <View style={s.empty}>
            <View style={s.emptyIcon}><View style={s.emptyIconDot} /></View>
            <Text style={s.emptyTitle}>Nenhuma notificação</Text>
            <Text style={s.emptyBody}>Você está em dia com tudo!</Text>
          </View>
        )}

        {filtered.map((n) => (
          <TouchableOpacity
            key={n.id}
            style={[s.card, !n.read && s.cardUnread]}
            onPress={() => markRead(n.id)}
            activeOpacity={0.8}
          >
            {!n.read && <View style={s.unreadDot} />}
            <View style={[s.iconWrap, { backgroundColor: TYPE_COLOR[n.type] + '18', borderColor: TYPE_COLOR[n.type] + '35' }]}>
              <View style={[s.iconDot, { backgroundColor: TYPE_COLOR[n.type] }]} />
            </View>
            <View style={s.cardBody}>
              <View style={s.cardTitleRow}>
                <Text style={s.cardTitle} numberOfLines={1}>{n.title}</Text>
                <Text style={s.cardTime}>{n.time}</Text>
              </View>
              <Text style={s.cardBodyText} numberOfLines={2}>{n.body}</Text>
              <View style={[s.typePill, { borderColor: TYPE_COLOR[n.type] + '40' }]}>
                <Text style={[s.typePillText, { color: TYPE_COLOR[n.type] }]}>
                  {TYPE_LABEL[n.type]}
                </Text>
              </View>
            </View>
          </TouchableOpacity>
        ))}
      </ScrollView>
    </SafeAreaView>
    </ScreenBackground>
  );
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    container: { flex: 1 },

    header: {
      flexDirection: 'row', alignItems: 'center',
      paddingHorizontal: 20, paddingVertical: 14,
      borderBottomWidth: 1, borderBottomColor: c.authBorder,
      backgroundColor: c.authSurface,
    },
    backBtn: { padding: 4 },
    backText: { fontSize: 28, color: c.text, lineHeight: 32 },
    headerCenter: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
    headerTitle: { fontSize: 17, fontWeight: '700', color: c.text },
    headerBadge: {
      backgroundColor: c.error, borderRadius: 10,
      minWidth: 20, height: 20, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5,
    },
    headerBadgeText: { fontSize: 11, fontWeight: '700', color: c.text },
    markAllText: { fontSize: 13, color: c.turquoise, fontWeight: '600' },

    filtersScroll: { borderBottomWidth: 1, borderBottomColor: c.authBorder },
    filtersContent: { paddingHorizontal: 20, paddingVertical: 12, gap: 8 },
    filterBtn: {
      paddingHorizontal: 16, paddingVertical: 7, borderRadius: 20,
      borderWidth: 1, borderColor: c.authBorder, backgroundColor: c.authSurface,
    },
    filterBtnActive: { borderColor: c.turquoise, backgroundColor: c.turquoise + '15' },
    filterText: { fontSize: 13, color: c.authTextSecondary, fontWeight: '500' },
    filterTextActive: { color: c.turquoise, fontWeight: '700' },

    list: { padding: 16, gap: 10, paddingBottom: 32 },

    empty: { alignItems: 'center', paddingTop: 60 },
    emptyIcon: {
      width: 56, height: 56, borderRadius: 28,
      backgroundColor: c.authSurface, borderWidth: 1, borderColor: c.authBorder,
      alignItems: 'center', justifyContent: 'center', marginBottom: 16,
    },
    emptyIconDot: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: c.authTextSecondary },
    emptyTitle: { fontSize: 16, fontWeight: '700', color: c.text, marginBottom: 6 },
    emptyBody: { fontSize: 13, color: c.authTextSecondary },

    card: {
      flexDirection: 'row', alignItems: 'flex-start',
      backgroundColor: c.authSurface,
      borderRadius: 14, borderWidth: 1, borderColor: c.authBorder,
      padding: 14, position: 'relative',
    },
    cardUnread: { borderColor: c.turquoise + '30', backgroundColor: c.turquoise + '06' },
    unreadDot: {
      position: 'absolute', top: 14, left: 8,
      width: 6, height: 6, borderRadius: 3, backgroundColor: c.turquoise,
    },
    iconWrap: {
      width: 40, height: 40, borderRadius: 12,
      borderWidth: 1, alignItems: 'center', justifyContent: 'center',
      marginRight: 12, flexShrink: 0,
    },
    iconDot: { width: 14, height: 14, borderRadius: 7 },
    cardBody: { flex: 1 },
    cardTitleRow: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 4 },
    cardTitle: { flex: 1, fontSize: 14, fontWeight: '700', color: c.text, marginRight: 8 },
    cardTime: { fontSize: 11, color: c.authPlaceholder, flexShrink: 0, marginTop: 1 },
    cardBodyText: { fontSize: 13, color: c.authTextSecondary, lineHeight: 19, marginBottom: 8 },
    typePill: {
      alignSelf: 'flex-start', borderWidth: 1, borderRadius: 8,
      paddingHorizontal: 8, paddingVertical: 2,
    },
    typePillText: { fontSize: 10, fontWeight: '700' },
  });
}
