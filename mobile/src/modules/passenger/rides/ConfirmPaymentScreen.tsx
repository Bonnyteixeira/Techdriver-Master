import React, { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, ActivityIndicator, Modal } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import { ChevronDown } from 'lucide-react-native';
import { useTheme, ThemeColors, ThemeMode } from '@shared/theme';
import { ScreenBackground, LOGO_SAFE_TOP } from '@shared/components';
import { Routes } from '@navigation/routes';
import { biometrics } from '@core/security/biometrics';
import { secureStorage } from '@core/storage/secureStore';
import { usePassengerStore } from '../store/passenger.store';
import { rideRequestService } from '../services/ride-request.service';
import { RideEstimateDto, RidePaymentMethod, CustomServiceOptionDto } from '../types/rideRequest.types';
import { paymentMethodsService } from '../payments/payment-methods.service';
import { PassengerCardDto } from '../payments/payment.types';
import {
  ridePaymentService, ConfigPagamentoCorrida, opcaoDisponivel, cartoesDoMetodo, cartaoInicial,
  novaChaveIdempotencia, destinoAposSolicitar, mensagemDeErro,
} from '../payments/ridePayment.service';
import { paradasParaPayload } from './rideRoute';
import { precisaNovaCotacao, erroDeCotacao, precoMudou, resumoDaCotacao } from './rideQuote';

