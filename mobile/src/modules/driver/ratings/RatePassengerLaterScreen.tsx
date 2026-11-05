import React, { useCallback, useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, TextInput, ActivityIndicator, Alert, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { useTheme, ThemeColors, ThemeMode } from '@shared/theme';
import { ScreenBackground, ScreenHeader, LOGO_SAFE_TOP } from '@shared/components';
import { pendingRatingsService, AvaliacaoPendente } from '@modules/shared/ratings/pendingRatings';
import { alternarTag, filtrarTagsDaNota, tagsParaNota } from '@modules/shared/ratings/ratingTags';
import { rideLifecycleService } from '../services/rideLifecycle.service';

// RN-076 / TELA-37 — DRIVER_RATE_PASSENGER_LATER. "Pular" no fim da corrida
// não perde a avaliação: as corridas dos últimos 7 dias que o motorista ainda
// não avaliou vêm de GET /ratings/pendentes e podem ser avaliadas aqui (mesma
// rota PATCH /corridas/:id/avaliar do fim da corrida).
const fmtMoeda = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const fmtData = (iso: string) => new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });

export default function RatePassengerLaterScreen() {
  const navigation = useNavigation<any>();
  const { colors, theme } = useTheme();
  const s = useMemo(() => createStyles(colors, theme), [colors, theme]);

  const [pendentes, setPendentes] = useState<AvaliacaoPendente[]>([]);
  const [loading, setLoading] = useState(true);
  const [erro, setErro] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [aberta, setAberta] = useState<string | null>(null);
  const [nota, setNota] = useState(0);
  const [tags, setTags] = useState<string[]>([]);
  const [comentario, setComentario] = useState('');
  const [enviando, setEnviando] = useState(false);

  const load = useCallback(async () => {
    try {
      setPendentes(await pendingRatingsService.listar());
      setErro(false);
    } catch {
      setErro(true);
    }
  }, []);

  useFocusEffect(useCallback(() => { load().finally(() => setLoading(false)); }, [load]));

  const abrir = (rideId: string) => {
    setAberta(aberta === rideId ? null : rideId);
    setNota(0);
    setTags([]);
    setComentario('');
  };

  const enviar = async (rideId: string) => {
    setEnviando(true);
    try {
      await rideLifecycleService.avaliar(rideId, nota, comentario.trim() || undefined, tags);
      setPendentes((lista) => lista.filter((p) => p.rideId !== rideId));
      setAberta(null);
    } catch (err: any) {
      const status = err?.response?.status;
      if (status === 409) {
        setPendentes((lista) => lista.filter((p) => p.rideId !== rideId));
        setAberta(null);
      } else {
        Alert.alert('Avaliação', err?.response?.data?.message ?? 'Não foi possível registrar a avaliação agora.');
      }
    } finally {
      setEnviando(false);
    }
  };

  return (
    <ScreenBackground>
      <SafeAreaView style={s.container}>
        <ScrollView
          contentContainerStyle={s.scroll}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} tintColor={colors.turquoise} />}
        >
          <ScreenHeader title="Avaliações pendentes" subtitle="Corridas dos últimos 7 dias" onBack={() => navigation.goBack()} />

          {loading ? (
            <ActivityIndicator color={colors.turquoise} style={{ marginTop: 40 }} />
          ) : erro ? (
            <View style={s.empty}>
              <Text style={s.emptyText}>Não foi possível carregar as avaliações pendentes.</Text>
              <TouchableOpacity style={s.primaryBtn} onPress={() => { setLoading(true); load().finally(() => setLoading(false)); }}>
                <Text style={s.primaryBtnText}>Tentar novamente</Text>
              </TouchableOpacity>
            </View>
          ) : pendentes.length === 0 ? (
            <View style={s.empty}><Text style={s.emptyText}>Nenhuma avaliação pendente.</Text></View>
          ) : (
            pendentes.map((p) => (
              <View key={p.rideId} style={s.card}>
                <TouchableOpacity onPress={() => abrir(p.rideId)} activeOpacity={0.8}>
                  <Text style={s.cardTitle}>{p.nome ?? 'Passageiro'} · {fmtData(p.finalizadoAt)}</Text>
                  <Text style={s.route} numberOfLines={1}>{p.origemEndereco}</Text>
                  <Text style={s.route} numberOfLines={1}>→ {p.destinoEndereco}</Text>
                  <Text style={s.meta}>
                    {p.valorTotal != null ? `${fmtMoeda(p.valorTotal)} · ` : ''}avaliar até {new Date(p.prazoAte).toLocaleDateString('pt-BR')}
                  </Text>
                </TouchableOpacity>

                {aberta === p.rideId && (
                  <View style={{ marginTop: 12 }}>
                    <View style={s.starsRow}>
                      {[1, 2, 3, 4, 5].map((n) => (
                        <TouchableOpacity key={n} onPress={() => { setNota(n); setTags((t) => filtrarTagsDaNota('PASSENGER', n, t)); }} activeOpacity={0.7}>
                          <Text style={[s.star, n <= nota && s.starFilled]}>★</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                    {nota > 0 && (
                      <View style={s.tagsRow}>
                        {tagsParaNota('PASSENGER', nota).map((t) => {
                          const ativa = tags.includes(t.codigo);
                          return (
                            <TouchableOpacity key={t.codigo} style={[s.tagChip, ativa && s.tagChipAtiva]} onPress={() => setTags((sel) => alternarTag(sel, t.codigo))} activeOpacity={0.7}>
                              <Text style={[s.tagChipText, ativa && s.tagChipTextAtiva]}>{t.rotulo}</Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    )}
                    <TextInput
                      style={s.input}
                      placeholder="Comentário (opcional)"
                      placeholderTextColor={colors.authPlaceholder}
                      value={comentario}
                      onChangeText={setComentario}
                      maxLength={1000}
                      multiline
                    />
                    <TouchableOpacity
                      style={[s.primaryBtn, (nota === 0 || enviando) && { opacity: 0.5 }]}
                      onPress={() => enviar(p.rideId)}
                      disabled={nota === 0 || enviando}
                    >
                      {enviando ? <ActivityIndicator color={colors.black} /> : <Text style={s.primaryBtnText}>Enviar avaliação</Text>}
                    </TouchableOpacity>
                  </View>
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
  return StyleSheet.create({
    container: { flex: 1 },
    scroll: { paddingHorizontal: 20, paddingTop: LOGO_SAFE_TOP + 28, paddingBottom: 40 },
    empty: { alignItems: 'center', paddingVertical: 48, gap: 16 },
    emptyText: { fontSize: 14, color: c.authTextSecondary, textAlign: 'center' },
    card: {
      backgroundColor: c.authSurface + 'CC', borderRadius: 16, borderWidth: 1, borderColor: c.authBorder,
      padding: 16, marginBottom: 12,
    },
    cardTitle: { fontSize: 14, fontWeight: '700', color: textColor, marginBottom: 6 },
    route: { fontSize: 12.5, color: c.authTextSecondary },
    meta: { fontSize: 12, color: c.authTextSecondary, marginTop: 6 },
    starsRow: { flexDirection: 'row', justifyContent: 'center', gap: 10, marginBottom: 10 },
    star: { fontSize: 32, color: c.authBorder },
    starFilled: { color: c.starGold },
    tagsRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginBottom: 10 },
    tagChip: { borderRadius: 16, borderWidth: 1, borderColor: c.authBorder, paddingHorizontal: 12, paddingVertical: 6 },
    tagChipAtiva: { backgroundColor: c.turquoise, borderColor: c.turquoise },
    tagChipText: { fontSize: 12, color: textColor },
    tagChipTextAtiva: { color: c.black, fontWeight: '700' },
    input: {
      backgroundColor: c.authBg, borderRadius: 12, borderWidth: 1, borderColor: c.authBorder,
      padding: 12, color: textColor, fontSize: 13, minHeight: 56, textAlignVertical: 'top', marginBottom: 12,
    },
    primaryBtn: { backgroundColor: c.turquoise, borderRadius: 12, paddingVertical: 12, paddingHorizontal: 20, alignItems: 'center' },
    primaryBtnText: { fontSize: 14, fontWeight: '700', color: c.black },
  });
}
