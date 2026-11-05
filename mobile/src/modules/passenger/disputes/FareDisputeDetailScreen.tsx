import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, ActivityIndicator, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute, useFocusEffect } from '@react-navigation/native';
import { useTheme, ThemeColors, ThemeMode } from '@shared/theme';
import { ScreenBackground, ScreenHeader, LOGO_SAFE_TOP } from '@shared/components';
import { fareDisputeService, Contestacao, MOTIVO_LABEL, STATUS_LABEL } from './fareDispute.service';

// P1-09 / TELA-35 — PASSENGER_FARE_DISPUTE_DETAIL: acompanhamento da
// contestação (status, resposta da franquia e valor devolvido na carteira).
const fmtMoeda = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const fmtData = (iso: string) => new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' });

export default function FareDisputeDetailScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const corridaId: string = route.params?.corridaId;
  const { colors, theme } = useTheme();
  const s = createStyles(colors, theme);

  const [c, setC] = useState<Contestacao | null>(null);
  const [loading, setLoading] = useState(true);
  const [erro, setErro] = useState(false);

  const load = useCallback(async () => {
    try {
      setC(await fareDisputeService.daCorrida(corridaId));
      setErro(false);
    } catch {
      setErro(true);
    } finally {
      setLoading(false);
    }
  }, [corridaId]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const corStatus = c?.status === 'PROCEDENTE' ? colors.success : c?.status === 'IMPROCEDENTE' ? colors.error : colors.turquoise;

  return (
    <ScreenBackground>
      <SafeAreaView style={s.container}>
        <ScrollView contentContainerStyle={s.scroll}>
          <ScreenHeader title="Contestação" subtitle={`Corrida #${corridaId.slice(0, 8).toUpperCase()}`} onBack={() => navigation.goBack()} />

          {loading ? (
            <ActivityIndicator color={colors.turquoise} style={{ marginTop: 40 }} />
          ) : erro || !c ? (
            <View style={s.card}>
              <Text style={s.text}>{erro ? 'Não foi possível carregar a contestação.' : 'Nenhuma contestação para esta corrida.'}</Text>
              {erro && (
                <TouchableOpacity onPress={() => { setLoading(true); load(); }} activeOpacity={0.7}>
                  <Text style={[s.text, { fontWeight: '700', marginTop: 8 }]}>Tentar novamente</Text>
                </TouchableOpacity>
              )}
            </View>
          ) : (
            <>
              <View style={s.card}>
                <Text style={[s.status, { color: corStatus }]}>{STATUS_LABEL[c.status]}</Text>
                <Text style={s.muted}>Aberta em {fmtData(c.createdAt)}</Text>
              </View>

              <View style={s.card}>
                <Text style={s.cardTitle}>Sua contestação</Text>
                <Linha s={s} rotulo="Motivo" valor={MOTIVO_LABEL[c.motivo]} />
                <Linha s={s} rotulo="Valor da corrida" valor={fmtMoeda(c.valorCorrida)} />
                {c.valorContestado != null && <Linha s={s} rotulo="Valor contestado" valor={fmtMoeda(c.valorContestado)} />}
                <Text style={[s.text, { marginTop: 8 }]}>{c.descricao}</Text>
              </View>

              {(c.status === 'PROCEDENTE' || c.status === 'IMPROCEDENTE') && (
                <View style={s.card}>
                  <Text style={s.cardTitle}>Resposta</Text>
                  {c.resposta ? <Text style={s.text}>{c.resposta}</Text> : null}
                  {c.status === 'PROCEDENTE' && c.valorReembolso != null && (
                    <Text style={[s.text, { marginTop: 8, fontWeight: '700', color: colors.success }]}>
                      {fmtMoeda(c.valorReembolso)} {c.reembolsadaAt ? 'devolvidos na sua carteira' : 'a devolver na sua carteira'}
                    </Text>
                  )}
                </View>
              )}
            </>
          )}
        </ScrollView>
      </SafeAreaView>
    </ScreenBackground>
  );
}

function Linha({ s, rotulo, valor }: { s: ReturnType<typeof createStyles>; rotulo: string; valor: string }) {
  return (
    <View style={s.row}>
      <Text style={s.muted}>{rotulo}</Text>
      <Text style={s.rowValue}>{valor}</Text>
    </View>
  );
}

function createStyles(c: ThemeColors, theme: ThemeMode) {
  const textColor = theme === 'gold' ? c.authText : c.text;
  return StyleSheet.create({
    container: { flex: 1 },
    scroll: { paddingHorizontal: 20, paddingTop: LOGO_SAFE_TOP + 28, paddingBottom: 40 },
    card: {
      backgroundColor: c.authSurface + 'CC', borderRadius: 16, borderWidth: 1, borderColor: c.authBorder,
      padding: 16, marginBottom: 14,
    },
    cardTitle: { fontSize: 11, fontWeight: '700', color: c.authTextSecondary, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 10 },
    status: { fontSize: 18, fontWeight: '800', marginBottom: 4 },
    muted: { fontSize: 12.5, color: c.authTextSecondary },
    text: { fontSize: 13, color: textColor, lineHeight: 19 },
    row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 5 },
    rowValue: { fontSize: 13, fontWeight: '600', color: textColor },
  });
}
