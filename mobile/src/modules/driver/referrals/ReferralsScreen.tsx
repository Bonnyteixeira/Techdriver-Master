import React, { useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, ScrollView, Share,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useTheme, ThemeColors } from '@shared/theme';
import DevNavBar from '@shared/components/DevNavBar/DevNavBar';
import { Routes } from '@navigation/routes';

const MY_CODE = 'DRIVER7X2K';

type ReferralStatus = 'pending' | 'registered' | 'active';

type Referral = {
  id: string;
  name: string;
  date: string;
  status: ReferralStatus;
  tripsCompleted: number;
};

const MOCK_REFERRALS: Referral[] = [
  { id: '1', name: 'Carlos Mendes', date: '18/06/2026', status: 'active', tripsCompleted: 12 },
  { id: '2', name: 'Roberta Lima', date: '22/06/2026', status: 'registered', tripsCompleted: 4 },
  { id: '3', name: 'Fábio Alves', date: '25/06/2026', status: 'registered', tripsCompleted: 1 },
  { id: '4', name: 'Link enviado', date: '27/06/2026', status: 'pending', tripsCompleted: 0 },
];

const TRIPS_REQUIRED = 10;
const BONUS_VALUE = 'R$ 50,00';

export default function ReferralsScreen() {
  const navigation = useNavigation<any>();
  const { colors } = useTheme();
  const s = createStyles(colors);
  const [copied, setCopied] = useState(false);

  const STATUS_CONFIG: Record<ReferralStatus, { label: string; color: string }> = {
    active: { label: 'Bônus desbloqueado', color: colors.success },
    registered: { label: 'Em andamento', color: colors.turquoise },
    pending: { label: 'Aguardando cadastro', color: colors.textDisabled },
  };

  const handleCopy = () => {
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleShare = async () => {
    try {
      await Share.share({
        message: `Use meu código ${MY_CODE} para se cadastrar como motorista na TechDriver e ganhe seus primeiros bônus! Baixe o app e comece a dirigir.`,
        title: 'Convite TechDriver Motorista',
      });
    } catch {
      // ignore
    }
  };

  const active = MOCK_REFERRALS.filter((r) => r.status === 'active').length;
  const totalEarned = active * 50;

  return (
    <SafeAreaView style={s.container}>
      <View style={s.header}>
        <TouchableOpacity style={s.backBtn} onPress={() => navigation.goBack()} activeOpacity={0.7}>
          <Text style={s.backArrow}>‹</Text>
        </TouchableOpacity>
        <Text style={s.title}>Indicações</Text>
        <View style={s.backBtn} />
      </View>

      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>

        <View style={s.heroBanner}>
          <Text style={s.heroEmoji}>🤝</Text>
          <Text style={s.heroTitle}>Indique motoristas</Text>
          <Text style={s.heroSub}>
            Ganhe <Text style={s.heroHighlight}>{BONUS_VALUE}</Text> por cada motorista indicado que completar {TRIPS_REQUIRED} corridas.
          </Text>
        </View>

        <View style={s.statsRow}>
          <View style={s.statCard}>
            <Text style={s.statValue}>{MOCK_REFERRALS.length}</Text>
            <Text style={s.statLabel}>Indicados</Text>
          </View>
          <View style={[s.statCard, s.statCardMiddle]}>
            <Text style={[s.statValue, { color: colors.success }]}>{active}</Text>
            <Text style={s.statLabel}>Ativos</Text>
          </View>
          <View style={s.statCard}>
            <Text style={[s.statValue, { color: colors.turquoise }]}>R$ {totalEarned}</Text>
            <Text style={s.statLabel}>Ganhos</Text>
          </View>
        </View>

        <View style={s.section}>
          <Text style={s.sectionTitle}>Seu código</Text>
          <View style={s.codeCard}>
            <View style={s.codeBox}>
              <Text style={s.codeText}>{MY_CODE}</Text>
            </View>
            <View style={s.codeActions}>
              <TouchableOpacity style={s.codeBtn} onPress={handleCopy} activeOpacity={0.8}>
                <Text style={s.codeBtnText}>{copied ? '✓ Copiado' : 'Copiar'}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[s.codeBtn, s.codeBtnPrimary]} onPress={handleShare} activeOpacity={0.8}>
                <Text style={[s.codeBtnText, s.codeBtnPrimaryText]}>Compartilhar</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>

        <View style={s.section}>
          <Text style={s.sectionTitle}>Como funciona</Text>
          <View style={s.stepsCard}>
            {[
              { step: '1', text: 'Compartilhe seu código com outros motoristas.' },
              { step: '2', text: 'Eles se cadastram usando seu código na tela de registro.' },
              { step: '3', text: `Após ${TRIPS_REQUIRED} corridas concluídas, você recebe ${BONUS_VALUE} na carteira.` },
            ].map((item, i, arr) => (
              <View key={item.step} style={[s.stepRow, i < arr.length - 1 && s.stepBorder]}>
                <View style={s.stepNum}>
                  <Text style={s.stepNumText}>{item.step}</Text>
                </View>
                <Text style={s.stepText}>{item.text}</Text>
              </View>
            ))}
          </View>
        </View>

        <View style={s.section}>
          <Text style={s.sectionTitle}>Motoristas indicados</Text>
          {MOCK_REFERRALS.length === 0 ? (
            <View style={s.emptyCard}>
              <Text style={s.emptyText}>Nenhuma indicação ainda. Compartilhe seu código!</Text>
            </View>
          ) : (
            <View style={s.listCard}>
              {MOCK_REFERRALS.map((ref, i) => {
                const cfg = STATUS_CONFIG[ref.status];
                return (
                  <View key={ref.id} style={[s.refRow, i < MOCK_REFERRALS.length - 1 && s.refBorder]}>
                    <View style={s.refAvatar}>
                      <Text style={s.refAvatarText}>{ref.name[0]}</Text>
                    </View>
                    <View style={s.refInfo}>
                      <Text style={s.refName}>{ref.name}</Text>
                      <Text style={s.refDate}>Indicado em {ref.date}</Text>
                    </View>
                    <View style={s.refRight}>
                      <View style={[s.refBadge, { backgroundColor: cfg.color + '20' }]}>
                        <Text style={[s.refBadgeText, { color: cfg.color }]}>{cfg.label}</Text>
                      </View>
                      {ref.status === 'registered' && (
                        <Text style={s.refTrips}>{ref.tripsCompleted}/{TRIPS_REQUIRED} corridas</Text>
                      )}
                    </View>
                  </View>
                );
              })}
            </View>
          )}
        </View>

        <View style={{ height: 32 }} />
      </ScrollView>

      <DevNavBar
        label="Indicações"
        onPrev={() => navigation.navigate(Routes.DRIVER_HOME)}
        onNext={() => navigation.navigate(Routes.DRIVER_HOME)}
      />
    </SafeAreaView>
  );
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: c.authBg },
    header: {
      flexDirection: 'row', alignItems: 'center',
      paddingHorizontal: 16, paddingVertical: 14,
      borderBottomWidth: 1, borderBottomColor: c.authBorder,
    },
    backBtn: { width: 40, alignItems: 'center' },
    backArrow: { fontSize: 28, color: c.turquoise, lineHeight: 32, fontWeight: '300' },
    title: { flex: 1, textAlign: 'center', fontSize: 17, fontWeight: '700', color: c.text },

    scroll: { paddingBottom: 16 },

    heroBanner: {
      margin: 20, marginBottom: 0,
      backgroundColor: c.authSurface,
      borderRadius: 20, borderWidth: 1, borderColor: c.authBorder,
      padding: 24, alignItems: 'center',
    },
    heroEmoji: { fontSize: 40, marginBottom: 12 },
    heroTitle: { fontSize: 20, fontWeight: '800', color: c.text, marginBottom: 8 },
    heroSub: { fontSize: 14, color: c.authTextSecondary, textAlign: 'center', lineHeight: 21 },
    heroHighlight: { color: c.turquoise, fontWeight: '700' },

    statsRow: {
      flexDirection: 'row', marginHorizontal: 20, marginTop: 14,
      backgroundColor: c.authSurface,
      borderRadius: 16, borderWidth: 1, borderColor: c.authBorder, overflow: 'hidden',
    },
    statCard: { flex: 1, alignItems: 'center', paddingVertical: 16 },
    statCardMiddle: { borderLeftWidth: 1, borderRightWidth: 1, borderColor: c.authBorder },
    statValue: { fontSize: 20, fontWeight: '800', color: c.text, marginBottom: 4 },
    statLabel: { fontSize: 11, color: c.authTextSecondary, fontWeight: '600' },

    section: { paddingHorizontal: 20, paddingTop: 20 },
    sectionTitle: {
      fontSize: 11, fontWeight: '700', color: c.authTextSecondary,
      textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 12,
    },

    codeCard: {
      backgroundColor: c.authSurface,
      borderRadius: 16, borderWidth: 1, borderColor: c.authBorder, padding: 16,
    },
    codeBox: {
      backgroundColor: c.authBg,
      borderRadius: 12, borderWidth: 1.5, borderColor: c.turquoise + '50',
      paddingVertical: 16, alignItems: 'center', marginBottom: 14,
      borderStyle: 'dashed',
    },
    codeText: { fontSize: 26, fontWeight: '800', color: c.turquoise, letterSpacing: 4 },
    codeActions: { flexDirection: 'row', gap: 10 },
    codeBtn: {
      flex: 1, borderRadius: 12, paddingVertical: 12, alignItems: 'center',
      borderWidth: 1.5, borderColor: c.authBorder,
    },
    codeBtnPrimary: { backgroundColor: c.turquoise, borderColor: c.turquoise },
    codeBtnText: { fontSize: 14, fontWeight: '700', color: c.authTextSecondary },
    codeBtnPrimaryText: { color: c.black },

    stepsCard: {
      backgroundColor: c.authSurface,
      borderRadius: 16, borderWidth: 1, borderColor: c.authBorder, overflow: 'hidden',
    },
    stepRow: { flexDirection: 'row', alignItems: 'flex-start', padding: 14 },
    stepBorder: { borderBottomWidth: 1, borderBottomColor: c.authBorder },
    stepNum: {
      width: 26, height: 26, borderRadius: 13,
      backgroundColor: c.turquoise + '20',
      borderWidth: 1.5, borderColor: c.turquoise + '50',
      alignItems: 'center', justifyContent: 'center', marginRight: 12, flexShrink: 0,
    },
    stepNumText: { fontSize: 13, fontWeight: '800', color: c.turquoise },
    stepText: { flex: 1, fontSize: 13, color: c.authTextSecondary, lineHeight: 20 },

    listCard: {
      backgroundColor: c.authSurface,
      borderRadius: 16, borderWidth: 1, borderColor: c.authBorder, overflow: 'hidden',
    },
    refRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 12 },
    refBorder: { borderBottomWidth: 1, borderBottomColor: c.authBorder },
    refAvatar: {
      width: 38, height: 38, borderRadius: 19,
      backgroundColor: c.turquoise + '20',
      alignItems: 'center', justifyContent: 'center', marginRight: 12,
    },
    refAvatarText: { fontSize: 16, fontWeight: '700', color: c.turquoise },
    refInfo: { flex: 1 },
    refName: { fontSize: 14, fontWeight: '600', color: c.text, marginBottom: 2 },
    refDate: { fontSize: 12, color: c.authTextSecondary },
    refRight: { alignItems: 'flex-end' },
    refBadge: { borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4, marginBottom: 3 },
    refBadgeText: { fontSize: 11, fontWeight: '700' },
    refTrips: { fontSize: 11, color: c.authPlaceholder },

    emptyCard: {
      backgroundColor: c.authSurface,
      borderRadius: 16, borderWidth: 1, borderColor: c.authBorder,
      padding: 28, alignItems: 'center',
    },
    emptyText: { fontSize: 14, color: c.authTextSecondary, textAlign: 'center' },
  });
}
