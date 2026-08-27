import React, { useCallback, useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, ScrollView, Share, RefreshControl, ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import * as Clipboard from 'expo-clipboard';
import { useTheme, ThemeColors, ThemeMode } from '@shared/theme';
import { ScreenBackground, ScreenHeader, LOGO_SAFE_TOP } from '@shared/components';
import { useAuth } from '@core/auth/AuthContext';
import {
  referralsService, ReferralResumo, ReferralHistoricoItem, ReferralStatus, ReferralRecompensaTipo,
} from './referrals.service';

const STATUS_CONFIG: Record<ReferralStatus, { label: string }> = {
  CADASTRADO: { label: 'Cadastrado' },
  EM_ANALISE: { label: 'Em andamento' },
  APROVADO: { label: 'Aprovado' },
  BONIFICADO: { label: 'Bonificado' },
  REJEITADO: { label: 'Não elegível' },
};

const fmt = (v: number) => Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const fmtData = (iso: string) => new Date(iso).toLocaleDateString('pt-BR');

function fmtRecompensa(tipo: ReferralRecompensaTipo, valor: number): string {
  if (tipo === 'CASHBACK') return `${fmt(valor)} em cashback`;
  if (tipo === 'CUPOM') return valor > 0 ? `Cupom de ${fmt(valor)}` : 'Cupom';
  return fmt(valor);
}

export default function ReferralsScreen() {
  const navigation = useNavigation<any>();
  const { colors, theme } = useTheme();
  const s = createStyles(colors, theme);
  const { user } = useAuth();
  const isDriver = user?.role === 'driver';

  const [resumo, setResumo] = useState<ReferralResumo | null>(null);
  const [historico, setHistorico] = useState<ReferralHistoricoItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [failed, setFailed] = useState(false);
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
      setFailed(false);
    } catch {
      setFailed(true);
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
      await Share.share({ message, title: isDriver ? 'Convite TechDriver Motorista' : 'Convite TechDriver' });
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
            <View style={s.centerBox}><ActivityIndicator color={colors.turquoise} /></View>
          ) : failed || !resumo ? (
            <View style={s.centerBox}>
              <Text style={s.stateTitle}>Não foi possível carregar suas indicações</Text>
              <Text style={s.stateBody}>Puxe a tela para baixo para tentar novamente.</Text>
            </View>
          ) : (
            <>
              <View style={s.row}>
                <Text style={s.rowLabel}>Seu código</Text>
                <Text style={s.codeValue}>{resumo.codigo}</Text>
              </View>
              <View style={s.row}>
                <Text style={s.rowLabel}>Indicados</Text>
                <Text style={s.rowValue}>{resumo.totalIndicacoes}</Text>
              </View>
              <View style={s.row}>
                <Text style={s.rowLabel}>Aprovados</Text>
                <Text style={s.rowValue}>{resumo.aprovados}</Text>
              </View>
              <View style={[s.row, s.rowLast]}>
                <Text style={s.rowLabel}>Ganho total</Text>
                <Text style={s.rowValueStrong}>{fmt(resumo.ganhos.total)}</Text>
              </View>

              {resumo.campanha && (
                <>
                  <View style={s.divider} />
                  <Text style={s.sectionLabel}>Campanha ativa</Text>
                  <View style={[s.row, s.rowLast]}>
                    <Text style={s.campaignName} numberOfLines={2}>{resumo.campanha.nome}</Text>
                    <Text style={s.rowValueStrong}>{fmtRecompensa(resumo.campanha.recompensaTipo, resumo.campanha.recompensaValor)}</Text>
                  </View>
                </>
              )}

              <View style={s.divider} />

              <Text style={s.sectionLabel}>Como funciona</Text>
              <Text style={s.paragraph}>{resumo.comoFunciona}</Text>

              <View style={s.actionsRow}>
                <TouchableOpacity style={s.btn} onPress={handleCopy} activeOpacity={0.7}>
                  <Text style={s.btnText}>{copied ? 'Copiado' : 'Copiar código'}</Text>
                </TouchableOpacity>
                <TouchableOpacity style={s.btn} onPress={handleShare} activeOpacity={0.7} disabled={sharing}>
                  {sharing ? (
                    <ActivityIndicator size="small" color={colors.turquoise} />
                  ) : (
                    <Text style={[s.btnText, s.btnTextAccent]}>Compartilhar</Text>
                  )}
                </TouchableOpacity>
              </View>

              <View style={s.divider} />

              <Text style={s.sectionLabel}>{isDriver ? 'Motoristas indicados' : 'Passageiros indicados'}</Text>

              {historico.length === 0 ? (
                <Text style={[s.stateBody, s.emptyListText]}>
                  {resumo.programaAtivo
                    ? 'Nenhuma indicação ainda. Compartilhe seu código.'
                    : 'O programa de indicações está pausado no momento nesta operação.'}
                </Text>
              ) : (
                historico.map((ref, i) => {
                  const cfg = STATUS_CONFIG[ref.status];
                  const positivo = ref.status === 'APROVADO' || ref.status === 'BONIFICADO';
                  const negativo = ref.status === 'REJEITADO';
                  const cor = positivo ? colors.success : negativo ? colors.authTextSecondary : colors.turquoise;
                  return (
                    <View key={ref.id} style={[s.refRow, i === historico.length - 1 && s.rowLast]}>
                      <View style={s.refLine}>
                        <Text style={s.refName} numberOfLines={1}>{ref.nome}</Text>
                        <Text style={[s.refStatus, { color: cor }]}>{cfg.label}</Text>
                      </View>
                      <View style={s.refLine}>
                        <Text style={s.refDate}>Cadastrado em {fmtData(ref.dataCadastro)}</Text>
                        {ref.valor != null && ref.status !== 'REJEITADO' && (
                          <Text style={s.refValor}>{fmt(ref.valor)}</Text>
                        )}
                      </View>
                    </View>
                  );
                })
              )}
            </>
          )}

          <View style={{ height: 32 }} />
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
    scroll: { paddingHorizontal: 20, paddingTop: LOGO_SAFE_TOP + 28, paddingBottom: 16 },

    centerBox: { paddingVertical: 60, alignItems: 'center' },
    stateTitle: { fontSize: 15, fontWeight: '700', color: textColor, marginBottom: 6, textAlign: 'center' },
    stateBody: { fontSize: 13, color: c.authTextSecondary, textAlign: 'center' },
    emptyListText: { paddingVertical: 8 },

    row: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
      paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.authBorder,
    },
    rowLast: { borderBottomWidth: 0 },
    rowLabel: { fontSize: 14, color: c.authTextSecondary },
    rowValue: { fontSize: 15, fontWeight: '700', color: textColor },
    rowValueStrong: { fontSize: 17, fontWeight: '800', color: accentText },
    codeValue: { fontSize: 15, fontWeight: '800', color: textColor, letterSpacing: 2 },
    campaignName: { flex: 1, fontSize: 14, fontWeight: '600', color: textColor, marginRight: 12 },

    divider: { height: 1, backgroundColor: c.authBorder, marginVertical: 20 },

    sectionLabel: {
      fontSize: 11, fontWeight: '700', color: c.authTextSecondary,
      textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 10,
    },
    paragraph: { fontSize: 14, color: textColor, lineHeight: 21 },

    actionsRow: { flexDirection: 'row', gap: 10, marginTop: 20 },
    btn: {
      flex: 1, borderRadius: 10, paddingVertical: 13, alignItems: 'center', justifyContent: 'center',
      borderWidth: 1, borderColor: c.authBorder,
    },
    btnText: { fontSize: 14, fontWeight: '700', color: textColor },
    btnTextAccent: { color: accentText },

    refRow: {
      paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.authBorder, gap: 4,
    },
    refLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    refName: { flex: 1, fontSize: 14, fontWeight: '600', color: textColor, marginRight: 12 },
    refStatus: { fontSize: 12.5, fontWeight: '700' },
    refDate: { fontSize: 12, color: c.authTextSecondary },
    refValor: { fontSize: 12, color: c.authTextSecondary, fontWeight: '600' },
  });
}
