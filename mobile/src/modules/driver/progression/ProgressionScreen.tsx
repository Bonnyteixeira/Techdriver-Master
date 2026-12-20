import React, { useCallback, useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, ActivityIndicator, RefreshControl, Switch, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { useTheme, ThemeColors, ThemeMode } from '@shared/theme';
import { ScreenBackground, ScreenHeader, LOGO_SAFE_TOP } from '@shared/components';
import {
  progressionService, MinhaEvolucao, CategoriaProgressao, formatarCriterio, progressoCriterio, dataCurta,
} from './progression.service';

// "Minha evolução" — progressão do motorista: nível de fidelidade (pontos do
// ciclo, garantia, benefícios), categorias liberadas e o que falta para as
// próximas (critério a critério), aviso com a carência restante e a opção de
// pausar o recebimento de uma categoria. Os números vêm prontos do servidor.
export default function ProgressionScreen() {
  const navigation = useNavigation<any>();
  const { colors, theme } = useTheme();
  const s = useMemo(() => createStyles(colors, theme), [colors, theme]);

  const [dados, setDados] = useState<MinhaEvolucao | null>(null);
  const [loading, setLoading] = useState(true);
  const [erro, setErro] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [alterando, setAlterando] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setDados(await progressionService.obter());
      setErro(false);
    } catch {
      setErro(true);
    }
  }, []);

  useFocusEffect(useCallback(() => { load().finally(() => setLoading(false)); }, [load]));

  const alternar = async (c: CategoriaProgressao, valor: boolean) => {
    setAlterando(c.categoriaId);
    try {
      setDados(await progressionService.alterarRecebimento(c.categoriaId, valor));
    } catch (e: any) {
      const msg = e?.response?.data?.message;
      Alert.alert('Não foi possível alterar', Array.isArray(msg) ? msg.join(' ') : msg ?? 'Tente novamente.');
    } finally {
      setAlterando(null);
    }
  };

  const liberadas = dados?.categorias.filter((c) => c.liberada) ?? [];
  const proximas = dados?.categorias.filter((c) => !c.liberada && c.automatica) ?? [];
  const nivel = dados?.nivel;

  return (
    <ScreenBackground>
      <SafeAreaView style={s.container}>
        <ScrollView
          contentContainerStyle={s.scroll}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} tintColor={colors.turquoise} />}
        >
          <ScreenHeader title="Minha evolução" subtitle="Categorias e nível" onBack={() => navigation.goBack()} />

          {loading ? (
            <ActivityIndicator color={colors.turquoise} style={{ marginTop: 40 }} />
          ) : erro || !dados ? (
            <View style={s.empty}>
              <Text style={s.emptyText}>Não foi possível carregar sua evolução.</Text>
              <TouchableOpacity style={s.primaryBtn} onPress={() => { setLoading(true); load().finally(() => setLoading(false)); }}>
                <Text style={s.primaryBtnText}>Tentar novamente</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <>
              {nivel && (
                <View style={[s.levelCard, { borderColor: nivel.atual.cor + '88' }]}>
                  <View style={[s.levelGlow, { backgroundColor: nivel.atual.cor }]} />
                  <Text style={s.levelLabel}>Seu nível</Text>
                  <Text style={[s.levelName, { color: nivel.atual.cor }]}>{nivel.atual.nome}</Text>
                  <Text style={s.levelHint}>
                    {nivel.pontosCiclo.toLocaleString('pt-BR')} pontos neste ciclo · {dataCurta(nivel.ciclo.inicio)} a {dataCurta(nivel.ciclo.fim)}
                  </Text>
                  {nivel.garantidoAte && <Text style={s.levelHint}>Nível garantido até {dataCurta(nivel.garantidoAte)}</Text>}

                  {nivel.proximo ? (
                    <View style={{ marginTop: 14 }}>
                      <View style={s.rowBetween}>
                        <Text style={s.smallText}>Próximo: {nivel.proximo.nome}</Text>
                        <Text style={s.smallText}>faltam {nivel.proximo.faltam.toLocaleString('pt-BR')} pts</Text>
                      </View>
                      <View style={s.barTrack}>
                        <View style={[s.barFill, { width: `${Math.min(100, (nivel.pontosCiclo / nivel.proximo.pontosMin) * 100)}%`, backgroundColor: nivel.proximo.cor }]} />
                      </View>
                      <Text style={s.smallText}>Cada corrida concluída vale {nivel.pontosPorCorrida.toLocaleString('pt-BR')} ponto(s).</Text>
                    </View>
                  ) : (
                    <Text style={[s.smallText, { marginTop: 10 }]}>Você está no nível mais alto. Mantenha o ritmo para continuar nele.</Text>
                  )}

                  <View style={s.divider} />
                  {nivel.beneficiosAtivos ? (
                    <>
                      <Text style={s.sectionMini}>Seus benefícios</Text>
                      {nivel.atual.beneficios.prioridadeDespacho > 0 && <Text style={s.benefit}>• Prioridade nas ofertas de corrida próximas</Text>}
                      {nivel.atual.beneficios.descontoComissaoPp > 0 && (
                        <Text style={s.benefit}>• {nivel.atual.beneficios.descontoComissaoPp.toLocaleString('pt-BR')} ponto(s) percentual(is) a menos na comissão</Text>
                      )}
                      {nivel.atual.beneficios.vantagens.map((v) => <Text key={v} style={s.benefit}>• {v}</Text>)}
                      {nivel.atual.beneficios.prioridadeDespacho === 0 && nivel.atual.beneficios.descontoComissaoPp === 0 && nivel.atual.beneficios.vantagens.length === 0 && (
                        <Text style={s.smallText}>Suba de nível para desbloquear benefícios.</Text>
                      )}
                    </>
                  ) : (
                    <View style={s.warnBox}>
                      <Text style={s.warnTitle}>Benefícios pausados</Text>
                      <Text style={s.warnText}>{nivel.motivoPausa}. Volte à faixa do seu nível para reativá-los.</Text>
                    </View>
                  )}
                </View>
              )}

              {!dados.progressaoAtiva && (
                <View style={s.info}>
                  <Text style={s.infoText}>A evolução por categorias ainda não está ativa na sua cidade. Você continua recebendo as corridas da categoria do seu veículo.</Text>
                </View>
              )}

              <Text style={s.section}>Minhas categorias</Text>
              {liberadas.length === 0 && <Text style={s.smallText}>Nenhuma categoria liberada ainda.</Text>}
              {liberadas.map((c) => (
                <View key={c.categoriaId} style={[s.card, c.status === 'AVISO' && s.cardWarn]}>
                  <View style={s.rowBetween}>
                    <View style={{ flex: 1, paddingRight: 12 }}>
                      <Text style={s.cardTitle}>{c.nome}</Text>
                      <Text style={s.smallText}>
                        {c.status === 'AVISO' ? 'Em aviso' : c.entrada ? 'Categoria inicial' : c.origem === 'PROMOCAO' ? 'Conquistada pelo seu desempenho' : 'Liberada'}
                      </Text>
                    </View>
                    <View style={{ alignItems: 'center' }}>
                      <Switch
                        value={c.recebendo}
                        disabled={alterando === c.categoriaId}
                        onValueChange={(v) => void alternar(c, v)}
                        trackColor={{ true: colors.turquoise, false: colors.authBorder }}
                      />
                      <Text style={s.tinyText}>{c.recebendo ? 'Recebendo' : 'Pausada'}</Text>
                    </View>
                  </View>
                  {c.aviso && (
                    <View style={s.warnBox}>
                      <Text style={s.warnTitle}>Atenção: {c.aviso.corridasRestantes} corrida(s) para recuperar</Text>
                      <Text style={s.warnText}>{c.aviso.motivo}. Volte ao padrão dentro das próximas {c.aviso.corridasRestantes} corridas para manter {c.nome}.</Text>
                    </View>
                  )}
                  {!c.veiculoCompativel && (
                    <Text style={s.mutedNote}>Seu veículo não atende esta categoria: {c.motivosVeiculo.join('; ')}.</Text>
                  )}
                </View>
              ))}

              {proximas.length > 0 && <Text style={s.section}>Próximas conquistas</Text>}
              {proximas.map((c) => (
                <View key={c.categoriaId} style={s.card}>
                  <Text style={s.cardTitle}>{c.nome}</Text>
                  <Text style={s.smallText}>{c.elegivel ? 'Requisitos cumpridos — liberação na próxima avaliação' : 'Complete os requisitos para liberar'}</Text>
                  <View style={{ marginTop: 10, gap: 10 }}>
                    {c.criterios.map((i) => (
                      <View key={i.criterio}>
                        <View style={s.rowBetween}>
                          <Text style={s.criterioLabel}>{i.ok ? '✓ ' : ''}{i.rotulo}</Text>
                          <Text style={[s.criterioValue, i.ok ? s.ok : null]}>
                            {formatarCriterio(i.criterio, i.atual)} / {i.criterio === 'CANCELAMENTO' ? 'máx. ' : ''}{formatarCriterio(i.criterio, i.exigido)}
                          </Text>
                        </View>
                        <View style={s.barTrackSmall}>
                          <View style={[s.barFill, { width: `${progressoCriterio(i) * 100}%`, backgroundColor: i.ok ? colors.turquoise : colors.authTextSecondary }]} />
                        </View>
                        {i.semAmostra && <Text style={s.tinyText}>Ainda sem dados suficientes — não conta contra você.</Text>}
                      </View>
                    ))}
                  </View>
                  {!c.veiculoCompativel && <Text style={s.mutedNote}>Para atender esta categoria o veículo precisa: {c.motivosVeiculo.join('; ')}.</Text>}
                </View>
              ))}

              <View style={s.info}>
                <Text style={s.infoTitle}>Como funciona</Text>
                <Text style={s.infoText}>• Você sobe de categoria automaticamente ao cumprir os requisitos.</Text>
                <Text style={s.infoText}>• Se ficar abaixo do padrão de uma categoria, recebe um aviso e tem {dados.regras.carenciaCorridas} corridas para se recuperar antes de perdê-la.</Text>
                <Text style={s.infoText}>• Nota: média das últimas {dados.regras.janelaAvaliacoes} avaliações. Aceitação e cancelamento: últimos {dados.regras.janelaDias} dias.</Text>
                {nivel && <Text style={s.infoText}>• Ao subir de nível, ele fica garantido até o fim do ciclo seguinte.</Text>}
              </View>

              {dados.eventos.length > 0 && (
                <>
                  <Text style={s.section}>Histórico</Text>
                  <View style={s.card}>
                    {dados.eventos.slice(0, 10).map((e, idx) => (
                      <View key={e.id} style={[s.eventRow, idx > 0 && s.eventBorder]}>
                        <Text style={s.tinyText}>{dataCurta(e.createdAt)}</Text>
                        <Text style={s.eventText}>{e.descricao}</Text>
                      </View>
                    ))}
                  </View>
                </>
              )}
            </>
          )}
        </ScrollView>
      </SafeAreaView>
    </ScreenBackground>
  );
}

