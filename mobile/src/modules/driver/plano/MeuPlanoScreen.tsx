import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, Image, Linking, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import * as Clipboard from 'expo-clipboard';
import { useTheme, ThemeColors, ThemeMode } from '@shared/theme';
import { ScreenBackground, ScreenHeader, LOGO_SAFE_TOP } from '@shared/components';
import { getSocket } from '@core/api/socket';
import {
  planoService, MeuPlanoDto, ParcelaDto, DiariaDto, ModalidadeDto, MeioMensalidade,
  ROTULO_MODALIDADE, ROTULO_MEIO, temMensalidade, separarParcelas, rotuloParcela, estadoDiaria, dataBR, reais,
} from './plano.service';

const msgErro = (err: any, padrao: string) => {
  const m = err?.response?.data?.message;
  return Array.isArray(m) ? m[0] : (typeof m === 'string' && m ? m : padrao);
};

// MEN-11 / TELA-41 — DRIVER_PLAN_AND_PAYMENTS "Meu Plano e Pagamentos": uma
// tela com seções — (a) modalidade (só as que a franquia configurou, troca
// gravada no servidor), (b) boletos/parcelas em aberto com linha digitável
// copiável e link (MEN-05/MEN-10), (c) mensalidade no cartão ⏸ (sem cadastro
// de cartão do motorista), (d) Pix da diária com QR, copia-e-cola e
// liberação automática ao vivo (DIA-01) e (e) histórico. Sem configuração no
// painel, estado vazio explicativo — nada hardcoded.
export default function MeuPlanoScreen() {
  const navigation = useNavigation<any>();
  const { colors, theme } = useTheme();
  const s = createStyles(colors, theme);

  const [plano, setPlano] = useState<MeuPlanoDto | null>(null);
  const [parcelas, setParcelas] = useState<ParcelaDto[]>([]);
  const [diaria, setDiaria] = useState<DiariaDto | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [escolha, setEscolha] = useState<{ modalidade: ModalidadeDto; meio: MeioMensalidade | null; parcelas: number } | null>(null);

  const carregar = useCallback(() => {
    Promise.all([
      planoService.meuPlano().then(setPlano).catch(() => setPlano(null)),
      planoService.parcelas().then(setParcelas).catch(() => setParcelas([])),
      planoService.diaria().then(setDiaria).catch(() => setDiaria(null)),
    ]).finally(() => setCarregando(false));
  }, []);

  useFocusEffect(useCallback(() => {
    carregar();
    // DIA-01 — "diária confirmada, você está liberado" chega por WS sem ação humana.
    const socket = getSocket();
    const onDiaria = (evt: { mensagem?: string }) => { setAviso(evt?.mensagem ?? 'Diária confirmada.'); carregar(); };
    socket?.on('driver.diaria.confirmada', onDiaria);
    return () => { socket?.off('driver.diaria.confirmada', onDiaria); };
  }, [carregar]));

  const executar = async (chave: string, fn: () => Promise<unknown>, padrao: string) => {
    setErro(null);
    setOcupado(chave);
    try { await fn(); carregar(); } catch (err) { setErro(msgErro(err, padrao)); } finally { setOcupado(null); }
  };

  const copiar = async (texto: string, rotulo: string) => {
    await Clipboard.setStringAsync(texto);
    setAviso(`${rotulo} copiado.`);
  };

  const confirmarTroca = () => {
    if (!escolha) return;
    const { modalidade, meio, parcelas: n } = escolha;
    if (temMensalidade(modalidade.billingType) && modalidade.meios.length > 0 && !meio) { setErro('Escolha como pagar a mensalidade.'); return; }
    Alert.alert('Trocar modalidade', `Mudar para "${modalidade.nome}"?`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Trocar', onPress: () => executar('troca', async () => {
          await planoService.trocarModalidade(modalidade.id, meio ?? undefined, meio ? n : undefined);
          setEscolha(null);
        }, 'Não foi possível trocar a modalidade agora.'),
      },
    ]);
  };

  const { abertas, historico } = separarParcelas(parcelas);
  const estDiaria = estadoDiaria(diaria);
  const atual = plano?.modalidades.find((m) => m.id === plano.planoAtualId) ?? null;

  return (
    <ScreenBackground>
      <SafeAreaView style={s.container}>
        <ScrollView contentContainerStyle={s.scroll}>
          <ScreenHeader title="Meu Plano e Pagamentos" subtitle="Modalidade, mensalidade e diária" onBack={() => navigation.goBack()} />

          {aviso && <Text style={s.aviso}>{aviso}</Text>}
          {erro && <Text style={s.erro}>{erro}</Text>}

          {carregando ? <ActivityIndicator color={colors.turquoise} style={{ marginTop: 40 }} /> : (
            <>
              {/* (a) Modalidade */}
              <Text style={s.label}>Modalidade</Text>
              {!plano || plano.modalidades.length === 0 ? (
                <View style={s.card}><Text style={s.info}>A sua franquia ainda não configurou as modalidades no painel.</Text></View>
              ) : (
                <View style={s.card}>
                  <Text style={s.titulo}>{atual ? atual.nome : 'Sem modalidade definida'}</Text>
                  {atual && <Text style={s.info}>{ROTULO_MODALIDADE[atual.billingType]}{atual.billingType === 'COMMISSION' ? ` · ${atual.percentual ?? atual.valor}% por corrida` : ` · ${reais(atual.valor)}`}</Text>}
                  {plano.modalidades.filter((m) => m.id !== plano.planoAtualId).map((m) => (
                    <TouchableOpacity key={m.id} style={[s.opcao, escolha?.modalidade.id === m.id && s.opcaoAtiva]}
                      onPress={() => setEscolha({ modalidade: m, meio: m.meios[0]?.meio ?? null, parcelas: 1 })} activeOpacity={0.8}>
                      <Text style={s.opcaoText}>{m.nome} — {ROTULO_MODALIDADE[m.billingType]}</Text>
                    </TouchableOpacity>
                  ))}
                  {escolha && temMensalidade(escolha.modalidade.billingType) && escolha.modalidade.meios.length > 0 && (
                    <>
                      <Text style={s.label}>Pagar a mensalidade com</Text>
                      <View style={s.chips}>
                        {escolha.modalidade.meios.map((m) => (
                          <TouchableOpacity key={m.meio} style={[s.chip, escolha.meio === m.meio && s.chipAtivo]}
                            onPress={() => setEscolha({ ...escolha, meio: m.meio, parcelas: 1 })} activeOpacity={0.8}>
                            <Text style={[s.chipText, escolha.meio === m.meio && s.chipTextAtivo]}>{ROTULO_MEIO[m.meio]}</Text>
                          </TouchableOpacity>
                        ))}
                      </View>
                      {(() => {
                        const max = escolha.modalidade.meios.find((m) => m.meio === escolha.meio)?.maxParcelas ?? 1;
                        return max > 1 ? (
                          <View style={s.chips}>
                            {Array.from({ length: max }, (_, i) => i + 1).map((n) => (
                              <TouchableOpacity key={n} style={[s.chip, escolha.parcelas === n && s.chipAtivo]}
                                onPress={() => setEscolha({ ...escolha, parcelas: n })} activeOpacity={0.8}>
                                <Text style={[s.chipText, escolha.parcelas === n && s.chipTextAtivo]}>{n}x</Text>
                              </TouchableOpacity>
                            ))}
                          </View>
                        ) : null;
                      })()}
                    </>
                  )}
                  {escolha && (
                    <TouchableOpacity style={s.primaryBtn} disabled={ocupado !== null} onPress={confirmarTroca} activeOpacity={0.85}>
                      {ocupado === 'troca' ? <ActivityIndicator color={colors.black} /> : <Text style={s.primaryBtnText}>Trocar para {escolha.modalidade.nome}</Text>}
                    </TouchableOpacity>
                  )}
                </View>
              )}

              {/* (d) Pix da diária */}
              {estDiaria !== 'NAO_SE_APLICA' && diaria && (
                <>
                  <Text style={s.label}>Diária de hoje ({dataBR(diaria.referenceDate)})</Text>
                  <View style={s.card}>
                    {diaria.valor != null && <Text style={s.titulo}>{reais(diaria.valor)}</Text>}
                    {estDiaria === 'PAGA' && <Text style={s.ok}>Diária paga — você está liberado para receber corridas.</Text>}
                    {estDiaria === 'AGUARDANDO_LIBERACAO' && <Text style={s.info}>Pix recebido. A franquia libera você em instantes.</Text>}
                    {estDiaria === 'GERAR' && (
                      <TouchableOpacity style={s.primaryBtn} disabled={ocupado !== null}
                        onPress={() => executar('diaria', () => planoService.gerarPixDiaria().then(setDiaria), 'Não foi possível gerar o Pix da diária.')} activeOpacity={0.85}>
                        {ocupado === 'diaria' ? <ActivityIndicator color={colors.black} /> : <Text style={s.primaryBtnText}>Gerar Pix da diária</Text>}
                      </TouchableOpacity>
                    )}
                    {estDiaria === 'PAGAR' && (
                      <>
                        {diaria.pixQrCode ? <Image source={{ uri: `data:image/png;base64,${diaria.pixQrCode}` }} style={s.qr} resizeMode="contain" /> : null}
                        <Text style={s.info}>
                          {diaria.liberacaoAutomatica ? 'Assim que o banco confirmar, você é liberado automaticamente.' : 'Depois do pagamento, a franquia confirma a sua liberação.'}
                        </Text>
                        <TouchableOpacity style={s.primaryBtn} onPress={() => copiar(diaria.pixPayload!, 'Código Pix')} activeOpacity={0.85}>
                          <Text style={s.primaryBtnText}>Copiar código Pix</Text>
                        </TouchableOpacity>
                      </>
                    )}
                  </View>
                </>
              )}

              {/* (b) Boletos e parcelas em aberto */}
              <Text style={s.label}>Mensalidade em aberto</Text>
              {abertas.length === 0 ? (
                <View style={s.card}><Text style={s.info}>Nenhuma mensalidade em aberto.</Text></View>
              ) : abertas.map((p) => (
                <View key={p.id} style={[s.card, p.status === 'ATRASADA' && s.cardAtraso]}>
                  <Text style={s.titulo}>{reais(p.valorTotal)}</Text>
                  <Text style={s.info}>{rotuloParcela(p)} · vence {dataBR(p.vencimento)} · {ROTULO_MEIO[p.meio]}</Text>
                  {p.custoBoleto > 0 && <Text style={s.info}>Inclui {reais(p.custoBoleto)} de tarifa do boleto.</Text>}
                  {p.boletoLinhaDigitavel && (
                    <TouchableOpacity style={s.opcao} onPress={() => copiar(p.boletoLinhaDigitavel!, 'Linha digitável')} activeOpacity={0.8}>
                      <Text style={s.linha} selectable>{p.boletoLinhaDigitavel}</Text>
                      <Text style={s.opcaoText}>Copiar linha digitável</Text>
                    </TouchableOpacity>
                  )}
                  {p.boletoUrl && (
                    <TouchableOpacity style={s.opcao} onPress={() => Linking.openURL(p.boletoUrl!)} activeOpacity={0.8}>
                      <Text style={s.opcaoText}>Abrir boleto</Text>
                    </TouchableOpacity>
                  )}
                  {p.pixPayload && (
                    <TouchableOpacity style={s.opcao} onPress={() => copiar(p.pixPayload!, 'Código Pix')} activeOpacity={0.8}>
                      <Text style={s.opcaoText}>Copiar código Pix</Text>
                    </TouchableOpacity>
                  )}
                  {/* (c) cartão do motorista: ⏸ sem cadastro de cartão do motorista ainda */}
                  {(p.meio === 'CREDITO' || p.meio === 'DEBITO') && (
                    <Text style={s.info}>A cobrança da mensalidade no cartão ainda é feita pela sua franquia.</Text>
                  )}
                  {!p.boletoLinhaDigitavel && !p.pixPayload && (p.meio === 'BOLETO' || p.meio === 'PIX') && (
                    <>
                      {p.pendencia && <Text style={s.info}>{p.pendencia}</Text>}
                      <TouchableOpacity style={s.primaryBtn} disabled={ocupado !== null}
                        onPress={() => executar(p.id, () => planoService.gerarCobrancaParcela(p.id), 'Não foi possível gerar a cobrança agora.')} activeOpacity={0.85}>
                        {ocupado === p.id ? <ActivityIndicator color={colors.black} /> : <Text style={s.primaryBtnText}>{p.meio === 'BOLETO' ? 'Gerar boleto' : 'Gerar Pix'}</Text>}
                      </TouchableOpacity>
                    </>
                  )}
                </View>
              ))}

              {/* (e) Histórico */}
              {historico.length > 0 && <Text style={s.label}>Histórico</Text>}
              {historico.map((p) => (
                <View key={p.id} style={s.linhaHist}>
                  <Text style={s.info}>{rotuloParcela(p)} · {dataBR(p.paidAt ?? p.vencimento)}</Text>
                  <Text style={s.info}>{reais(p.valorTotal)}</Text>
                </View>
              ))}
            </>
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
    label: { fontSize: 11, fontWeight: '700', color: c.authTextSecondary, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 8, marginTop: 18 },
    card: { backgroundColor: c.authSurface, borderRadius: 14, borderWidth: 1, borderColor: c.authBorder, padding: 16, marginBottom: 10 },
    cardAtraso: { borderColor: c.error },
    titulo: { fontSize: 18, fontWeight: '800', color: textColor, marginBottom: 4 },
    info: { fontSize: 12.5, color: c.authTextSecondary, lineHeight: 18 },
    ok: { fontSize: 13, color: c.success, fontWeight: '600' },
    aviso: { fontSize: 13, color: c.success, textAlign: 'center', marginVertical: 8 },
    erro: { fontSize: 13, color: c.error, textAlign: 'center', marginVertical: 8 },
    opcao: { backgroundColor: c.authBg, borderRadius: 12, borderWidth: 1, borderColor: c.authBorder, padding: 12, marginTop: 10, alignItems: 'center' },
    opcaoAtiva: { borderColor: c.turquoise },
    opcaoText: { fontSize: 13.5, fontWeight: '600', color: textColor },
    linha: { fontSize: 12, color: textColor, marginBottom: 6, textAlign: 'center' },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
    chip: { borderRadius: 16, borderWidth: 1, borderColor: c.authBorder, paddingHorizontal: 14, paddingVertical: 8 },
    chipAtivo: { backgroundColor: c.turquoise, borderColor: c.turquoise },
    chipText: { fontSize: 13, color: textColor },
    chipTextAtivo: { color: c.black, fontWeight: '700' },
    qr: { width: 200, height: 200, alignSelf: 'center', marginVertical: 10, borderRadius: 12 },
    linhaHist: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: c.authBorder },
    primaryBtn: { backgroundColor: c.turquoise, borderRadius: 14, paddingVertical: 14, paddingHorizontal: 24, alignItems: 'center', marginTop: 12 },
    primaryBtnText: { fontSize: 14, fontWeight: '700', color: c.black },
  });
}
