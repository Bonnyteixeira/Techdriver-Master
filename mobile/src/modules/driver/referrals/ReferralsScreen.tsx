import React, { useCallback, useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, ScrollView, Share, RefreshControl, ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import * as Clipboard from 'expo-clipboard';
import { Users, Gift, PauseCircle, Inbox } from 'lucide-react-native';
import { useTheme, ThemeColors } from '@shared/theme';
import { ScreenBackground, ScreenHeader, LOGO_SAFE_TOP, Card, CardHeader } from '@shared/components';
import {
  referralsService, ReferralResumo, ReferralHistoricoItem, ReferralStatus,
} from '@modules/driver/services/referrals.service';

const STATUS_CONFIG: Record<ReferralStatus, { label: string }> = {
  CADASTRADO: { label: 'Cadastrado' },
  EM_ANALISE: { label: 'Em andamento' },
  APROVADO: { label: 'Aprovado' },
  BONIFICADO: { label: 'Bônus liberado' },
  REJEITADO: { label: 'Não elegível' },
};

const fmt = (v: number) => Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const fmtData = (iso: string) => new Date(iso).toLocaleDateString('pt-BR');

export default function ReferralsScreen() {
  const navigation = useNavigation<any>();
  const { colors } = useTheme();
  const s = createStyles(colors);

  const [resumo, setResumo] = useState<ReferralResumo | null>(null);
  const [historico, setHistorico] = useState<ReferralHistoricoItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [copied, setCopied] = useState(false);
  const [sharing, setSharing] = useState(false);

  const load = useCallback(async () => {
    try {
      const [r, h] = await Promise.all([
        referralsService.getResumo(),
        referralsService.getHistorico({ limit: 50 }),
      ]);
      setResumo(r);
      setHistorico(h.data);
    } catch {
      // tela cai no estado vazio abaixo — sem dado fictício
    }
  }, []);

  useEffect(() => {
    load().finally(() => setLoading(false));
  }, [load]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  const handleCopy = useCallback(async () => {
    if (!resumo) return;
    await Clipboard.setStringAsync(resumo.codigo);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }, [resumo]);

  const handleShare = useCallback(async () => {
    setSharing(true);
    try {
      const { message } = await referralsService.registrarCompartilhamento();
      await Share.share({ message, title: 'Convite TechDriver Motorista' });
      load();
    } catch {
      // falha ao compartilhar não é um erro que precise de feedback bloqueante
    } finally {
      setSharing(false);
    }
  }, [load]);

  return (
    <ScreenBackground>
      <SafeAreaView style={s.container}>
        <ScrollView
          contentContainerStyle={s.scroll}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={colors.turquoise} />}
        >
          <ScreenHeader title="Indicações" onBack={() => navigation.goBack()} />

          {loading ? (
            <View style={s.loadingBox}><ActivityIndicator color={colors.turquoise} /></View>
          ) : !resumo ? (
            <Card>
              <View style={s.empty}>
                <View style={s.emptyIcon}><Inbox size={26} color={colors.authTextSecondary} /></View>
                <Text style={s.emptyTitle}>Não foi possível carregar suas indicações</Text>
                <Text style={s.emptyBody}>Puxe a tela para baixo para tentar novamente.</Text>
              </View>
            </Card>
          ) : (
            <>
              <Card hero tint={colors.turquoise}>
                <View style={s.heroInner}>
                  <Text style={s.heroEmoji}>🤝</Text>
                  <Text style={s.heroTitle}>Indique motoristas</Text>
                  <Text style={s.heroSub}>{resumo.comoFunciona}</Text>
                </View>
              </Card>

              {!resumo.programaAtivo && (
                <Card>
                  <View style={s.pausedRow}>
                    <PauseCircle size={18} color={colors.warning} />
                    <Text style={s.pausedText}>O programa de indicações está pausado no momento nesta operação.</Text>
                  </View>
                </Card>
              )}

              <View style={s.statsRow}>
                <View style={s.statCard}>
                  <Text style={s.statValue}>{resumo.totalIndicacoes}</Text>
                  <Text style={s.statLabel}>Indicados</Text>
                </View>
                <View style={s.statCard}>
                  <Text style={[s.statValue, { color: colors.success }]}>{resumo.aprovados}</Text>
                  <Text style={s.statLabel}>Aprovados</Text>
                </View>
                <View style={s.statCard}>
                  <Text style={[s.statValue, { color: colors.turquoise }]}>{fmt(resumo.ganhos.total)}</Text>
                  <Text style={s.statLabel}>Ganhos</Text>
                </View>
              </View>

              <Card>
                <CardHeader icon={Gift} title="Seu código" tint={colors.turquoise} />
                <View style={s.codeBox}>
                  <Text style={s.codeText}>{resumo.codigo}</Text>
                </View>
                <View style={s.codeActions}>
                  <TouchableOpacity style={s.codeBtn} onPress={handleCopy} activeOpacity={0.8}>
                    <Text style={s.codeBtnText}>{copied ? '✓ Copiado' : 'Copiar'}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[s.codeBtn, s.codeBtnPrimary]}
                    onPress={handleShare}
                    activeOpacity={0.8}
                    disabled={sharing}
                  >
                    {sharing ? (
                      <ActivityIndicator size="small" color={colors.black} />
                    ) : (
                      <Text style={[s.codeBtnText, s.codeBtnPrimaryText]}>Compartilhar</Text>
                    )}
                  </TouchableOpacity>
                </View>
              </Card>

              <Text style={s.sectionTitle}>Motoristas indicados</Text>
              {historico.length === 0 ? (
                <Card>
                  <View style={s.empty}>
                    <View style={s.emptyIcon}><Users size={24} color={colors.authTextSecondary} /></View>
                    <Text style={s.emptyBody}>Nenhuma indicação ainda. Compartilhe seu código!</Text>
                  </View>
                </Card>
              ) : (
                <Card noPadding>
                  {historico.map((ref, i) => {
                    const cfg = STATUS_CONFIG[ref.status];
                    const positivo = ref.status === 'APROVADO' || ref.status === 'BONIFICADO';
                    const negativo = ref.status === 'REJEITADO';
                    const cor = positivo ? colors.success : negativo ? colors.authTextSecondary : colors.turquoise;
                    return (
                      <View key={ref.id} style={[s.refRow, i < historico.length - 1 && s.refBorder]}>
                        <View style={s.refAvatar}>
                          <Text style={s.refAvatarText}>{ref.nome[0]}</Text>
                        </View>
                        <View style={s.refInfo}>
                          <Text style={s.refName}>{ref.nome}</Text>
                          <Text style={s.refDate}>Indicado em {fmtData(ref.dataCadastro)}</Text>
                        </View>
                        <View style={s.refRight}>
                          <View style={[s.refBadge, { backgroundColor: cor + '20' }]}>
                            <Text style={[s.refBadgeText, { color: cor }]}>{cfg.label}</Text>
                          </View>
                          {ref.valor != null && ref.status !== 'REJEITADO' && (
                            <Text style={s.refValor}>{fmt(ref.valor)}</Text>
                          )}
                        </View>
                      </View>
                    );
                  })}
                </Card>
              )}
            </>
          )}

          <View style={{ height: 32 }} />
        </ScrollView>
      </SafeAreaView>
    </ScreenBackground>
  );
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    container: { flex: 1 },
    scroll: { paddingHorizontal: 20, paddingTop: LOGO_SAFE_TOP + 28, paddingBottom: 16 },

    loadingBox: { paddingVertical: 60, alignItems: 'center' },

    heroInner: { padding: 24, alignItems: 'center' },
    heroEmoji: { fontSize: 40, marginBottom: 12 },
    heroTitle: { fontSize: 20, fontWeight: '800', color: c.text, marginBottom: 8 },
    heroSub: { fontSize: 14, color: c.authTextSecondary, textAlign: 'center', lineHeight: 21 },

    pausedRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    pausedText: { flex: 1, fontSize: 13, color: c.authTextSecondary, lineHeight: 18 },

    statsRow: {
      flexDirection: 'row', marginBottom: 12,
      backgroundColor: c.authSurface + 'A8',
      borderRadius: 20, overflow: 'hidden',
      shadowColor: '#000', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.18, shadowRadius: 14, elevation: 4,
    },
    statCard: { flex: 1, alignItems: 'center', paddingVertical: 16 },
    statValue: { fontSize: 18, fontWeight: '800', color: c.text, marginBottom: 4 },
    statLabel: { fontSize: 11, color: c.authTextSecondary, fontWeight: '600' },

    codeBox: {
      backgroundColor: c.authBg + 'A0',
      borderRadius: 12, paddingVertical: 16, alignItems: 'center', marginBottom: 14,
    },
    codeText: { fontSize: 26, fontWeight: '800', color: c.turquoise, letterSpacing: 4 },
    codeActions: { flexDirection: 'row', gap: 10 },
    codeBtn: {
      flex: 1, borderRadius: 12, paddingVertical: 12, alignItems: 'center', justifyContent: 'center',
      backgroundColor: c.authBg + 'A0',
    },
    codeBtnPrimary: { backgroundColor: c.turquoise },
    codeBtnText: { fontSize: 14, fontWeight: '700', color: c.authTextSecondary },
    codeBtnPrimaryText: { color: c.black },

    sectionTitle: {
      fontSize: 11, fontWeight: '700', color: c.authTextSecondary,
      textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 12,
    },

    refRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12 },
    refBorder: { borderBottomWidth: 1, borderBottomColor: c.authBorder + '60' },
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
    refValor: { fontSize: 11, color: c.authPlaceholder },

    empty: { alignItems: 'center', paddingVertical: 28 },
    emptyIcon: {
      width: 52, height: 52, borderRadius: 26, backgroundColor: c.authSurface + 'B3',
      alignItems: 'center', justifyContent: 'center', marginBottom: 12,
    },
    emptyTitle: { fontSize: 15, fontWeight: '700', color: c.text, marginBottom: 6, textAlign: 'center' },
    emptyBody: { fontSize: 13, color: c.authTextSecondary, textAlign: 'center' },
  });
}
