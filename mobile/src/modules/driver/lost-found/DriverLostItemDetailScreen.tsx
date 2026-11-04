import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput, ActivityIndicator, Alert, Image, KeyboardAvoidingView, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import { Camera, Send, CheckCircle2, XCircle, AlertTriangle, RotateCw } from 'lucide-react-native';
import { File } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import { useTheme, ThemeColors, ThemeMode } from '@shared/theme';
import { ScreenBackground, ScreenHeader, LOGO_SAFE_TOP } from '@shared/components';
import { useAuth } from '@core/auth/AuthContext';
import { lostFoundService, LostItem, LostItemMessage, STAGE_LABEL } from './services/lost-found.service';
import { formatarTaxaDevolucao } from '@modules/shared/lost-found/lostFound.utils';

async function toDataUri(uri: string): Promise<string> {
  const base64 = await new File(uri).base64();
  return `data:image/jpeg;base64,${base64}`;
}

export default function DriverLostItemDetailScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { user } = useAuth();
  const { colors, theme } = useTheme();
  const s = useMemo(() => createStyles(colors, theme), [colors, theme]);
  const id: string = route.params?.id;

  const [ticket, setTicket] = useState<LostItem | null>(null);
  const [messages, setMessages] = useState<LostItemMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [responding, setResponding] = useState(false);

  const [resposta, setResposta] = useState('');
  const [anexo, setAnexo] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const load = useCallback(async () => {
    try {
      const detalhe = await lostFoundService.getDetail(id);
      setTicket(detalhe.ticket);
      setMessages(detalhe.messages);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [id]);

  useEffect(() => { load().finally(() => setLoading(false)); }, [load]);

  const responder = async (resp: 'OBJETO_ENCONTRADO' | 'NAO_LOCALIZADO') => {
    if (!ticket) return;
    Alert.alert(
      resp === 'OBJETO_ENCONTRADO' ? 'Confirmar objeto encontrado' : 'Confirmar objeto não localizado',
      resp === 'OBJETO_ENCONTRADO'
        ? 'O passageiro será notificado de que você localizou o objeto e poderá escolher como recebê-lo.'
        : 'O passageiro será notificado de que o objeto não foi localizado nesta corrida. Esta ação não pode ser desfeita.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Confirmar',
          onPress: async () => {
            setResponding(true);
            try {
              const atualizado = await lostFoundService.respond(id, resp);
              setTicket(atualizado);
            } catch (err: any) {
              Alert.alert('Não foi possível responder', err?.response?.data?.message ?? 'Tente novamente em instantes.');
            } finally {
              setResponding(false);
            }
          },
        },
      ],
    );
  };

  const anexarFoto = async () => {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (permission.status !== 'granted') return Alert.alert('Permissão necessária', 'Autorize a câmera para anexar uma foto.');
    const result = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.8 });
    if (result.canceled || !result.assets[0]) return;
    setAnexo(await toDataUri(result.assets[0].uri));
  };

  const enviarMensagem = async () => {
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

  const podeResponder = ticket.lostItemDriverResponse === 'PENDENTE';
  const podeConversar = ticket.status !== 'FECHADO';

  return (
    <ScreenBackground>
      <SafeAreaView style={s.container}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
          <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            <ScreenHeader title={ticket.protocolo} onBack={() => navigation.goBack()} />

            <View style={s.headerCard}>
              <Text style={s.subject}>{ticket.subcategoria ?? ticket.subject}</Text>
              {!!ticket.lostItemStage && (
                <View style={s.metaRow}>
                  <View style={s.metaChip}><Text style={s.metaChipText}>{STAGE_LABEL[ticket.lostItemStage]}</Text></View>
                </View>
              )}
              <Text style={s.description}>{ticket.description}</Text>
              {ticket.anexos.length > 0 && (
                <View style={s.thumbRow}>
                  {ticket.anexos.map((uri, i) => <Image key={i} source={{ uri }} style={s.thumb} />)}
                </View>
              )}
              <Text style={s.dateText}>Reportado em {new Date(ticket.createdAt).toLocaleString('pt-BR')}</Text>
            </View>

            {podeResponder ? (
              <>
                <Text style={s.sectionLabel}>Você localizou este objeto?</Text>
                <View style={s.responseRow}>
                  <TouchableOpacity
                    style={[s.responseBtn, s.responseBtnFound]}
                    onPress={() => responder('OBJETO_ENCONTRADO')}
                    disabled={responding}
                    activeOpacity={0.85}
                  >
                    {responding ? <ActivityIndicator color={colors.black} /> : (<><CheckCircle2 size={17} color={colors.black} /><Text style={s.responseBtnFoundText}>Encontrei o objeto</Text></>)}
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[s.responseBtn, s.responseBtnNotFound]}
                    onPress={() => responder('NAO_LOCALIZADO')}
                    disabled={responding}
                    activeOpacity={0.85}
                  >
                    {responding ? <ActivityIndicator color={colors.text} /> : (<><XCircle size={17} color={colors.error} /><Text style={s.responseBtnNotFoundText}>Não localizei</Text></>)}
                  </TouchableOpacity>
                </View>
              </>
            ) : (
              <View style={s.responseDoneCard}>
                <Text style={s.responseDoneText}>
                  {ticket.lostItemDriverResponse !== 'OBJETO_ENCONTRADO'
                    ? 'Você já respondeu este protocolo — objeto não localizado nesta corrida.'
                    : ticket.lostItemDeliveryMethod === 'ENTREGA'
                      ? `O passageiro pediu entrega.${formatarTaxaDevolucao(ticket.lostItemDeliveryFeeCents) ? ` Taxa de devolução de ${formatarTaxaDevolucao(ticket.lostItemDeliveryFeeCents)}, paga a você na entrega.` : ''}`
                      : ticket.lostItemDeliveryMethod === 'RETIRADA'
                        ? 'O passageiro vai retirar o objeto pessoalmente. Combine pela conversa abaixo.'
                        : 'Você confirmou que localizou este objeto. Aguarde o passageiro combinar a devolução.'}
                </Text>
              </View>
            )}

            <Text style={s.sectionLabel}>Conversa</Text>
            {messages.length === 0 ? (
              <Text style={s.stateBody}>Nenhuma mensagem ainda.</Text>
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

            {podeConversar ? (
              <View style={s.replyBox}>
                <TextInput
                  style={s.replyInput}
                  value={resposta}
                  onChangeText={setResposta}
                  placeholder="Escreva uma mensagem para o passageiro..."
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
                    onPress={enviarMensagem}
                    disabled={!resposta.trim() || enviando}
                    activeOpacity={0.85}
                  >
                    {enviando ? <ActivityIndicator size="small" color={colors.black} /> : (<><Send size={14} color={colors.black} /><Text style={s.sendBtnText}>Enviar</Text></>)}
                  </TouchableOpacity>
                </View>
              </View>
            ) : (
              <Text style={[s.stateBody, { marginTop: 12 }]}>Este protocolo foi encerrado.</Text>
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
    metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
    metaChip: { backgroundColor: c.turquoise + '18', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
    metaChipText: { fontSize: 11, fontWeight: '700', color: accentText },
    description: { fontSize: 13, color: textColor, lineHeight: 20, marginTop: 12 },
    dateText: { fontSize: 11, color: c.authTextSecondary, marginTop: 12 },

    thumbRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
    thumb: { width: 64, height: 64, borderRadius: 10, backgroundColor: c.authSurface, marginTop: 10 },

    sectionLabel: {
      fontSize: 11, fontWeight: '700', color: c.authTextSecondary,
      textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 10, marginTop: 22,
    },

    responseRow: { flexDirection: 'row', gap: 10 },
    responseBtn: {
      flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
      borderRadius: 14, paddingVertical: 14, borderWidth: 1.5,
    },
    responseBtnFound: { backgroundColor: c.success, borderColor: c.success },
    responseBtnFoundText: { fontSize: 13.5, fontWeight: '700', color: c.black },
    responseBtnNotFound: { backgroundColor: c.authSurface + 'CC', borderColor: c.error + '60' },
    responseBtnNotFoundText: { fontSize: 13.5, fontWeight: '700', color: c.error },

    responseDoneCard: {
      backgroundColor: c.authSurface + 'A8', borderWidth: 1, borderColor: c.authBorder,
      borderRadius: 14, padding: 14, marginTop: 8,
    },
    responseDoneText: { fontSize: 13, color: textColor, lineHeight: 19 },

    msgCard: { borderRadius: 14, padding: 14, marginBottom: 10, borderWidth: 1 },
    msgCardSelf: { backgroundColor: c.authSurface + 'CC', borderColor: c.authBorder },
    msgCardTeam: { backgroundColor: c.turquoise + '10', borderColor: c.turquoise + '40' },
    msgAuthor: { fontSize: 11, fontWeight: '700', color: accentText, marginBottom: 4 },
    msgContent: { fontSize: 13, color: textColor, lineHeight: 19 },
    msgDate: { fontSize: 10, color: c.authTextSecondary, marginTop: 8 },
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