const fmtBRL = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const fmtDuration = (min: number) => {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${h}:${String(m).padStart(2, '0')} min`;
};

const PAYMENT_LABEL: Record<RidePaymentMethod, string> = {
  DINHEIRO: 'Dinheiro', PIX: 'Pix', CARTAO_CREDITO: 'Cartão de Crédito',
  CARTAO_DEBITO: 'Cartão de Débito', CARTEIRA_DIGITAL: 'Carteira',
};

const ehCartao = (m: RidePaymentMethod) => m === 'CARTAO_CREDITO' || m === 'CARTAO_DEBITO';
const rotuloCartao = (c: PassengerCardDto) => `${c.brand ?? 'Cartão'} final ${c.last4 ?? '••••'}`;

type LocalPoint = { address: string; lat: number; lng: number };

// Etapa 2 — Confirmação e pagamento. O app só reflete o servidor:
//  • RN-045 / CAP-02 — formas aceitas pela cidade (franquia ∩ regra do
//    roteador com gateway capaz), com o motivo de cada indisponível;
//  • TELA-16 / F3-02 — o passageiro escolhe QUAL cartão (só os do tipo do
//    método), em vez de cobrar sempre o principal;
//  • RN-051 / T-04 — Idempotency-Key por tentativa: retry depois de queda de
//    rede devolve a mesma corrida, sem cobrar duas vezes;
//  • D3 — Pix é pós-pago: nada é cobrado agora, o QR chega no fim da corrida;
//  • P0-04 / TELA-20 — cartão recusado leva à tela de falha (nova tentativa
//    na mesma corrida, F3-13).
export default function ConfirmPaymentScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { colors, theme } = useTheme();
  const s = createStyles(colors, theme);
  const { setDestination, setSelectedCategory, setSelectedPaymentMethod } = usePassengerStore();

  const {
    tenantId, passageiroId,
    origin, destination, stops,
    categoriaId, category, serviceOptionIds, services,
    estimate, notes, anexos, cupomCodigo, cupomCotado: cupomCotadoInicial,
    selectedPayment: initialPayment, paymentMethods, walletBalance,
  }: {
    tenantId: string; passageiroId: string;
    origin: LocalPoint; destination: LocalPoint; stops: LocalPoint[];
    categoriaId: string; category: { id: string; name: string } | null;
    serviceOptionIds: string[]; services: CustomServiceOptionDto[];
    estimate: RideEstimateDto | null; notes?: string; anexos?: string[]; cupomCodigo?: string;
    cupomCotado?: string;
    selectedPayment: RidePaymentMethod; paymentMethods: { aceitaDinheiro: boolean; cards: { id: string; brand: string | null; last4: string | null }[] } | null;
    walletBalance: number | null;
  } = route.params;

  const [selectedPayment, setSelectedPayment] = useState<RidePaymentMethod>(initialPayment);
  // RN-041 / P0-12 — cotação em uso (começa com a da tela anterior) e o cupom
  // com que ela foi emitida. POST /corridas exige o quoteId e cobra o preço
  // travado nele; vencida ou com outro cupom, é refeita antes de criar.
  const [cotacao, setCotacao] = useState<RideEstimateDto | null>(estimate);
  const [cupomCotado, setCupomCotado] = useState<string | undefined>(cupomCotadoInicial);
  const [paymentPickerOpen, setPaymentPickerOpen] = useState(false);
  const [cardPickerOpen, setCardPickerOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [config, setConfig] = useState<ConfigPagamentoCorrida | null>(null);
  const [cards, setCards] = useState<PassengerCardDto[]>([]);
  const [cartaoId, setCartaoId] = useState<string | null>(null);
  // RN-051 — uma chave por tentativa; trocar método/cartão é outra tentativa.
  const chaveRef = useRef<string | null>(null);

  useEffect(() => {
    ridePaymentService.getConfig().then(setConfig).catch(() => setConfig(null));
    paymentMethodsService.listCards()
      .then((cs) => { setCards(cs); setCartaoId(cartaoInicial(cs, initialPayment)); })
      .catch(() => setCards([]));
  }, []);

  const escolherMetodo = (m: RidePaymentMethod) => {
    setSelectedPayment(m);
    setCartaoId(cartaoInicial(cards, m));
    chaveRef.current = null;
    setPaymentPickerOpen(false);
  };

  const motivoIndisponivel = (m: RidePaymentMethod): string | undefined => {
    const srv = opcaoDisponivel(config, m);
    if (!srv.disponivel) return srv.motivo ?? 'Indisponível nesta cidade.';
    if (m === 'DINHEIRO' && paymentMethods && !paymentMethods.aceitaDinheiro) return 'Ative "aceito pagar em dinheiro" em Formas de Pagamento.';
    if (ehCartao(m) && cartoesDoMetodo(cards, m).length === 0) return 'Cadastre um cartão deste tipo em Formas de Pagamento.';
    return undefined;
  };

  const paymentOptions: { value: RidePaymentMethod; label: string; motivo?: string }[] = (
    ['DINHEIRO', 'PIX', 'CARTAO_CREDITO', 'CARTAO_DEBITO', 'CARTEIRA_DIGITAL'] as RidePaymentMethod[]
  ).map((value) => ({
    value,
    label: value === 'CARTEIRA_DIGITAL' ? `Carteira${walletBalance != null ? ` · ${fmtBRL(walletBalance)}` : ''}` : PAYMENT_LABEL[value],
    motivo: motivoIndisponivel(value),
  }));

  const cartoesCompat = cartoesDoMetodo(cards, selectedPayment);
  const cartaoEscolhido = cartoesCompat.find((c) => c.id === cartaoId) ?? null;

  const irParaBusca = (id: string) => {
    setDestination({ address: destination.address, latitude: destination.lat, longitude: destination.lng });
    if (category) {
      setSelectedCategory({
        id: category.id, name: category.name, description: '', iconUrl: '',
        estimatedFare: cotacao?.total ?? 0, estimatedMinutes: cotacao?.tempoMin ?? 0,
      });
    }
    setSelectedPaymentMethod(selectedPayment);
    navigation.replace(Routes.PASSENGER_RIDE_TRACKING, { corridaId: id });
  };

  // "Confirmar pagamento com biometria" (Tela Forma de Pagamento) — mesmo
  // mecanismo local do Login com Biometria (core/security/biometrics.ts),
  // só que aqui é confirmação por corrida, não cadastro de dispositivo. Só
  // pede quando o passageiro ativou a preferência; sem ela, segue direto
  // (comportamento de sempre).
  const confirmarBiometriaSeAtivado = async (): Promise<boolean> => {
    const ativo = await secureStorage.getConfirmPaymentWithBiometrics().catch(() => false);
    if (!ativo) return true;
    const ok = await biometrics.authenticate('Confirme para finalizar o pagamento').catch(() => false);
    if (!ok) setError('Autenticação biométrica necessária para confirmar o pagamento.');
    return ok;
  };

  // Nova cotação com os MESMOS dados da corrida que vai ser criada (inclusive
  // o cupom — a cotação trava o preço já com o desconto).
  const recotar = async (): Promise<RideEstimateDto> => {
    const nova = await rideRequestService.estimateRide({
      tenantId,
      origemLat: origin.lat, origemLng: origin.lng, destinoLat: destination.lat, destinoLng: destination.lng,
      paradas: stops.map((p) => ({ lat: p.lat, lng: p.lng })),
      categoriaId, serviceOptionIds, cupomCodigo,
    });
    setCotacao(nova);
    setCupomCotado(cupomCodigo);
    return nova;
  };

  // F3-01 — a tela anterior cota SEM cupom; com cupom aplicado, refaz a
  // cotação já ao abrir para o total exibido ser o do servidor (com o
  // desconto que ele aceitou), nunca uma subtração feita no app.
  const [recotando, setRecotando] = useState(() => precisaNovaCotacao(estimate, cupomCotadoInicial, cupomCodigo));
  useEffect(() => {
    if (!recotando) return;
    // recotar() só chama setState depois do await (assíncrono) — falso positivo.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    recotar()
      .catch(() => setError('Não foi possível atualizar o valor da corrida. Tente novamente.'))
      .finally(() => setRecotando(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleConfirmar = async () => {
    setError(null);
    const motivo = motivoIndisponivel(selectedPayment);
    if (motivo) { setError(motivo); return; }
    if (ehCartao(selectedPayment) && !cartaoEscolhido) { setError('Escolha o cartão.'); return; }
    if (!(await confirmarBiometriaSeAtivado())) return;
    setSubmitting(true);
    try {
      let emUso = cotacao;
      if (precisaNovaCotacao(cotacao, cupomCotado, cupomCodigo)) {
        const anterior = cotacao;
        emUso = await recotar();
        // Preço mudou desde o que o passageiro viu: mostra o novo e pede uma
        // segunda confirmação — nunca cria a corrida por um valor não visto.
        if (precoMudou(anterior, emUso)) {
          chaveRef.current = null;
          setError(`O preço foi atualizado para ${fmtBRL(emUso.total)}. Confira e confirme novamente.`);
          return;
        }
      }
      if (!chaveRef.current) chaveRef.current = novaChaveIdempotencia();
      const result = await rideRequestService.createRide({
        quoteId: emUso?.quoteId,
        tenantId, passageiroId,
        origemEndereco: origin.address, origemLat: origin.lat, origemLng: origin.lng,
        destinoEndereco: destination.address, destinoLat: destination.lat, destinoLng: destination.lng,
        paradas: paradasParaPayload(stops),
        categoriaId, serviceOptionIds,
        pagamentoMetodo: selectedPayment,
        observacaoPassageiro: notes,
        anexos,
        cupomCodigo,
        ...(ehCartao(selectedPayment) && cartaoEscolhido ? { cartaoId: cartaoEscolhido.id } : {}),
      }, chaveRef.current);

      if (destinoAposSolicitar(result.pagamento) === 'FALHA') {
        navigation.replace(Routes.PASSENGER_PAYMENT_FAILED, {
          corridaId: result.id, metodo: selectedPayment, motivo: result.pagamento?.motivoRecusa ?? null,
        });
        return;
      }
      irParaBusca(result.id);
    } catch (err: any) {
      // Erro de validação (método, cartão, Pix em aberto…) é definitivo para
      // esta tentativa; queda de rede reusa a mesma chave no próximo toque.
      if (err?.response) chaveRef.current = null;
      if (erroDeCotacao(err)) {
        // Cotação recusada (venceu/foi usada/divergiu) — já busca a nova para
        // a próxima confirmação mostrar o preço certo.
        const nova = await recotar().catch(() => null);
        setError(nova
          ? `A cotação expirou. Novo valor: ${fmtBRL(nova.total)}. Confirme novamente.`
          : 'A cotação expirou. Volte e refaça a estimativa.');
        return;
      }
      setError(mensagemDeErro(err, 'Não foi possível processar o pagamento. Tente novamente.'));
    } finally {
      setSubmitting(false);
    }
  };

  const { tarifaBase, totalServicos, desconto, total: totalFinal, cupomMensagem } = resumoDaCotacao(cotacao);

  // RN-078 — o servidor confere de novo (allowsScheduling + antecedência).
  const podeAgendar = !!cotacao?.categoria?.allowsScheduling;
  const irParaAgendar = () => navigation.navigate(Routes.PASSENGER_SCHEDULE_RIDE, {
    tenantId, origin, destination, stops, categoriaId, category, serviceOptionIds,
    notes, cupomCodigo, selectedPayment,
  });

  return (
    <ScreenBackground>
      <SafeAreaView style={s.container}>
        <View style={s.header}>
          <TouchableOpacity style={s.backBtn} onPress={() => navigation.goBack()} activeOpacity={0.8}>
            <Text style={s.backText}>‹</Text>
          </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <Text style={s.title}>Confirmar Corrida</Text>
            <Text style={s.subtitle}>Revise as informações antes de continuar.</Text>
          </View>
        </View>

        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 24 }}>
          {/* Resumo da viagem */}
          <View style={s.card}>
            <View style={s.summaryRow}>
              <Text style={s.summaryLabel}>Origem</Text>
              <Text style={s.summaryValue} numberOfLines={2}>{origin.address}</Text>
            </View>
            {stops.map((stop, i) => (
              <View key={i} style={s.summaryRow}>
                <Text style={s.summaryLabel}>Parada {i + 1}</Text>
                <Text style={s.summaryValue} numberOfLines={2}>{stop.address}</Text>
              </View>
            ))}
            <View style={s.summaryRow}>
              <Text style={s.summaryLabel}>Destino</Text>
              <Text style={s.summaryValue} numberOfLines={2}>{destination.address}</Text>
            </View>
            <View style={s.summaryRow}>
              <Text style={s.summaryLabel}>Categoria</Text>
              <Text style={s.summaryValue}>{category?.name ?? '—'}</Text>
            </View>
            {services.length > 0 && (
              <View style={s.summaryRow}>
                <Text style={s.summaryLabel}>Serviços</Text>
                <Text style={s.summaryValue}>{services.map((sv) => sv.nome).join(', ')}</Text>
              </View>
            )}
            <View style={s.summaryRowSplit}>
              <View>
                <Text style={s.summaryLabel}>Distância</Text>
                <Text style={s.summaryValue}>{cotacao ? `${cotacao.distanciaKm.toFixed(1)} km` : '—'}</Text>
              </View>
              <View>
                <Text style={s.summaryLabel}>Tempo</Text>
                <Text style={s.summaryValue}>{cotacao ? fmtDuration(cotacao.tempoMin) : '—'}</Text>
              </View>
            </View>
          </View>

          {/* Resumo financeiro */}
          <View style={s.card}>
            <View style={s.summaryRow}>
              <Text style={s.summaryLabel}>Valor Base</Text>
              <Text style={s.summaryValue}>{fmtBRL(tarifaBase)}</Text>
            </View>
            {totalServicos > 0 && (
              <View style={s.summaryRow}>
                <Text style={s.summaryLabel}>Adicionais</Text>
                <Text style={s.summaryValue}>{fmtBRL(totalServicos)}</Text>
              </View>
            )}
            {desconto > 0 && (
              <View style={s.summaryRow}>
                <Text style={s.summaryLabel}>Cupom ({cupomCodigo})</Text>
                <Text style={[s.summaryValue, { color: colors.success }]}>−{fmtBRL(desconto)}</Text>
              </View>
            )}
            {!!cupomCodigo && desconto === 0 && !!cupomMensagem && !recotando && (
              <Text style={[s.summaryLabel, { color: colors.error }]}>Cupom {cupomCodigo}: {cupomMensagem}</Text>
            )}
            <View style={s.totalDivider} />
            <View style={s.summaryRowSplit}>
              <Text style={s.totalLabel}>Total da Corrida</Text>
              {recotando
                ? <ActivityIndicator size="small" color={colors.turquoise} />
                : <Text style={s.totalValue}>{fmtBRL(totalFinal)}</Text>}
            </View>
          </View>

          {/* Forma de pagamento */}
          <Text style={s.sectionTitle}>Forma de pagamento</Text>
          <TouchableOpacity style={s.paymentSelector} onPress={() => setPaymentPickerOpen(true)} activeOpacity={0.8}>
            <Text style={s.paymentSelectorText}>{PAYMENT_LABEL[selectedPayment]}</Text>
            <ChevronDown size={18} color={colors.authTextSecondary} />
          </TouchableOpacity>

          {ehCartao(selectedPayment) && cartoesCompat.length > 0 && (
            <TouchableOpacity style={s.paymentSelector} onPress={() => setCardPickerOpen(true)} activeOpacity={0.8}>
              <Text style={s.paymentSelectorText}>{cartaoEscolhido ? rotuloCartao(cartaoEscolhido) : 'Escolher cartão'}</Text>
              <ChevronDown size={18} color={colors.authTextSecondary} />
            </TouchableOpacity>
          )}

          {selectedPayment === 'PIX' && (
            <View style={s.pixCard}>
              <Text style={s.pixHint}>
                O Pix é gerado no fim da corrida, pelo valor final. Você paga pelo QR Code ou copia e cola, aqui no app.
              </Text>
            </View>
          )}

          {error && <Text style={s.errorText}>{error}</Text>}
        </ScrollView>

        <View style={s.footer}>
          <TouchableOpacity
            style={[s.submitBtn, (submitting || recotando) && s.submitBtnDisabled]}
            onPress={handleConfirmar}
            disabled={submitting || recotando}
            activeOpacity={0.85}
          >
            {submitting ? <ActivityIndicator color={colors.black} /> : <Text style={s.submitBtnText}>Confirmar e Continuar  →</Text>}
          </TouchableOpacity>
          {/* RN-078 — mesma corrida, para outro horário (só categoria agendável). */}
          {podeAgendar && (
            <TouchableOpacity style={s.scheduleBtn} onPress={irParaAgendar} disabled={submitting} activeOpacity={0.8}>
              <Text style={s.secondaryBtnText}>Agendar para depois</Text>
            </TouchableOpacity>
          )}
        </View>
      </SafeAreaView>

      <Modal visible={paymentPickerOpen} animationType="fade" transparent onRequestClose={() => setPaymentPickerOpen(false)}>
        <TouchableOpacity style={s.pickerOverlay} activeOpacity={1} onPress={() => setPaymentPickerOpen(false)}>
          <View style={s.pickerCard}>
            {paymentOptions.map((opt) => (
              <TouchableOpacity
                key={opt.value}
                style={[s.pickerRow, !!opt.motivo && s.pickerRowDisabled]}
                disabled={!!opt.motivo}
                onPress={() => escolherMetodo(opt.value)}
                activeOpacity={0.7}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[s.pickerRowText, opt.value === selectedPayment && s.pickerRowTextSel]}>{opt.label}</Text>
                  {opt.motivo ? <Text style={s.pickerRowHint}>{opt.motivo}</Text> : null}
                </View>
                {opt.value === selectedPayment && <Text style={s.pickerRowCheck}>✓</Text>}
              </TouchableOpacity>
            ))}
          </View>
        </TouchableOpacity>
      </Modal>

      {/* TELA-16 — PASSENGER_SELECT_CARD: qual cartão paga esta corrida */}
      <Modal visible={cardPickerOpen} animationType="fade" transparent onRequestClose={() => setCardPickerOpen(false)}>
        <TouchableOpacity style={s.pickerOverlay} activeOpacity={1} onPress={() => setCardPickerOpen(false)}>
          <View style={s.pickerCard}>
            {cartoesCompat.map((c) => (
              <TouchableOpacity
                key={c.id}
                style={s.pickerRow}
                onPress={() => { setCartaoId(c.id); chaveRef.current = null; setCardPickerOpen(false); }}
                activeOpacity={0.7}
              >
                <Text style={[s.pickerRowText, c.id === cartaoId && s.pickerRowTextSel]}>
                  {rotuloCartao(c)}{c.isPrincipal ? ' · principal' : ''}
                </Text>
                {c.id === cartaoId && <Text style={s.pickerRowCheck}>✓</Text>}
              </TouchableOpacity>
            ))}
          </View>
        </TouchableOpacity>
      </Modal>
    </ScreenBackground>
  );
}

function createStyles(c: ThemeColors, theme: ThemeMode) {
  const textColor = theme === 'gold' ? c.authText : c.text;
  const accentText = theme === 'gold' ? c.authText : c.turquoiseText;
  return StyleSheet.create({
    container: { flex: 1 },
    header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingTop: LOGO_SAFE_TOP + 16, marginBottom: 16 },
    backBtn: {
      width: 40, height: 40, borderRadius: 20, marginRight: 12,
      backgroundColor: c.authSurface, borderWidth: 1, borderColor: c.authBorder,
      alignItems: 'center', justifyContent: 'center',
    },
    backText: { fontSize: 26, color: textColor, lineHeight: 28 },
    title: { fontSize: 20, fontWeight: '700', color: textColor },
    subtitle: { fontSize: 13, color: c.authTextSecondary, marginTop: 2 },

    card: {
      marginHorizontal: 20, marginBottom: 26, padding: 16,
      backgroundColor: c.authSurface, borderRadius: 14, borderWidth: 1, borderColor: c.authBorder,
    },
    summaryRow: { marginBottom: 12 },
    summaryRowSplit: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    summaryLabel: { fontSize: 11, color: c.authTextSecondary, textTransform: 'uppercase', letterSpacing: 0.4, marginBottom: 3 },
    summaryValue: { fontSize: 14, color: textColor, fontWeight: '500' },
    totalDivider: { height: 1, backgroundColor: c.authBorder, marginVertical: 10 },
    totalLabel: { fontSize: 13, fontWeight: '700', color: textColor, textTransform: 'uppercase', letterSpacing: 0.4 },
    totalValue: { fontSize: 24, fontWeight: '800', color: accentText },

    sectionTitle: {
      fontSize: 12, fontWeight: '700', color: accentText, textTransform: 'uppercase',
      letterSpacing: 0.6, marginHorizontal: 20, marginTop: 4, marginBottom: 12,
    },
    paymentSelector: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
      marginHorizontal: 20, marginBottom: 16,
      backgroundColor: c.authSurface, borderRadius: 12, borderWidth: 1, borderColor: c.authBorder,
      paddingHorizontal: 14, paddingVertical: 14,
    },
    paymentSelectorText: { fontSize: 14, fontWeight: '600', color: textColor },

    pixCard: {
      marginHorizontal: 20, marginBottom: 16, padding: 16,
      backgroundColor: c.authSurface, borderRadius: 14, borderWidth: 1, borderColor: c.authBorder,
    },
    pixQr: { width: 200, height: 200, alignSelf: 'center', marginBottom: 14, borderRadius: 12 },
    pixHint: { fontSize: 12.5, color: c.authTextSecondary, textAlign: 'center', marginBottom: 14 },
    secondaryBtn: {
      backgroundColor: c.authBg, borderRadius: 12, borderWidth: 1, borderColor: c.authBorder,
      paddingVertical: 13, alignItems: 'center',
    },
    secondaryBtnText: { fontSize: 14, fontWeight: '700', color: textColor },
    waitingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, marginTop: 16 },
    waitingText: { fontSize: 12.5, color: c.authTextSecondary },

    errorText: { color: c.error, fontSize: 13, textAlign: 'center', marginHorizontal: 20, marginTop: 4 },

    footer: {
      paddingHorizontal: 20, paddingTop: 12, paddingBottom: 20,
      borderTopWidth: 1, borderTopColor: c.authBorder, backgroundColor: c.authBg,
    },
    submitBtn: {
      backgroundColor: c.turquoise, borderRadius: 14, paddingVertical: 16, alignItems: 'center',
      shadowColor: c.turquoise, shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.35, shadowRadius: 12, elevation: 8,
    },
    submitBtnDisabled: { opacity: 0.4 },
    scheduleBtn: {
      marginTop: 10, backgroundColor: c.authSurface, borderRadius: 14, borderWidth: 1, borderColor: c.authBorder,
      paddingVertical: 13, alignItems: 'center',
    },
    submitBtnText: { fontSize: 16, fontWeight: '700', color: c.black },
    cancelBtn: {
      backgroundColor: c.authSurface, borderRadius: 14, paddingVertical: 15, alignItems: 'center',
      borderWidth: 1, borderColor: c.error,
    },
    cancelBtnText: { fontSize: 14, fontWeight: '700', color: c.error },

    pickerOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'center', paddingHorizontal: 32 },
    pickerCard: {
      backgroundColor: c.authBg, borderRadius: 16, borderWidth: 1, borderColor: c.authBorder,
      paddingVertical: 6, overflow: 'hidden',
    },
    pickerRow: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
      paddingHorizontal: 18, paddingVertical: 15,
      borderBottomWidth: 1, borderBottomColor: c.authBorder,
    },
    pickerRowDisabled: { opacity: 0.4 },
    pickerRowText: { fontSize: 14.5, color: textColor, fontWeight: '500' },
    pickerRowTextSel: { color: accentText, fontWeight: '700' },
    pickerRowCheck: { color: accentText, fontWeight: '700', fontSize: 15 },
    pickerRowHint: { fontSize: 11.5, color: c.authTextSecondary, marginTop: 3 },
  });
}
