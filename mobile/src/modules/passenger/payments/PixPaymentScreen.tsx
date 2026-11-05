import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, Image } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import * as Clipboard from 'expo-clipboard';
import { useTheme, ThemeColors, ThemeMode } from '@shared/theme';
import { ScreenBackground, ScreenHeader, LOGO_SAFE_TOP } from '@shared/components';
import { getSocket } from '@core/api/socket';
import { Routes } from '@navigation/routes';
import {
  ridePaymentService, PagamentoCorridaDto, estadoPix, segundosRestantes, mmss, mensagemDeErro,
} from './ridePayment.service';

const POLL_MS = 4000;
const fmtBRL = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

// TELA-18 PASSENGER_PIX_PAYMENT / TELA-19 PASSENGER_PIX_EXPIRED — Pix
// pós-pago da corrida (D3): gerado no fechamento pelo valor final do
// servidor; QR e copia-e-cola aqui. A contagem é a do servidor
// (`pixExpiraEm`) e a confirmação só vem do gateway (webhook assinado ou
// consulta) — o app nunca marca como pago. Pode ser reaberta a qualquer
// momento (retomada) e, vencido, gera um novo Pix (CAP-11).
export default function PixPaymentScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const corridaId: string = route.params?.corridaId;
  const { colors, theme } = useTheme();
  const s = createStyles(colors, theme);

  const [pagamento, setPagamento] = useState<PagamentoCorridaDto | null>(null);
  const [agora, setAgora] = useState(Date.now());
  const [copiado, setCopiado] = useState(false);
  const [gerando, setGerando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(() => {
    ridePaymentService.getPagamento(corridaId).then(setPagamento).catch(() => {});
  }, [corridaId]);

  useFocusEffect(useCallback(() => {
    carregar();
    const poll = setInterval(carregar, POLL_MS);
    const tick = setInterval(() => setAgora(Date.now()), 1000);
    const socket = getSocket();
    const onPagamento = () => carregar();
    socket?.on('ride.payment.updated', onPagamento);
    return () => { clearInterval(poll); clearInterval(tick); socket?.off('ride.payment.updated', onPagamento); };
  }, [carregar]));

  useEffect(() => { if (copiado) { const t = setTimeout(() => setCopiado(false), 2500); return () => clearTimeout(t); } }, [copiado]);

  const estado = estadoPix(pagamento, agora);
  const restante = segundosRestantes(pagamento?.pixExpiraEm, agora);

  const copiar = async () => {
    if (!pagamento?.pixPayload) return;
    await Clipboard.setStringAsync(pagamento.pixPayload);
    setCopiado(true);
  };

  const gerarNovo = async () => {
    setErro(null);
    setGerando(true);
    try {
      setPagamento(await ridePaymentService.reemitirPix(corridaId));
    } catch (err) {
      setErro(mensagemDeErro(err, 'Não foi possível gerar um novo Pix agora.'));
    } finally {
      setGerando(false);
    }
  };

  return (
    <ScreenBackground>
      <SafeAreaView style={s.container}>
        <ScrollView contentContainerStyle={s.scroll}>
          <ScreenHeader
            title={estado === 'EXPIRADO' ? 'Pix vencido' : 'Pagar com Pix'}
            subtitle={`Corrida #${String(corridaId).slice(0, 8).toUpperCase()}`}
            onBack={() => navigation.goBack()}
          />

          {pagamento?.valor != null && <Text style={s.valor}>{fmtBRL(pagamento.valor)}</Text>}

          {estado === 'GERANDO' && (
            <View style={s.box}>
              <ActivityIndicator color={colors.turquoise} />
              <Text style={s.info}>Gerando o seu Pix pelo valor final da corrida…</Text>
            </View>
          )}

          {estado === 'PAGAR' && pagamento && (
            <View style={s.card}>
              {pagamento.pixQrCode ? (
                <Image source={{ uri: `data:image/png;base64,${pagamento.pixQrCode}` }} style={s.qr} resizeMode="contain" />
              ) : null}
              {restante != null && <Text style={s.contagem}>Vence em {mmss(restante)}</Text>}
              <Text style={s.info}>Escaneie o QR Code no app do seu banco ou copie o código. A confirmação chega sozinha, em instantes.</Text>
              <TouchableOpacity style={s.primaryBtn} onPress={copiar} activeOpacity={0.85}>
                <Text style={s.primaryBtnText}>{copiado ? 'Código copiado!' : 'Copiar código Pix'}</Text>
              </TouchableOpacity>
              <View style={s.aguardando}>
                <ActivityIndicator size="small" color={colors.turquoise} />
                <Text style={s.info}>Aguardando a confirmação do banco…</Text>
              </View>
            </View>
          )}

          {estado === 'EXPIRADO' && (
            <View style={s.card}>
              <Text style={s.titulo}>O prazo do Pix acabou</Text>
              <Text style={s.info}>Nada foi cobrado. Gere um novo Pix para quitar a corrida — enquanto ela estiver em aberto, você não consegue pedir outra.</Text>
              <TouchableOpacity style={s.primaryBtn} onPress={gerarNovo} disabled={gerando} activeOpacity={0.85}>
                {gerando ? <ActivityIndicator color={colors.black} /> : <Text style={s.primaryBtnText}>Gerar novo Pix</Text>}
              </TouchableOpacity>
            </View>
          )}

          {estado === 'PAGO' && (
            <View style={s.card}>
              <Text style={s.titulo}>Pix confirmado</Text>
              <Text style={s.info}>Recebemos o pagamento da sua corrida. Obrigado!</Text>
              <TouchableOpacity style={s.primaryBtn} onPress={() => navigation.navigate(Routes.PASSENGER_HOME)} activeOpacity={0.85}>
                <Text style={s.primaryBtnText}>Concluir</Text>
              </TouchableOpacity>
            </View>
          )}

          {estado === 'ESTORNADO' && (
            <View style={s.card}>
              <Text style={s.titulo}>Pagamento devolvido</Text>
              <Text style={s.info}>O valor deste Pix foi devolvido para a sua conta.</Text>
            </View>
          )}

          {erro && <Text style={s.erro}>{erro}</Text>}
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
    valor: { fontSize: 28, fontWeight: '800', color: accentText, textAlign: 'center', marginVertical: 12 },
    box: { alignItems: 'center', paddingVertical: 32, gap: 12 },
    card: {
      backgroundColor: c.authSurface, borderRadius: 14, borderWidth: 1, borderColor: c.authBorder,
      padding: 16, marginTop: 8,
    },
    qr: { width: 220, height: 220, alignSelf: 'center', marginBottom: 12, borderRadius: 12 },
    contagem: { fontSize: 15, fontWeight: '700', color: textColor, textAlign: 'center', marginBottom: 8 },
    titulo: { fontSize: 18, fontWeight: '800', color: textColor, marginBottom: 6 },
    info: { fontSize: 12.5, color: c.authTextSecondary, lineHeight: 18, textAlign: 'center' },
    aguardando: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, marginTop: 14 },
    erro: { fontSize: 13, color: c.error, marginVertical: 10, textAlign: 'center' },
    primaryBtn: { backgroundColor: c.turquoise, borderRadius: 14, paddingVertical: 14, paddingHorizontal: 24, alignItems: 'center', marginTop: 14 },
    primaryBtnText: { fontSize: 14, fontWeight: '700', color: c.black },
  });
}
