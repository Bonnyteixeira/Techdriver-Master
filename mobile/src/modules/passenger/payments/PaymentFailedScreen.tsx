import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useTheme, ThemeColors, ThemeMode } from '@shared/theme';
import { ScreenBackground, ScreenHeader, LOGO_SAFE_TOP } from '@shared/components';
import { Routes } from '@navigation/routes';
import { rideRequestService } from '../services/ride-request.service';
import { paymentMethodsService } from './payment-methods.service';
import { PassengerCardDto, RidePaymentMethod } from './payment.types';
import AddCardSheet from './AddCardSheet';
import {
  ridePaymentService, ConfigPagamentoCorrida, opcaoDisponivel, aposNovaTentativa, mensagemDeErro,
} from './ridePayment.service';

// P0-04 / TELA-20 — PASSENGER_PAYMENT_FAILED: o cartão foi recusado e a
// corrida NÃO foi despachada. O passageiro tenta de novo NA MESMA corrida
// (F3-13 — nunca cria outra): o mesmo cartão, outro cartão, um cartão novo
// (SDK do gateway) ou Pix pós-pago, se a cidade aceitar. Sem nova tentativa
// dentro da janela do servidor, a corrida é cancelada automaticamente.
export default function PaymentFailedScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const corridaId: string = route.params?.corridaId;
  const metodoInicial: RidePaymentMethod = route.params?.metodo ?? 'CARTAO_CREDITO';
  const { colors, theme } = useTheme();
  const s = createStyles(colors, theme);

  const [motivo, setMotivo] = useState<string | null>(route.params?.motivo ?? null);
  const [config, setConfig] = useState<ConfigPagamentoCorrida | null>(null);
  const [cards, setCards] = useState<PassengerCardDto[]>([]);
  const [cartaoAtual, setCartaoAtual] = useState<string | null>(null);
  const [enviando, setEnviando] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [addCard, setAddCard] = useState(false);

  const carregarCartoes = () => paymentMethodsService.listCards().then(setCards).catch(() => setCards([]));
  useEffect(() => {
    ridePaymentService.getConfig().then(setConfig).catch(() => setConfig(null));
    ridePaymentService.getPagamento(corridaId)
      .then((p) => { setCartaoAtual(p.cartaoId); if (p.motivoRecusa) setMotivo(p.motivoRecusa); })
      .catch(() => {});
    carregarCartoes();
  }, [corridaId]);

  const tentar = async (metodo: RidePaymentMethod, cartaoId: string | null, chave: string) => {
    setErro(null);
    setEnviando(chave);
    try {
      const p = await ridePaymentService.novaTentativa(corridaId, metodo, cartaoId);
      if (aposNovaTentativa(p) === 'RECUSADO') {
        setMotivo(p.motivoRecusa ?? 'O cartão foi recusado de novo.');
        return;
      }
      navigation.replace(Routes.PASSENGER_RIDE_TRACKING, { corridaId });
    } catch (err) {
      setErro(mensagemDeErro(err, 'Não foi possível tentar de novo agora.'));
    } finally {
      setEnviando(null);
    }
  };

  const cancelar = async () => {
    setEnviando('cancelar');
    await rideRequestService.cancelarCorrida(corridaId, 'PASSAGEIRO_CANCELOU').catch(() => {});
    setEnviando(null);
    navigation.navigate(Routes.PASSENGER_HOME);
  };

  const pixDisponivel = opcaoDisponivel(config, 'PIX').disponivel;
  const cartaoDisponivel = (m: RidePaymentMethod) => opcaoDisponivel(config, m).disponivel;
  const metodoDoCartao = (c: PassengerCardDto): RidePaymentMethod => (c.tipo === 'DEBITO' ? 'CARTAO_DEBITO' : 'CARTAO_CREDITO');
  const outrosCartoes = cards.filter((c) => c.id !== cartaoAtual && cartaoDisponivel(metodoDoCartao(c)));
  const ocupado = enviando !== null;

  return (
    <ScreenBackground>
      <SafeAreaView style={s.container}>
        <ScrollView contentContainerStyle={s.scroll}>
          <ScreenHeader title="Pagamento recusado" subtitle={`Corrida #${String(corridaId).slice(0, 8).toUpperCase()}`} onBack={() => navigation.navigate(Routes.PASSENGER_HOME)} />

          <View style={s.alerta}>
            <Text style={s.alertaTitulo}>Não conseguimos cobrar no cartão</Text>
            <Text style={s.info}>{motivo ?? 'O emissor recusou a cobrança.'} Nada foi cobrado. Escolha como continuar — a corrida segue reservada por alguns minutos.</Text>
          </View>

          {cartaoAtual && cartaoDisponivel(metodoInicial) && (
            <TouchableOpacity style={s.primaryBtn} disabled={ocupado} onPress={() => tentar(metodoInicial, cartaoAtual, 'mesmo')} activeOpacity={0.85}>
              {enviando === 'mesmo' ? <ActivityIndicator color={colors.black} /> : <Text style={s.primaryBtnText}>Tentar de novo no mesmo cartão</Text>}
            </TouchableOpacity>
          )}

          {outrosCartoes.length > 0 && <Text style={s.label}>Usar outro cartão</Text>}
          {outrosCartoes.map((c) => (
            <TouchableOpacity key={c.id} style={s.opcao} disabled={ocupado} onPress={() => tentar(metodoDoCartao(c), c.id, c.id)} activeOpacity={0.8}>
              {enviando === c.id ? <ActivityIndicator color={colors.turquoise} /> : (
                <Text style={s.opcaoText}>{c.brand ?? 'Cartão'} final {c.last4 ?? '••••'} · {c.tipo === 'DEBITO' ? 'débito' : 'crédito'}</Text>
              )}
            </TouchableOpacity>
          ))}

          <TouchableOpacity style={s.opcao} disabled={ocupado} onPress={() => setAddCard(true)} activeOpacity={0.8}>
            <Text style={s.opcaoText}>Cadastrar um cartão novo</Text>
          </TouchableOpacity>

          {pixDisponivel && (
            <TouchableOpacity style={s.opcao} disabled={ocupado} onPress={() => tentar('PIX', null, 'pix')} activeOpacity={0.8}>
              {enviando === 'pix' ? <ActivityIndicator color={colors.turquoise} /> : <Text style={s.opcaoText}>Pagar com Pix no fim da corrida</Text>}
            </TouchableOpacity>
          )}

          {erro && <Text style={s.erro}>{erro}</Text>}

          <TouchableOpacity style={s.cancelBtn} disabled={ocupado} onPress={cancelar} activeOpacity={0.8}>
            {enviando === 'cancelar' ? <ActivityIndicator color={colors.error} /> : <Text style={s.cancelBtnText}>Cancelar a corrida</Text>}
          </TouchableOpacity>
        </ScrollView>
      </SafeAreaView>

      <AddCardSheet
        visible={addCard}
        onClose={() => setAddCard(false)}
        onSaved={(c) => { setAddCard(false); carregarCartoes(); void tentar(metodoDoCartao(c), c.id, c.id); }}
      />
    </ScreenBackground>
  );
}

