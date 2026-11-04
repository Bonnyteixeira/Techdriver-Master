import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { FileDown, Mail, Scale, HandCoins } from 'lucide-react-native';
import { Routes } from '@navigation/routes';
import { useTheme, ThemeColors, ThemeMode } from '@shared/theme';
import { ScreenBackground, ScreenHeader, LOGO_SAFE_TOP } from '@shared/components';
import { receiptService, ReciboCorrida, PAGAMENTO_LABEL, fmtValorRecibo, reciboParaHtml } from './receipt.service';

// P1-08 / TELA-33 — recibo detalhado. Tudo o que aparece aqui (inclusive a
// composição do valor) vem de GET /corridas/:id/recibo; o app não soma nada.
export default function RideReceiptScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const rideId: string = route.params?.id;
  const { colors, theme } = useTheme();
  const s = createStyles(colors, theme);

  const [recibo, setRecibo] = useState<ReciboCorrida | null>(null);
  const [loading, setLoading] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [gerandoPdf, setGerandoPdf] = useState(false);
  const [enviando, setEnviando] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setRecibo(await receiptService.obter(rideId));
      setErro(null);
    } catch (err: any) {
      setErro(err?.response?.data?.message ?? 'Não foi possível carregar o recibo agora.');
    } finally {
      setLoading(false);
    }
  }, [rideId]);

  useEffect(() => { load(); }, [load]);

  const handleBaixar = async () => {
    if (!recibo) return;
    setGerandoPdf(true);
    try {
      const { uri } = await Print.printToFileAsync({ html: reciboParaHtml(recibo) });
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: 'Recibo da corrida' });
      }
    } catch {
      Alert.alert('Recibo', 'Não foi possível gerar o PDF agora.');
    } finally {
      setGerandoPdf(false);
    }
  };

  const handleEmail = async () => {
    setEnviando(true);
    try {
      const destino = await receiptService.enviarPorEmail(rideId);
      Alert.alert('Recibo', `Enviamos o recibo para ${destino}.`);
    } catch (err: any) {
      Alert.alert('Recibo', err?.response?.data?.message ?? 'Não foi possível enviar o recibo agora.');
    } finally {
      setEnviando(false);
    }
  };

  const quando = recibo?.finalizadoAt ? new Date(recibo.finalizadoAt) : null;

  return (
    <ScreenBackground>
      <SafeAreaView style={s.container}>
        <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
          <ScreenHeader title="Recibo" subtitle={recibo ? `#${recibo.codigo}` : undefined} onBack={() => navigation.goBack()} />

          {loading ? (
            <View style={s.centerBox}><ActivityIndicator color={colors.turquoise} /></View>
          ) : erro || !recibo ? (
            <View style={s.centerBox}>
              <Text style={s.stateTitle}>{erro ?? 'Recibo indisponível'}</Text>
              <TouchableOpacity style={s.primaryBtn} onPress={load} activeOpacity={0.85}>
                <Text style={s.primaryBtnText}>Tentar novamente</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <>
              <View style={s.card}>
                <Text style={s.totalLabel}>Total pago</Text>
                <Text style={s.totalValue}>{fmtValorRecibo(recibo.total)}</Text>
                {quando && (
                  <Text style={s.muted}>
                    {quando.toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' })} às {quando.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                  </Text>
                )}
              </View>

              <View style={s.card}>
                <Text style={s.cardTitle}>Composição do valor</Text>
                {recibo.itens.map((i) => (
                  <View key={i.codigo} style={s.row}>
                    <Text style={s.rowLabel}>{i.descricao}</Text>
                    <Text style={[s.rowValue, i.valor < 0 && { color: colors.success }]}>{fmtValorRecibo(i.valor)}</Text>
                  </View>
                ))}
                <View style={[s.row, s.rowTotal]}>
                  <Text style={s.rowTotalText}>Total</Text>
                  <Text style={s.rowTotalText}>{fmtValorRecibo(recibo.total)}</Text>
                </View>
              </View>

              <View style={s.card}>
                <Text style={s.cardTitle}>Viagem</Text>
                <Linha s={s} rotulo="Origem" valor={recibo.origemEndereco} />
                {recibo.paradas.map((p, i) => <Linha key={i} s={s} rotulo={`Parada ${i + 1}`} valor={p} />)}
                <Linha s={s} rotulo="Destino" valor={recibo.destinoEndereco} />
                <Linha s={s} rotulo="Distância" valor={recibo.distanciaKm != null ? `${recibo.distanciaKm.toFixed(1)} km` : '—'} />
                <Linha s={s} rotulo="Duração" valor={recibo.duracaoMinutos != null ? `${recibo.duracaoMinutos} min` : '—'} />
                {!!recibo.categoriaNome && <Linha s={s} rotulo="Categoria" valor={recibo.categoriaNome} />}
                {!!recibo.motoristaNome && <Linha s={s} rotulo="Motorista" valor={recibo.motoristaNome} />}
                {!!recibo.veiculo && <Linha s={s} rotulo="Veículo" valor={`${recibo.veiculo.descricao} · ${recibo.veiculo.placa}`} />}
                <Linha s={s} rotulo="Pagamento" valor={recibo.pagamentoMetodo ? (PAGAMENTO_LABEL[recibo.pagamentoMetodo] ?? recibo.pagamentoMetodo) : 'Não informado'} />
              </View>

              <View style={s.actions}>
                <TouchableOpacity style={s.actionCard} onPress={handleBaixar} disabled={gerandoPdf} activeOpacity={0.8}>
                  {gerandoPdf ? <ActivityIndicator size="small" color={colors.turquoise} /> : <FileDown size={18} color={colors.turquoise} />}
                  <Text style={s.actionText}>Baixar PDF</Text>
                </TouchableOpacity>
                <TouchableOpacity style={s.actionCard} onPress={handleEmail} disabled={enviando} activeOpacity={0.8}>
                  {enviando ? <ActivityIndicator size="small" color={colors.turquoise} /> : <Mail size={18} color={colors.turquoise} />}
                  <Text style={s.actionText}>Enviar por e-mail</Text>
                </TouchableOpacity>
              </View>
              {/* P1-09: contestação de valor (prazo e regras no servidor). */}
              <TouchableOpacity style={[s.actionCard, { marginTop: 10 }]} onPress={() => navigation.navigate(Routes.PASSENGER_FARE_DISPUTE, { corridaId: rideId })} activeOpacity={0.8}>
                <Scale size={18} color={colors.turquoise} />
                <Text style={s.actionText}>Contestar valor</Text>
              </TouchableOpacity>
              {/* RN-067 / TELA-36: gorjeta (100% ao motorista; regras no servidor). */}
              <TouchableOpacity style={[s.actionCard, { marginTop: 10 }]} onPress={() => navigation.navigate(Routes.PASSENGER_TIP, { corridaId: rideId })} activeOpacity={0.8}>
                <HandCoins size={18} color={colors.turquoise} />
                <Text style={s.actionText}>Dar gorjeta</Text>
              </TouchableOpacity>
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
      <Text style={s.rowLabel}>{rotulo}</Text>
      <Text style={[s.rowValue, { flex: 1, marginLeft: 12 }]} numberOfLines={2}>{valor}</Text>
    </View>
  );
}

function createStyles(c: ThemeColors, theme: ThemeMode) {
  const textColor = theme === 'gold' ? c.authText : c.text;
  const accentText = theme === 'gold' ? c.authText : c.turquoiseText;
  return StyleSheet.create({
    container: { flex: 1 },
    scroll: { paddingHorizontal: 20, paddingTop: LOGO_SAFE_TOP + 28, paddingBottom: 40 },
    centerBox: { alignItems: 'center', justifyContent: 'center', paddingVertical: 48 },
    stateTitle: { fontSize: 15, fontWeight: '700', color: textColor, marginBottom: 16, textAlign: 'center' },
    card: {
      backgroundColor: c.authSurface + 'CC', borderRadius: 16, borderWidth: 1, borderColor: c.authBorder,
      padding: 16, marginBottom: 16,
    },
    cardTitle: { fontSize: 11, fontWeight: '700', color: c.authTextSecondary, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 10 },
    totalLabel: { fontSize: 13, color: c.authTextSecondary },
    totalValue: { fontSize: 28, fontWeight: '800', color: accentText, marginVertical: 4 },
    muted: { fontSize: 12, color: c.authTextSecondary },
    row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 7 },
    rowLabel: { fontSize: 13, color: c.authTextSecondary },
    rowValue: { fontSize: 13, fontWeight: '600', color: textColor, textAlign: 'right' },
    rowTotal: { borderTopWidth: 1, borderTopColor: c.authBorder, marginTop: 6, paddingTop: 10 },
    rowTotalText: { fontSize: 15, fontWeight: '800', color: textColor },
    actions: { flexDirection: 'row', gap: 10 },
    actionCard: {
      flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8,
      backgroundColor: c.authSurface + 'CC', borderRadius: 14, borderWidth: 1, borderColor: c.authBorder,
      paddingVertical: 14, paddingHorizontal: 14,
    },
    actionText: { fontSize: 12.5, fontWeight: '700', color: textColor, flexShrink: 1 },
    primaryBtn: { backgroundColor: c.turquoise, borderRadius: 12, paddingHorizontal: 20, paddingVertical: 11 },
    primaryBtnText: { fontSize: 13, fontWeight: '700', color: c.black },
  });
}
