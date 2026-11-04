import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput, ActivityIndicator, Alert, Image, KeyboardAvoidingView, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import * as ImagePicker from 'expo-image-picker';
import { File } from 'expo-file-system';
import { Camera, Send, Check, ArrowRight, Home, Bike, AlertTriangle, RotateCw } from 'lucide-react-native';
import { useTheme, ThemeColors, ThemeMode } from '@shared/theme';
import { ScreenBackground, ScreenHeader, LOGO_SAFE_TOP } from '@shared/components';
import { useAuth } from '@core/auth/AuthContext';
import {
  lostFoundService, LostItem, LostItemMessage, LostItemStage, STAGE_LABEL, STAGE_ORDER,
} from './services/lost-found.service';
import { formatarTaxaDevolucao } from '@modules/shared/lost-found/lostFound.utils';
import { historyService } from '../history/history.service';

async function toDataUri(uri: string): Promise<string> {
  const base64 = await new File(uri).base64();
  return `data:image/jpeg;base64,${base64}`;
}

export default function LostItemDetailScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { user } = useAuth();
  const { colors, theme } = useTheme();
  const s = createStyles(colors, theme);
  const id: string = route.params?.id;

  const [ticket, setTicket] = useState<LostItem | null>(null);
  const [messages, setMessages] = useState<LostItemMessage[]>([]);
  const [corridaResumo, setCorridaResumo] = useState<{ origemEndereco: string; destinoEndereco: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const [resposta, setResposta] = useState('');
  const [anexo, setAnexo] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [escolhendoEntrega, setEscolhendoEntrega] = useState(false);
  const [taxaEntregaCents, setTaxaEntregaCents] = useState(0);

  const load = useCallback(async () => {
    try {
      const detalhe = await lostFoundService.getDetail(id);
      setTicket(detalhe.ticket);
      setMessages(detalhe.messages);
      setTaxaEntregaCents(detalhe.taxaEntregaCents ?? 0);
      if (detalhe.ticket.relacionadoTipo === 'CORRIDA' && detalhe.ticket.relacionadoId) {
        historyService.getDetalhe(detalhe.ticket.relacionadoId)
          .then((c) => setCorridaResumo({ origemEndereco: c.origemEndereco, destinoEndereco: c.destinoEndereco }))
          .catch(() => setCorridaResumo(null));
      } else {
        setCorridaResumo(null);
      }
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [id]);

  useEffect(() => { load().finally(() => setLoading(false)); }, [load]);

  const anexarFoto = async () => {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (permission.status !== 'granted') return Alert.alert('Permissão necessária', 'Autorize a câmera para anexar uma foto.');
    const result = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.8 });
    if (result.canceled || !result.assets[0]) return;
    setAnexo(await toDataUri(result.assets[0].uri));
  };

  const enviarComplemento = async () => {
    if (!resposta.trim()) return;
    setEnviando(true);
    try {
      await lostFoundService.addMessage(id, resposta.trim(), anexo ?? undefined);
      setResposta('');
      setAnexo(null);
      await load();
    } catch (err: any) {
      Alert.alert('Não foi possível enviar', err?.response?.data?.message ?? 'Tente novamente em instantes.');
    } finally {
      setEnviando(false);
    }
  };

  const escolherEntrega = async (metodo: 'RETIRADA' | 'ENTREGA') => {
    setEscolhendoEntrega(true);
    try {
      const atualizado = await lostFoundService.chooseDelivery(id, metodo);
      setTicket(atualizado);
    } catch (err: any) {
      Alert.alert('Não foi possível confirmar', err?.response?.data?.message ?? 'Tente novamente em instantes.');
    } finally {
      setEscolhendoEntrega(false);
    }
  };

  if (loading) {
    return (
      <ScreenBackground>
        <SafeAreaView style={s.container}>
          <View style={s.centerBox}><ActivityIndicator color={colors.turquoise} /></View>
        </SafeAreaView>
      </ScreenBackground>
    );
  }

  if (failed || !ticket) {
    return (
      <ScreenBackground>
        <SafeAreaView style={s.container}>
          <View style={[s.scroll, s.centerBox]}>
            <ScreenHeader title="Objeto Perdido" onBack={() => navigation.goBack()} />
            <AlertTriangle size={22} color={colors.error} />
            <Text style={s.stateBody}>Não foi possível carregar este protocolo.</Text>
            <TouchableOpacity style={s.retryBtn} onPress={load} activeOpacity={0.8}>
              <RotateCw size={14} color={colors.black} />
              <Text style={s.retryText}>Tentar novamente</Text>
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </ScreenBackground>
    );
  }

  const podeComplementar = ticket.status !== 'FECHADO';
  const stage = ticket.lostItemStage ?? 'ABERTO';
  const etapaAtual = stage === 'ENCERRADO' ? STAGE_ORDER.length - 1 : STAGE_ORDER.indexOf(stage);
  const precisaEscolherEntrega = stage === 'OBJETO_ENCONTRADO' && !ticket.lostItemDeliveryMethod;
  const naoLocalizado = stage === 'ENCERRADO' && ticket.lostItemDriverResponse === 'NAO_LOCALIZADO';

  return (
    <ScreenBackground>
      <SafeAreaView style={s.container}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
          <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            <ScreenHeader title={ticket.protocolo} onBack={() => navigation.goBack()} />

            <View style={s.headerCard}>
              <Text style={s.subject}>{ticket.subcategoria ?? ticket.subject}</Text>

              {corridaResumo && (
                <View style={s.rideRow}>
                  <Text style={s.rideRowLabel}>Corrida relacionada</Text>
                  <View style={s.rideRowRoute}>
                    <Text style={s.rideRowText} numberOfLines={1}>{corridaResumo.origemEndereco}</Text>
                    <ArrowRight size={11} color={colors.authPlaceholder} style={{ marginHorizontal: 6 }} />
                    <Text style={s.rideRowText} numberOfLines={1}>{corridaResumo.destinoEndereco}</Text>
                  </View>
                </View>
              )}

              <Text style={s.description}>{ticket.description}</Text>
              {ticket.anexos.length > 0 && (
                <View style={s.thumbRow}>
                  {ticket.anexos.map((uri, i) => <Image key={i} source={{ uri }} style={s.thumb} />)}
                </View>
              )}
              <Text style={s.dateText}>Registrado em {new Date(ticket.createdAt).toLocaleString('pt-BR')}</Text>
            </View>

            {naoLocalizado ? (
              <View style={s.notFoundCard}>
                <Text style={s.notFoundText}>O motorista não localizou este objeto nesta corrida. Este protocolo foi encerrado.</Text>
              </View>
            ) : (
              <>
                <Text style={s.sectionLabel}>Acompanhamento</Text>
                <View style={s.timeline}>
                  {STAGE_ORDER.map((st, i) => {
                    const concluida = i <= etapaAtual;
                    return (
                      <View key={st} style={s.timelineRow}>
                        <View style={[s.timelineDot, concluida && s.timelineDotDone]}>
                          {concluida && <Check size={11} color={colors.black} />}
                        </View>
                        <Text style={[s.timelineLabel, concluida && s.timelineLabelDone]}>{STAGE_LABEL[st as LostItemStage]}</Text>
                      </View>
                    );
                  })}
                </View>
              </>
            )}

            {precisaEscolherEntrega && (
              <View style={s.deliveryCard}>
                <Text style={s.deliveryTitle}>Seu objeto foi encontrado! Como deseja recebê-lo?</Text>
                <View style={s.deliveryRow}>
                  <TouchableOpacity
                    style={s.deliveryBtn}
                    onPress={() => escolherEntrega('RETIRADA')}
                    disabled={escolhendoEntrega}
                    activeOpacity={0.85}
                  >
                    <Home size={18} color={colors.turquoise} />
                    <Text style={s.deliveryBtnText}>Retirar pessoalmente</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={s.deliveryBtn}
                    onPress={() => escolherEntrega('ENTREGA')}
                    disabled={escolhendoEntrega}
                    activeOpacity={0.85}
                  >
                    <Bike size={18} color={colors.turquoise} />
                    <Text style={s.deliveryBtnText}>Solicitar entrega</Text>
                  </TouchableOpacity>
                </View>
                {formatarTaxaDevolucao(taxaEntregaCents) && (
                  <Text style={s.deliveryFeeText}>
                    A entrega tem taxa de devolução de {formatarTaxaDevolucao(taxaEntregaCents)}, paga ao motorista na entrega. A retirada pessoal não tem taxa.
                  </Text>
                )}
                {escolhendoEntrega && <ActivityIndicator color={colors.turquoise} style={{ marginTop: 10 }} />}
              </View>
            )}
            {ticket.lostItemDeliveryMethod && (
              <View style={s.deliveryDoneCard}>
                <Text style={s.deliveryDoneText}>
                  Devolução escolhida: {ticket.lostItemDeliveryMethod === 'RETIRADA' ? 'retirada pessoal' : 'entrega'}.
                  {formatarTaxaDevolucao(ticket.lostItemDeliveryFeeCents) ? ` Taxa de devolução: ${formatarTaxaDevolucao(ticket.lostItemDeliveryFeeCents)}, paga ao motorista na entrega.` : ''}
                </Text>
              </View>
            )}

            <Text style={s.sectionLabel}>Respostas</Text>
            {messages.length === 0 ? (
              <Text style={s.stateBody}>Nenhuma resposta ainda.</Text>
            ) : (
              messages.map((m) => {
                const propria = m.authorId === user?.id;
                return (
                  <View key={m.id} style={[s.msgCard, propria ? s.msgCardSelf : s.msgCardTeam]}>
                    <Text style={s.msgAuthor}>{propria ? 'Você' : m.authorName}</Text>
                    <Text style={s.msgContent}>{m.content}</Text>
                    {!!m.attachmentUrl && <Image source={{ uri: m.attachmentUrl }} style={s.msgAttachment} />}
                    <Text style={s.msgDate}>{new Date(m.createdAt).toLocaleString('pt-BR')}</Text>
                  </View>
                );
              })
            )}

            {podeComplementar ? (
              <View style={s.replyBox}>
                <Text style={s.sectionLabel}>Complementar informações</Text>
                <TextInput
                  style={s.replyInput}
                  value={resposta}
                  onChangeText={setResposta}
                  placeholder="Escreva uma mensagem..."
                  placeholderTextColor={colors.authPlaceholder}
                  multiline
                />
                {anexo && <Image source={{ uri: anexo }} style={s.thumb} />}
                <View style={s.replyActions}>
                  <TouchableOpacity style={s.attachIconBtn} onPress={anexarFoto} activeOpacity={0.8}>
                    <Camera size={18} color={colors.turquoise} />
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[s.sendBtn, (!resposta.trim() || enviando) && s.sendBtnDisabled]}
                    onPress={enviarComplemento}
                    disabled={!resposta.trim() || enviando}
                    activeOpacity={0.85}
                  >
                    {enviando ? <ActivityIndicator size="small" color={colors.black} /> : <><Send size={14} color={colors.black} /><Text style={s.sendBtnText}>Enviar</Text></>}
                  </TouchableOpacity>
                </View>
              </View>
            ) : (
              <Text style={[s.stateBody, { marginTop: 16 }]}>Este protocolo foi encerrado e não aceita mais complementos.</Text>
            )}

            <View style={{ height: 24 }} />
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </ScreenBackground>
  );
}

