import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useTheme, ThemeColors, useThemedStyles } from '@shared/theme';

type NotifType = 'ride' | 'promo' | 'payment' | 'system';
type Filter = 'all' | 'unread' | 'ride' | 'promo';

interface Notif {
  id: string;
  type: NotifType;
  title: string;
  body: string;
  time: string;
  read: boolean;
}

const INITIAL: Notif[] = [
  { id: '1', type: 'ride',    title: 'Motorista a caminho!',              body: 'Carlos Silva aceitou sua corrida e está a 4 min do seu local.', time: '2 min atrás',   read: false },
  { id: '2', type: 'payment', title: 'Cashback creditado',                body: 'R$ 5,00 de cashback foi adicionado à sua carteira TechDriver.', time: '1h atrás',      read: false },
  { id: '3', type: 'promo',   title: '20% off na próxima corrida!',       body: 'Use o código TECH20 até sexta-feira e economize na sua próxima viagem.', time: '3h atrás',  read: false },
  { id: '4', type: 'system',  title: 'Avaliação atualizada',              body: 'Sua avaliação subiu para 4.9 estrelas. Continue assim!',       time: 'Ontem',        read: true  },
  { id: '5', type: 'payment', title: 'Recarga aprovada',                  body: 'Recarga de R$ 50,00 via Pix foi creditada com sucesso.',        time: 'Ontem',        read: true  },
  { id: '6', type: 'promo',   title: 'Indique e ganhe R$ 20,00',          body: 'Convide amigos para o TechDriver e ganhe bônus para cada indicação aprovada.', time: '2 dias atrás', read: true },
  { id: '7', type: 'ride',    title: 'Avalie sua corrida',                body: 'Como foi sua corrida com Carlos Silva? Deixe uma avaliação.',   time: '2 dias atrás', read: true  },
  { id: '8', type: 'system',  title: 'TechDriver v2.1 disponível',        body: 'Nova versão com melhorias de desempenho e novas funcionalidades.', time: '3 dias atrás', read: true },
];

const FILTERS: { key: Filter; label: string }[] = [
  { key: 'all',    label: 'Todas'      },
  { key: 'unread', label: 'Não lidas'  },
  { key: 'ride',   label: 'Corridas'   },
  { key: 'promo',  label: 'Promoções'  },
];

const TYPE_LABEL: Record<NotifType, string> = {
  ride:    'Corrida',
  promo:   'Promoção',
  payment: 'Pagamento',
  system:  'Sistema',
};

export default function NotificationsScreen() {
  const navigation = useNavigation<any>();
  const { colors } = useTheme();
  const s = createStyles(colors);
  const [notifs, setNotifs] = useState(INITIAL);
  const [filter, setFilter] = useState<Filter>('all');

  const TYPE_COLOR: Record<NotifType, string> = {
    ride:    colors.pinOrigin,
    promo:   colors.turquoise,
    payment: colors.success,
    system:  colors.warning,
  };

  const filtered = notifs.filter((n) => {
    if (filter === 'unread') return !n.read;
    if (filter === 'ride')   return n.type === 'ride';
    if (filter === 'promo')  return n.type === 'promo';
    return true;
  });

  const unreadCount = notifs.filter((n) => !n.read).length;

  const markRead = (id: string) =>
    setNotifs((prev) => prev.map((n) => n.id === id ? { ...n, read: true } : n));

  const markAllRead = () =>
    setNotifs((prev) => prev.map((n) => ({ ...n, read: true })));

  return (
    <SafeAreaView style={s.container}>
      {/* Header */}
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

      {/* Filters */}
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

      {/* List */}
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={s.list}>
        {filtered.length === 0 && (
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
              <Text style={s.cardBody2} numberOfLines={2}>{n.body}</Text>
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
  );
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: c.authBg },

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
      minWidth: 20, height: 20, alignItems: 'center', justifyContent: 'center',
      paddingHorizontal: 5,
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
    cardBody2: { fontSize: 13, color: c.authTextSecondary, lineHeight: 19, marginBottom: 8 },
    typePill: {
      alignSelf: 'flex-start',
      borderWidth: 1, borderRadius: 8,
      paddingHorizontal: 8, paddingVertical: 2,
    },
    typePillText: { fontSize: 10, fontWeight: '700' },
  });
}