function createStyles(c: ThemeColors, theme: ThemeMode) {
  const textColor = theme === 'gold' ? c.authText : c.text;
  return StyleSheet.create({
    container: { flex: 1 },
    scroll: { paddingHorizontal: 20, paddingTop: LOGO_SAFE_TOP + 28, paddingBottom: 40 },
    alerta: {
      backgroundColor: c.authSurface, borderRadius: 14, borderWidth: 1, borderColor: c.error,
      padding: 16, marginTop: 8, marginBottom: 16,
    },
    alertaTitulo: { fontSize: 16, fontWeight: '800', color: textColor, marginBottom: 6 },
    info: { fontSize: 12.5, color: c.authTextSecondary, lineHeight: 18 },
    label: { fontSize: 11, fontWeight: '700', color: c.authTextSecondary, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 8, marginTop: 16 },
    opcao: {
      backgroundColor: c.authSurface, borderRadius: 12, borderWidth: 1, borderColor: c.authBorder,
      paddingVertical: 14, paddingHorizontal: 14, marginTop: 10, alignItems: 'center',
    },
    opcaoText: { fontSize: 14, fontWeight: '600', color: textColor },
    erro: { fontSize: 13, color: c.error, marginVertical: 10, textAlign: 'center' },
    primaryBtn: { backgroundColor: c.turquoise, borderRadius: 14, paddingVertical: 14, paddingHorizontal: 24, alignItems: 'center', marginTop: 4 },
    primaryBtnText: { fontSize: 14, fontWeight: '700', color: c.black },
    cancelBtn: {
      backgroundColor: c.authSurface, borderRadius: 14, paddingVertical: 14, alignItems: 'center', marginTop: 24,
      borderWidth: 1, borderColor: c.error,
    },
    cancelBtnText: { fontSize: 14, fontWeight: '700', color: c.error },
  });
}
