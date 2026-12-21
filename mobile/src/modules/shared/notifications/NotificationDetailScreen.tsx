import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, ActivityIndicator, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import { AlertTriangle, RotateCw } from 'lucide-react-native';
import { useTheme, ThemeColors } from '@shared/theme';
import { ScreenBackground, ScreenHeader, LOGO_SAFE_TOP } from '@shared/components';
import { Routes } from '@navigation/routes';
import { Notif, NotifType, TYPE_ICON, TYPE_LABEL } from './NotificationsScreen';
import { notificationsService } from './notifications.service';

const TYPE_TINT: Record<NotifType, (c: ThemeColors) => string> = {
  ride: (c) => c.pinOrigin,
  promo: (c) => c.turquoise,
  payment: (c) => c.success,
  system: (c) => c.warning,
  alert: (c) => c.error,
};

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

// Abre com { notif } (navegação normal, dado já em mãos — caminho rápido) OU
// só { id } (toque num push com o app frio, ver usePushNotifications.ts —
// sem params disponíveis, precisa buscar via GET /notifications/:id).
export default function NotificationDetailScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { colors } = useTheme();
  const s = createStyles(colors);
  const paramNotif: Notif | undefined = route.params?.notif;
  const paramId: string | undefined = route.params?.id;

  const [notif, setNotif] = useState<Notif | undefined>(paramNotif);
  const [loading, setLoading] = useState(!paramNotif && !!paramId);
  const [error, setError] = useState(false);

  const load = () => {
    if (!paramId) return;
    setLoading(true);
    setError(false);
    notificationsService.getById(paramId)
      .then((raw) => {
        notificationsService.markRead(raw.id).catch(() => {});
        setNotif({
          id: raw.id,
          type: inferType(raw.referenceType),
          title: raw.title,
          body: raw.body,
          time: '',
          fullDate: new Date(raw.createdAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }),
          read: true,
          senderName: raw.senderName ?? 'Sistema TechDriver',
          referenceType: raw.referenceType ?? null,
        });
      })
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    if (!paramNotif && paramId) load();
  }, [paramId]);

  if (loading) {
    return (
      <ScreenBackground>
      <SafeAreaView style={s.container}>
        <ScrollView contentContainerStyle={s.scroll}>
          <ScreenHeader title="Notificação" onBack={() => navigation.goBack()} />
          <View style={s.centerBox}><ActivityIndicator color={colors.turquoise} /></View>
        </ScrollView>
      </SafeAreaView>
      </ScreenBackground>
    );
  }

  if (error || !notif) {
    return (
      <ScreenBackground>
      <SafeAreaView style={s.container}>
        <ScrollView contentContainerStyle={s.scroll}>
          <ScreenHeader title="Notificação" onBack={() => navigation.goBack()} />
          <View style={s.centerBox}>
            <AlertTriangle size={22} color={colors.error} />
            <Text style={s.emptyText}>{error ? 'Não deu pra carregar essa notificação.' : 'Notificação não encontrada.'}</Text>
            {error && (
              <TouchableOpacity style={s.retryBtn} onPress={load} activeOpacity={0.8}>
                <RotateCw size={14} color={colors.black} />
                <Text style={s.retryText}>Tentar novamente</Text>
              </TouchableOpacity>
            )}
          </View>
        </ScrollView>
      </SafeAreaView>
      </ScreenBackground>
    );
  }

  const Icon = TYPE_ICON[notif.type];
  const tint = TYPE_TINT[notif.type](colors);

  return (
    <ScreenBackground>
    <SafeAreaView style={s.container}>
      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
        <ScreenHeader title="Notificação" onBack={() => navigation.goBack()} />

        <View style={s.iconWrap}>
          <Icon size={30} color={tint} />
        </View>

        <Text style={s.title}>{notif.title}</Text>

        <View style={s.metaRow}>
          <Text style={[s.typeLabel, { color: tint }]}>{TYPE_LABEL[notif.type]}</Text>
          {!!notif.fullDate && <View style={s.metaDot} />}
          <Text style={s.date}>{notif.fullDate}</Text>
        </View>

        <View style={s.divider} />

        <Text style={s.body}>{notif.body}</Text>

        {/* Novo serviço personalizado da franquia → atalho para ativá-lo. */}
        {notif.referenceType === 'SERVICO_PERSONALIZADO' && (
          <TouchableOpacity style={s.ctaBtn} onPress={() => navigation.navigate(Routes.DRIVER_MY_SERVICES)} activeOpacity={0.85}>
            <Text style={s.ctaText}>Ativar em Meus serviços</Text>
          </TouchableOpacity>
        )}

        <View style={s.senderBox}>
          <Text style={s.senderLabel}>Remetente</Text>
          <Text style={s.senderValue}>{notif.senderName}</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
    </ScreenBackground>
  );
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    container: { flex: 1 },
    scroll: { paddingHorizontal: 24, paddingTop: LOGO_SAFE_TOP + 28, paddingBottom: 40 },
    centerBox: { alignItems: 'center', gap: 12, marginTop: 40 },
    emptyText: { color: c.authTextSecondary, fontSize: 14, textAlign: 'center' },
    retryBtn: {
      flexDirection: 'row', alignItems: 'center', gap: 8,
      backgroundColor: c.turquoise, paddingHorizontal: 18, paddingVertical: 10,
      borderRadius: 14, marginTop: 4,
    },
    retryText: { fontSize: 13, fontWeight: '700', color: c.black },
    ctaBtn: { backgroundColor: c.turquoise, borderRadius: 14, paddingVertical: 14, alignItems: 'center', marginTop: 24 },
    ctaText: { fontSize: 15, fontWeight: '700', color: c.black },

    iconWrap: {
      width: 56, height: 56, borderRadius: 28,
      backgroundColor: c.authBg + '70',
      alignItems: 'center', justifyContent: 'center',
      marginBottom: 20,
    },
    title: { fontSize: 22, fontWeight: '800', color: c.black, marginBottom: 10, letterSpacing: -0.4, lineHeight: 28 },
    metaRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 20 },
    typeLabel: { fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.6 },
    metaDot: { width: 3, height: 3, borderRadius: 1.5, backgroundColor: c.authPlaceholder, marginHorizontal: 8 },
    date: { fontSize: 12, color: c.authPlaceholder },
    divider: { height: StyleSheet.hairlineWidth, backgroundColor: c.text + '18', marginBottom: 24 },
    body: { fontSize: 16, color: c.black, lineHeight: 25 },

    senderBox: {
      marginTop: 28, paddingTop: 16,
      borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.text + '18',
    },
    senderLabel: { fontSize: 11, fontWeight: '700', color: c.authTextSecondary, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 4 },
    senderValue: { fontSize: 14, fontWeight: '600', color: c.black },
  });
}
