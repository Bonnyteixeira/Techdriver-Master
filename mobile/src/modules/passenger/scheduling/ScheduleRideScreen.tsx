import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useTheme, ThemeColors, ThemeMode } from '@shared/theme';
import { ScreenBackground, ScreenHeader, LOGO_SAFE_TOP } from '@shared/components';
import { Routes } from '@navigation/routes';
import { rideRequestService } from '../services/ride-request.service';
import { RideEstimateDto, RidePaymentMethod } from '../types/rideRequest.types';
import { paradasParaPayload } from '../rides/rideRoute';
import { erroDeCotacao } from '../rides/rideQuote';
import {
  agendamentoService, diasDisponiveis, horariosDoDia, montarAgendadoPara, mensagemErroAgendamento,
} from './agendamento';

const fmtBRL = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

type LocalPoint = { address: string; lat: number; lng: number };

// RN-078 / TELA-13 — PASSENGER_SCHEDULE_RIDE: o passageiro escolhe dia e
// horário para a corrida que montou (mesma origem, paradas, destino,
// categoria, serviços, cupom e pagamento da confirmação). O preço mostrado é
// a cotação do servidor PARA AQUELE HORÁRIO (dinâmica do horário agendado) e
// fica travado no agendamento. Antecedência e categoria agendável são
// conferidas no servidor — a tela só não oferece horários já impossíveis.
export default function ScheduleRideScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { colors, theme } = useTheme();
  const s = createStyles(colors, theme);

  const {
    tenantId, origin, destination, stops, categoriaId, category,
    serviceOptionIds, notes, cupomCodigo, selectedPayment,
  }: {
    tenantId: string; origin: LocalPoint; destination: LocalPoint; stops: LocalPoint[];
    categoriaId: string; category: { id: string; name: string } | null;
    serviceOptionIds: string[]; notes?: string; cupomCodigo?: string; selectedPayment: RidePaymentMethod;
  } = route.params;

  const agora = useMemo(() => new Date(), []);
  const dias = useMemo(() => diasDisponiveis(agora), [agora]);
  const [diaChave, setDiaChave] = useState(dias[0].chave);
  const dia = dias.find((d) => d.chave === diaChave) ?? dias[0];
  const horarios = useMemo(() => horariosDoDia(dia.dia, agora), [dia, agora]);
  const [horario, setHorario] = useState<string | null>(null);

  const [cotacao, setCotacao] = useState<RideEstimateDto | null>(null);
  const [agendadoPara, setAgendadoPara] = useState<string | null>(null);
  const [cotando, setCotando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const escolherDia = (chave: string) => {
    setDiaChave(chave); setHorario(null); setCotacao(null); setErro(null);
  };

  const cotar = async (rotulo: string) => {
    const h = horarios.find((x) => x.rotulo === rotulo);
    if (!h) return;
    setHorario(rotulo); setCotacao(null); setErro(null);
    const iso = montarAgendadoPara(dia.dia, h.hora, h.minuto);
    setAgendadoPara(iso);
    setCotando(true);
    try {
      const nova = await rideRequestService.estimateRide({
        tenantId,
        origemLat: origin.lat, origemLng: origin.lng, destinoLat: destination.lat, destinoLng: destination.lng,
        paradas: stops.map((p) => ({ lat: p.lat, lng: p.lng })),
        categoriaId, serviceOptionIds, cupomCodigo, agendadoPara: iso,
      });
      setCotacao(nova);
    } catch (err) {
      setErro(mensagemErroAgendamento(err));
    } finally {
      setCotando(false);
    }
  };

  const agendar = async () => {
    if (!cotacao?.quoteId || !agendadoPara) return;
    setErro(null);
    setEnviando(true);
    try {
      await agendamentoService.agendar({
        quoteId: cotacao.quoteId, agendadoPara,
        origemEndereco: origin.address, origemLat: origin.lat, origemLng: origin.lng,
        destinoEndereco: destination.address, destinoLat: destination.lat, destinoLng: destination.lng,
        paradas: paradasParaPayload(stops),
        categoriaId, serviceOptionIds,
        pagamentoMetodo: selectedPayment,
        observacaoPassageiro: notes,
        cupomCodigo,
      });
      navigation.reset({
        index: 1,
        routes: [{ name: Routes.PASSENGER_HOME }, { name: Routes.PASSENGER_SCHEDULED_RIDES, params: { agendou: true } }],
      });
    } catch (err) {
      if (erroDeCotacao(err)) {
        // Cotação venceu entre a escolha e o envio — recota o mesmo horário.
        setErro('A cotação expirou. Confira o novo valor e confirme de novo.');
        if (horario) await cotar(horario);
        return;
      }
      setErro(mensagemErroAgendamento(err));
    } finally {
      setEnviando(false);
    }
  };

  return (
    <ScreenBackground>
      <SafeAreaView style={s.container}>
        <ScrollView contentContainerStyle={s.scroll}>
          <ScreenHeader title="Agendar corrida" subtitle={category?.name ?? undefined} onBack={() => navigation.goBack()} />

          <View style={s.card}>
            <Text style={s.label}>Origem</Text>
            <Text style={s.value} numberOfLines={2}>{origin.address}</Text>
            {stops.map((p, i) => (
              <View key={i}>
                <Text style={[s.label, { marginTop: 10 }]}>Parada {i + 1}</Text>
                <Text style={s.value} numberOfLines={2}>{p.address}</Text>
              </View>
            ))}
            <Text style={[s.label, { marginTop: 10 }]}>Destino</Text>
            <Text style={s.value} numberOfLines={2}>{destination.address}</Text>
          </View>

          <Text style={s.section}>Dia</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips}>
            {dias.map((d) => {
              const ativo = d.chave === diaChave;
              return (
                <TouchableOpacity key={d.chave} style={[s.chip, ativo && s.chipAtivo]} onPress={() => escolherDia(d.chave)} activeOpacity={0.75}>
                  <Text style={[s.chipText, ativo && s.chipTextAtivo]}>{d.rotulo}</Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          <Text style={s.section}>Horário</Text>
          {horarios.length === 0 ? (
            <Text style={s.info}>Não há mais horários disponíveis hoje. Escolha outro dia.</Text>
          ) : (
            <View style={s.grade}>
              {horarios.map((h) => {
                const ativo = h.rotulo === horario;
                return (
                  <TouchableOpacity key={h.rotulo} style={[s.hora, ativo && s.chipAtivo]} onPress={() => cotar(h.rotulo)} activeOpacity={0.75} disabled={cotando || enviando}>
                    <Text style={[s.chipText, ativo && s.chipTextAtivo]}>{h.rotulo}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}

          {cotando && <ActivityIndicator color={colors.turquoise} style={{ marginTop: 16 }} />}
          {cotacao && !cotando && (
            <View style={[s.card, { marginTop: 16 }]}>
              <Text style={s.label}>Valor para {dia.rotulo.toLowerCase()} às {horario}</Text>
              <Text style={s.total}>{fmtBRL(cotacao.total)}</Text>
              {!!cotacao.descontoCupom && cotacao.descontoCupom > 0 && (
                <Text style={s.info}>Inclui o desconto do cupom {cupomCodigo}.</Text>
              )}
              <Text style={s.info}>O valor fica travado no agendamento. Na hora marcada buscamos um motorista para você.</Text>
            </View>
          )}

          {erro ? <Text style={s.erro}>{erro}</Text> : null}
        </ScrollView>

        <View style={s.footer}>
          <TouchableOpacity
            style={[s.primaryBtn, (!cotacao || cotando || enviando) && { opacity: 0.4 }]}
            onPress={agendar}
            disabled={!cotacao || cotando || enviando}
            activeOpacity={0.85}
          >
            {enviando ? <ActivityIndicator color={colors.black} /> : <Text style={s.primaryBtnText}>Agendar corrida</Text>}
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    </ScreenBackground>
  );
}

function createStyles(c: ThemeColors, theme: ThemeMode) {
  const textColor = theme === 'gold' ? c.authText : c.text;
  const accentText = theme === 'gold' ? c.authText : c.turquoiseText;
  return StyleSheet.create({
    container: { flex: 1 },
    scroll: { paddingHorizontal: 20, paddingTop: LOGO_SAFE_TOP + 28, paddingBottom: 32 },
    card: { padding: 16, backgroundColor: c.authSurface, borderRadius: 14, borderWidth: 1, borderColor: c.authBorder },
    label: { fontSize: 11, color: c.authTextSecondary, textTransform: 'uppercase', letterSpacing: 0.4, marginBottom: 3 },
    value: { fontSize: 14, color: textColor, fontWeight: '500' },
    section: { fontSize: 12, fontWeight: '700', color: accentText, textTransform: 'uppercase', letterSpacing: 0.6, marginTop: 22, marginBottom: 10 },
    chips: { gap: 8, paddingRight: 8 },
    chip: { borderRadius: 16, borderWidth: 1, borderColor: c.authBorder, paddingHorizontal: 14, paddingVertical: 8 },
    chipAtivo: { backgroundColor: c.turquoise, borderColor: c.turquoise },
    chipText: { fontSize: 13, color: textColor },
    chipTextAtivo: { color: c.black, fontWeight: '700' },
    grade: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    hora: { width: '22%', borderRadius: 12, borderWidth: 1, borderColor: c.authBorder, paddingVertical: 9, alignItems: 'center' },
    total: { fontSize: 24, fontWeight: '800', color: accentText, marginVertical: 4 },
    info: { fontSize: 12.5, color: c.authTextSecondary, lineHeight: 18, marginTop: 4 },
    erro: { fontSize: 13, color: c.error, marginTop: 14, textAlign: 'center' },
    footer: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 20, borderTopWidth: 1, borderTopColor: c.authBorder, backgroundColor: c.authBg },
    primaryBtn: { backgroundColor: c.turquoise, borderRadius: 14, paddingVertical: 16, alignItems: 'center' },
    primaryBtnText: { fontSize: 16, fontWeight: '700', color: c.black },
  });
}
