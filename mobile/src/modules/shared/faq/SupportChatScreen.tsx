import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, ScrollView, TextInput, ActivityIndicator, KeyboardAvoidingView, Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { Send } from 'lucide-react-native';
import { useTheme, ThemeColors, ThemeMode } from '@shared/theme';
import { ScreenBackground, ScreenHeader, LOGO_SAFE_TOP } from '@shared/components';
import { useAuth } from '@core/auth/AuthContext';
import {
  createSupportChatService, mesclarMensagens, ehMinha, ChatMensagem, ChatTicket, STATUS_CHAT_LABEL,
} from './supportChat.service';

// COMP-F8-01 — chat com o suporte (Central de Ajuda). Mesma tela para
// passageiro e motorista. Atualiza a cada 10 s enquanto está aberta (a
// resposta também chega por notificação). Erro de carga é estado próprio.
const INTERVALO_MS = 10_000;

export default function SupportChatScreen() {
  const navigation = useNavigation<any>();
  const { colors, theme } = useTheme();
  const s = useMemo(() => createStyles(colors, theme), [colors, theme]);
  const { user } = useAuth();
  const service = useMemo(() => createSupportChatService(user?.role === 'driver' ? 'motoristas' : 'passengers'), [user?.role]);

  const [ticket, setTicket] = useState<ChatTicket | null>(null);
  const [mensagens, setMensagens] = useState<ChatMensagem[]>([]);
  const [loading, setLoading] = useState(true);
  const [falhou, setFalhou] = useState(false);
  const [texto, setTexto] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [erroEnvio, setErroEnvio] = useState<string | null>(null);
  const scrollRef = useRef<ScrollView>(null);

  const carregar = useCallback(async () => {
    try {
      const r = await service.obter();
      setTicket(r.ticket);
      setMensagens((atual) => (r.ticket ? mesclarMensagens(r.ticket.id === atual[0]?.ticketId ? atual : [], r.messages) : []));
      setFalhou(false);
    } catch {
      setFalhou(true);
    }
  }, [service]);

  useFocusEffect(useCallback(() => {
    carregar().finally(() => setLoading(false));
    const timer = setInterval(() => { void carregar(); }, INTERVALO_MS);
    return () => clearInterval(timer);
  }, [carregar]));

  useEffect(() => { scrollRef.current?.scrollToEnd({ animated: true }); }, [mensagens.length]);

  const enviar = async () => {
    const conteudo = texto.trim();
    if (!conteudo || enviando) return;
    setEnviando(true);
    setErroEnvio(null);
    try {
      const r = await service.enviar(conteudo);
      setTicket(r.ticket);
      setMensagens((atual) => mesclarMensagens(atual.filter((m) => m.ticketId === r.ticket.id), [r.message]));
      setTexto('');
    } catch (err: any) {
      const msg = err?.response?.data?.message;
      setErroEnvio(Array.isArray(msg) ? msg[0] : (msg ?? 'Não foi possível enviar agora. Tente novamente.'));
    } finally {
      setEnviando(false);
    }
  };

  return (
    <ScreenBackground>
      <SafeAreaView style={s.container}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView ref={scrollRef} contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">
            <ScreenHeader
              title="Falar com o suporte"
              subtitle={ticket ? `${ticket.protocolo} · ${STATUS_CHAT_LABEL[ticket.status]}` : 'Nossa equipe responde por aqui'}
              onBack={() => navigation.goBack()}
            />

            {loading ? (
              <ActivityIndicator color={colors.turquoise} style={{ marginTop: 40 }} />
            ) : falhou && mensagens.length === 0 ? (
              <View style={s.empty}>
                <Text style={s.emptyText}>Não foi possível carregar a conversa.</Text>
                <TouchableOpacity style={s.retryBtn} onPress={() => { setLoading(true); carregar().finally(() => setLoading(false)); }}>
                  <Text style={s.retryText}>Tentar novamente</Text>
                </TouchableOpacity>
              </View>
            ) : mensagens.length === 0 ? (
              <View style={s.empty}>
                <Text style={s.emptyText}>Escreva sua dúvida abaixo. Você recebe uma notificação quando o suporte responder.</Text>
              </View>
            ) : (
              mensagens.map((m) => {
                const minha = ehMinha(m, user?.id);
                return (
                  <View key={m.id} style={[s.bubble, minha ? s.bubbleMinha : s.bubbleEquipe]}>
                    {!minha && <Text style={s.autor}>{m.authorName}</Text>}
                    <Text style={minha ? s.textoMinha : s.textoEquipe}>{m.content}</Text>
                    <Text style={[s.hora, minha && { color: colors.black }]}>
                      {new Date(m.createdAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                    </Text>
                  </View>
                );
              })
            )}
          </ScrollView>

          {erroEnvio ? <Text style={s.erro}>{erroEnvio}</Text> : null}
          <View style={s.inputRow}>
            <TextInput
              style={s.input}
              value={texto}
              onChangeText={setTexto}
              placeholder="Digite sua mensagem"
              placeholderTextColor={colors.authPlaceholder}
              multiline
              maxLength={2000}
            />
            <TouchableOpacity style={[s.sendBtn, (!texto.trim() || enviando) && { opacity: 0.5 }]} onPress={enviar} disabled={!texto.trim() || enviando} activeOpacity={0.85}>
              {enviando ? <ActivityIndicator color={colors.black} /> : <Send size={18} color={colors.black} />}
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </ScreenBackground>
  );
}

function createStyles(c: ThemeColors, theme: ThemeMode) {
  const textColor = theme === 'gold' ? c.authText : c.text;
  return StyleSheet.create({
    container: { flex: 1 },
    scroll: { paddingHorizontal: 20, paddingTop: LOGO_SAFE_TOP + 28, paddingBottom: 16 },
    empty: { alignItems: 'center', paddingVertical: 40, gap: 14 },
    emptyText: { fontSize: 13.5, color: c.authTextSecondary, textAlign: 'center', paddingHorizontal: 12, lineHeight: 19 },
    retryBtn: { backgroundColor: c.turquoise, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 18 },
    retryText: { fontSize: 13, fontWeight: '700', color: c.black },
    bubble: { maxWidth: '82%', borderRadius: 14, paddingVertical: 8, paddingHorizontal: 12, marginBottom: 8 },
    bubbleMinha: { alignSelf: 'flex-end', backgroundColor: c.turquoise },
    bubbleEquipe: { alignSelf: 'flex-start', backgroundColor: c.authSurface + 'CC', borderWidth: 1, borderColor: c.authBorder },
    autor: { fontSize: 11, fontWeight: '700', color: c.authTextSecondary, marginBottom: 2 },
    textoMinha: { fontSize: 14, color: c.black },
    textoEquipe: { fontSize: 14, color: textColor },
    hora: { fontSize: 10, color: c.authTextSecondary, marginTop: 4, alignSelf: 'flex-end' },
    erro: { fontSize: 12.5, color: c.error, paddingHorizontal: 20, marginBottom: 4 },
    inputRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingHorizontal: 16, paddingVertical: 10, borderTopWidth: 1, borderTopColor: c.authBorder },
    input: {
      flex: 1, maxHeight: 120, backgroundColor: c.authBg, borderRadius: 12, borderWidth: 1, borderColor: c.authBorder,
      paddingHorizontal: 12, paddingVertical: 10, color: textColor, fontSize: 14,
    },
    sendBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: c.turquoise, alignItems: 'center', justifyContent: 'center' },
  });
}
