import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, Alert, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import { useTheme, ThemeColors, ThemeMode } from '@shared/theme';
import { ScreenBackground, ScreenHeader, LOGO_SAFE_TOP } from '@shared/components';
import { Routes } from '@navigation/routes';
import {
  agendamentoService, AgendamentoDto, ordenarAgendamentos, rotuloQuando, ROTULO_STATUS, mensagemErroAgendamento,
} from './agendamento';

const fmtBRL = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

// RN-078 / TELA-14 — PASSENGER_SCHEDULED_RIDES: os agendamentos do próprio
// passageiro (GET /corridas/agendadas/minhas), com o valor travado e o
// cancelamento enquanto a corrida ainda não foi disparada.
export default function ScheduledRidesScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { colors, theme } = useTheme();
  const s = createStyles(colors, theme);

  const [lista, setLista] = useState<AgendamentoDto[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [falhou, setFalhou] = useState(false);
  const [cancelando, setCancelando] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(() => {
    setCarregando(true);
    agendamentoService.listar()
      .then((l) => { setLista(ordenarAgendamentos(l)); setFalhou(false); })
      .catch(() => setFalhou(true))
      .finally(() => setCarregando(false));
  }, []);
  useFocusEffect(carregar);

  const cancelar = (a: AgendamentoDto) => {
    Alert.alert('Cancelar agendamento', `Cancelar a corrida de ${rotuloQuando(a)}?`, [
      { text: 'Voltar', style: 'cancel' },
      {
        text: 'Cancelar agendamento', style: 'destructive',
        onPress: async () => {
          setErro(null);
          setCancelando(a.id);
          try {
            const atualizado = await agendamentoService.cancelar(a.id);
            setLista((l) => ordenarAgendamentos(l.map((x) => (x.id === a.id ? atualizado : x))));
          } catch (err) {
            setErro(mensagemErroAgendamento(err));
            carregar();
          } finally {
            setCancelando(null);
          }
        },
      },
    ]);
  };

  return (
    <ScreenBackground>
      <SafeAreaView style={s.container}>
        <ScrollView contentContainerStyle={s.scroll} refreshControl={<RefreshControl refreshing={false} onRefresh={carregar} />}>
          <ScreenHeader title="Corridas agendadas" onBack={() => navigation.goBack()} />

          {route.params?.agendou && <Text style={s.sucesso}>Corrida agendada! Na hora marcada buscamos um motorista para você.</Text>}
          {erro ? <Text style={s.erro}>{erro}</Text> : null}

          {carregando && lista.length === 0 ? (
            <ActivityIndicator color={colors.turquoise} style={{ marginTop: 40 }} />
          ) : falhou ? (
            <View style={s.vazio}>
              <Text style={s.info}>Não foi possível carregar seus agendamentos.</Text>
              <TouchableOpacity style={s.primaryBtn} onPress={carregar} activeOpacity={0.85}>
                <Text style={s.primaryBtnText}>Tentar novamente</Text>
              </TouchableOpacity>
            </View>
          ) : lista.length === 0 ? (
            <View style={s.vazio}>
              <Text style={s.info}>Você não tem corridas agendadas. Para agendar, monte a corrida e toque em "Agendar para depois" na confirmação.</Text>
            </View>
          ) : (
            lista.map((a) => (
              <View key={a.id} style={s.card}>
                <View style={s.linhaTopo}>
                  <Text style={s.quando}>{rotuloQuando(a)}</Text>
                  <Text style={[s.status, a.status === 'CANCELADA' && { color: colors.error }]}>{ROTULO_STATUS[a.status] ?? a.status}</Text>
                </View>
                <Text style={s.endereco} numberOfLines={1}>De: {a.origem}</Text>
                {a.paradas.map((p, i) => (
                  <Text key={i} style={s.endereco} numberOfLines={1}>Parada {i + 1}: {p.endereco ?? '—'}</Text>
                ))}
                <Text style={s.endereco} numberOfLines={1}>Para: {a.destino}</Text>
                <View style={s.linhaTopo}>
                  <Text style={s.info}>{a.categoria ?? 'Categoria'}</Text>
                  {a.valorCotado != null && <Text style={s.valor}>{fmtBRL(a.valorCotado)}</Text>}
                </View>
                {a.corridaId && (
                  <TouchableOpacity onPress={() => navigation.navigate(Routes.PASSENGER_RIDE_TRACKING, { corridaId: a.corridaId })} activeOpacity={0.8}>
                    <Text style={s.link}>Acompanhar corrida</Text>
                  </TouchableOpacity>
                )}
                {a.podeCancelar && (
                  <TouchableOpacity style={s.cancelBtn} onPress={() => cancelar(a)} disabled={cancelando === a.id} activeOpacity={0.8}>
                    {cancelando === a.id
                      ? <ActivityIndicator color={colors.error} />
                      : <Text style={s.cancelBtnText}>Cancelar agendamento</Text>}
                  </TouchableOpacity>
                )}
              </View>
            ))
          )}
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
    card: { padding: 16, marginBottom: 14, backgroundColor: c.authSurface, borderRadius: 14, borderWidth: 1, borderColor: c.authBorder, gap: 4 },
    linhaTopo: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
    quando: { fontSize: 15, fontWeight: '700', color: textColor },
    status: { fontSize: 12, fontWeight: '700', color: accentText, textTransform: 'uppercase' },
    endereco: { fontSize: 13, color: textColor },
    valor: { fontSize: 16, fontWeight: '800', color: accentText },
    info: { fontSize: 12.5, color: c.authTextSecondary, lineHeight: 18 },
    link: { fontSize: 13, fontWeight: '700', color: accentText, marginTop: 6 },
    vazio: { alignItems: 'center', paddingVertical: 32, gap: 12 },
    sucesso: { fontSize: 13, color: c.success, marginBottom: 14 },
    erro: { fontSize: 13, color: c.error, marginBottom: 14 },
    primaryBtn: { backgroundColor: c.turquoise, borderRadius: 14, paddingVertical: 14, paddingHorizontal: 24, alignItems: 'center' },
    primaryBtnText: { fontSize: 14, fontWeight: '700', color: c.black },
    cancelBtn: { marginTop: 10, borderRadius: 12, borderWidth: 1, borderColor: c.error, paddingVertical: 11, alignItems: 'center' },
    cancelBtnText: { fontSize: 13.5, fontWeight: '700', color: c.error },
  });
}