function createStyles(c: ThemeColors, theme: ThemeMode) {
  const textColor = theme === 'gold' ? c.authText : c.text;
  const accentText = theme === 'gold' ? c.authText : c.turquoiseText;
  return StyleSheet.create({
    container: { flex: 1 },
    scroll: { paddingHorizontal: 20, paddingTop: LOGO_SAFE_TOP + 28, paddingBottom: 16 },
    centerBox: { paddingVertical: 60, alignItems: 'center', gap: 10 },
    stateBody: { fontSize: 13, color: c.authTextSecondary, textAlign: 'center' },
    retryBtn: {
      flexDirection: 'row', alignItems: 'center', gap: 8,
      backgroundColor: c.turquoise, paddingHorizontal: 18, paddingVertical: 10,
      borderRadius: 14, marginTop: 4,
    },
    retryText: { fontSize: 13, fontWeight: '700', color: c.black },

    headerCard: {
      backgroundColor: c.authSurface + 'CC', borderWidth: 1, borderColor: c.authBorder,
      borderRadius: 16, padding: 16,
    },
    subject: { fontSize: 17, fontWeight: '800', color: textColor },

    rideRow: { marginTop: 14, backgroundColor: c.authBg + 'A0', borderRadius: 12, borderWidth: 1, borderColor: c.authBorder, padding: 12 },
    rideRowLabel: { fontSize: 10, fontWeight: '700', color: c.authPlaceholder, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 6 },
    rideRowRoute: { flexDirection: 'row', alignItems: 'center' },
    rideRowText: { fontSize: 12.5, color: textColor, fontWeight: '600', flexShrink: 1 },

    description: { fontSize: 13, color: textColor, lineHeight: 20, marginTop: 12 },
    dateText: { fontSize: 11, color: c.authTextSecondary, marginTop: 12 },

    sectionLabel: {
      fontSize: 11, fontWeight: '700', color: c.authTextSecondary,
      textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 10, marginTop: 22,
    },

    timeline: { gap: 10 },
    timelineRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    timelineDot: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: c.authBorder, alignItems: 'center', justifyContent: 'center' },
    timelineDotDone: { backgroundColor: c.turquoise, borderColor: c.turquoise },
    timelineLabel: { fontSize: 13, color: c.authTextSecondary },
    timelineLabelDone: { color: textColor, fontWeight: '700' },

    notFoundCard: {
      backgroundColor: c.error + '10', borderWidth: 1, borderColor: c.error + '40',
      borderRadius: 14, padding: 14, marginTop: 20,
    },
    notFoundText: { fontSize: 13, color: textColor, lineHeight: 19 },

    deliveryCard: {
      backgroundColor: c.success + '10', borderWidth: 1, borderColor: c.success + '40',
      borderRadius: 14, padding: 16, marginTop: 20,
    },
    deliveryTitle: { fontSize: 14, fontWeight: '700', color: textColor, marginBottom: 12 },
    deliveryRow: { flexDirection: 'row', gap: 10 },
    deliveryBtn: {
      flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
      backgroundColor: c.authSurface + 'CC', borderWidth: 1.5, borderColor: c.turquoise + '60',
      borderRadius: 12, paddingVertical: 13,
    },
    deliveryBtnText: { fontSize: 12.5, fontWeight: '700', color: textColor },
    deliveryFeeText: { fontSize: 12, color: c.authTextSecondary, marginTop: 10, lineHeight: 17 },

    deliveryDoneCard: {
      backgroundColor: c.authSurface + 'A8', borderWidth: 1, borderColor: c.authBorder,
      borderRadius: 14, padding: 14, marginTop: 12,
    },
    deliveryDoneText: { fontSize: 13, color: textColor },

    msgCard: { borderRadius: 14, padding: 14, marginBottom: 10, borderWidth: 1 },
    msgCardSelf: { backgroundColor: c.authSurface + 'CC', borderColor: c.authBorder },
    msgCardTeam: { backgroundColor: c.turquoise + '10', borderColor: c.turquoise + '40' },
    msgAuthor: { fontSize: 11, fontWeight: '700', color: accentText, marginBottom: 4 },
    msgContent: { fontSize: 13, color: textColor, lineHeight: 19 },
    msgDate: { fontSize: 10, color: c.authTextSecondary, marginTop: 8 },

    thumbRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
    thumb: { width: 64, height: 64, borderRadius: 10, backgroundColor: c.authSurface, marginTop: 10 },
    msgAttachment: { width: 120, height: 120, borderRadius: 10, marginTop: 10, backgroundColor: c.authSurface },

    replyBox: {},
    replyInput: {
      backgroundColor: c.authSurface + 'CC', borderWidth: 1, borderColor: c.authBorder,
      borderRadius: 14, padding: 14, fontSize: 14, color: textColor, minHeight: 80, textAlignVertical: 'top',
    },
    replyActions: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10 },
    attachIconBtn: {
      width: 44, height: 44, borderRadius: 12, borderWidth: 1, borderColor: c.authBorder,
      backgroundColor: c.authSurface + 'CC', alignItems: 'center', justifyContent: 'center',
    },
    sendBtn: {
      flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
      backgroundColor: c.turquoise, borderRadius: 12, paddingVertical: 12,
    },
    sendBtnDisabled: { opacity: 0.5 },
    sendBtnText: { fontSize: 14, fontWeight: '700', color: c.black },
  });
}