function createStyles(c: ThemeColors, theme: ThemeMode) {
  const textColor = theme === 'gold' ? c.authText : c.text;
  const surface = { backgroundColor: c.authSurface + 'CC', borderRadius: 16, borderWidth: 1, borderColor: c.authBorder, padding: 16 };
  return StyleSheet.create({
    container: { flex: 1 },
    scroll: { paddingHorizontal: 20, paddingTop: LOGO_SAFE_TOP + 28, paddingBottom: 40 },
    empty: { alignItems: 'center', paddingVertical: 48, gap: 16 },
    emptyText: { fontSize: 14, color: c.authTextSecondary, textAlign: 'center' },
    levelCard: { ...surface, overflow: 'hidden', borderWidth: 1.5 },
    levelGlow: { position: 'absolute', top: -60, right: -60, width: 160, height: 160, borderRadius: 80, opacity: 0.18 },
    levelLabel: { fontSize: 12, color: c.authTextSecondary },
    levelName: { fontSize: 30, fontWeight: '900', marginTop: 2 },
    levelHint: { fontSize: 12, color: c.authTextSecondary, marginTop: 4 },
    rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    barTrack: { height: 8, borderRadius: 4, backgroundColor: c.authBorder, overflow: 'hidden', marginVertical: 6 },
    barTrackSmall: { height: 5, borderRadius: 3, backgroundColor: c.authBorder, overflow: 'hidden', marginTop: 5 },
    barFill: { height: '100%', borderRadius: 4 },
    divider: { height: 1, backgroundColor: c.authBorder, marginVertical: 14 },
    sectionMini: { fontSize: 13, fontWeight: '700', color: textColor, marginBottom: 6 },
    benefit: { fontSize: 13, color: textColor, lineHeight: 20 },
    section: { fontSize: 16, fontWeight: '800', color: textColor, marginTop: 24, marginBottom: 10 },
    card: { ...surface, marginBottom: 12 },
    cardWarn: { borderColor: '#F59E0B' },
    cardTitle: { fontSize: 16, fontWeight: '700', color: textColor },
    smallText: { fontSize: 12.5, color: c.authTextSecondary, marginTop: 2 },
    tinyText: { fontSize: 11, color: c.authTextSecondary, marginTop: 3 },
    mutedNote: { fontSize: 12, color: c.authTextSecondary, marginTop: 10, fontStyle: 'italic' },
    warnBox: { marginTop: 12, backgroundColor: '#F59E0B1F', borderRadius: 12, borderWidth: 1, borderColor: '#F59E0B66', padding: 12 },
    warnTitle: { fontSize: 13, fontWeight: '700', color: '#F59E0B' },
    warnText: { fontSize: 12.5, color: textColor, marginTop: 4, lineHeight: 18 },
    criterioLabel: { fontSize: 13, color: textColor },
    criterioValue: { fontSize: 13, fontWeight: '700', color: c.authTextSecondary },
    ok: { color: c.turquoise },
    info: { ...surface, marginTop: 16, gap: 6 },
    infoTitle: { fontSize: 14, fontWeight: '700', color: textColor, marginBottom: 4 },
    infoText: { fontSize: 12.5, color: c.authTextSecondary, lineHeight: 18 },
    eventRow: { paddingVertical: 8 },
    eventBorder: { borderTopWidth: 1, borderTopColor: c.authBorder },
    eventText: { fontSize: 13, color: textColor, marginTop: 2 },
    primaryBtn: { backgroundColor: c.turquoise, borderRadius: 12, paddingVertical: 12, paddingHorizontal: 20, alignItems: 'center' },
    primaryBtnText: { fontSize: 14, fontWeight: '700', color: c.black },
  });
}
