import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, FlatList, TextInput, ActivityIndicator, KeyboardAvoidingView, Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useTheme, ThemeColors, ThemeMode } from '@shared/theme';
import { ScreenBackground, ScreenHeader, LOGO_CLIP_TOP } from '@shared/components';
import { useAuth } from '@core/auth/AuthContext';
import { getSocket, entrarNaSalaDaCorrida, aoReconectar } from '@core/api/socket';
import { mensagemDeFalhaDeCarga, mensagemDoServidor } from '@shared/utils/falhaDeCarga';
import { CHAT_TEXTO_MAX, MensagemChat, chatCorridaService, mesclarMensagens, podeEnviar } from './chatCorrida';

// F5-05 / TELA-25 — conversa da corrida entre passageiro e motorista. O
// telefone real deixa de ser a via padrão de contato (RN-061): o chat é.
export default function ChatCorridaScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const corridaId: string = route.params?.corridaId;
  const { colors, theme } = useTheme();
  const s = createStyles(colors, theme);
  const { user } = useAuth();
  const meuPapel = user?.role === 'driver' ? 'MOTORISTA' : 'PASSAGEIRO';

  const [mensagens, setMensagens] = useState<MensagemChat[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [texto, setTexto] = useState('');
  const [enviando, setEnviando] = useState(false);
  const listRef = useRef<FlatList<MensagemChat>>(null);

  const carregar = useCallback(async () => {
    try {
      const lista = await chatCorridaService.listar(corridaId);
      setMensagens((atuais) => mesclarMensagens(atuais, lista));
      setErro(null);
    } catch (err) {
      setErro(mensagemDeFalhaDeCarga(err, 'a conversa'));
    } finally {
      setCarregando(false);
    }
  }, [corridaId]);

  useEffect(() => {
    if (!corridaId) return undefined;
    void carregar();
    const socket = getSocket();
    const sair = entrarNaSalaDaCorrida(corridaId);
    const aoChegar = (m: MensagemChat) => {
      if (m?.corridaId === corridaId) setMensagens((atuais) => mesclarMensagens(atuais, [m]));
    };
    socket.on('ride.chat', aoChegar);
    const parar = aoReconectar(() => { void carregar(); });
    return () => { socket.off('ride.chat', aoChegar); sair(); parar(); };
  }, [corridaId, carregar]);

  useEffect(() => {
    if (mensagens.length) setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 50);
  }, [mensagens.length]);

  const enviar = async () => {
    if (!podeEnviar(texto) || enviando) return;
    setEnviando(true);
    try {
      const m = await chatCorridaService.enviar(corridaId, texto.trim());
      setMensagens((atuais) => mesclarMensagens(atuais, [m]));
      setTexto('');
      setErro(null);
    } catch (err) {
      setErro(mensagemDoServidor(err, 'A mensagem não foi enviada. Tente de novo.'));
    } finally {
      setEnviando(false);
    }
  };

  const bloqueado = !podeEnviar(texto) || enviando;

  return (
    <ScreenBackground>
      <SafeAreaView style={s.container}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScreenHeader
            title="Chat da corrida"
            subtitle={meuPapel === 'MOTORISTA' ? 'Converse com o passageiro.' : 'Converse com o motorista.'}
            onBack={() => navigation.goBack()}
          />
          {carregando ? (
            <View style={s.center}><ActivityIndicator color={colors.turquoise} /></View>
          ) : (
            <FlatList
              ref={listRef}
              data={mensagens}
              keyExtractor={(m) => m.id}
              contentContainerStyle={s.lista}
              ListEmptyComponent={!erro ? <Text style={s.vazio}>Nenhuma mensagem ainda. Escreva abaixo.</Text> : null}
              renderItem={({ item }) => {
                const minha = item.autorPapel === meuPapel;
                return (
                  <View style={[s.bolha, minha ? s.minha : s.dele]}>
                    <Text style={[s.texto, minha && s.textoMinha]}>{item.texto}</Text>
                    <Text style={[s.hora, minha && s.textoMinha]}>
                      {new Date(item.createdAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                    </Text>
                  </View>
                );
              }}
            />
          )}
          {!!erro && <Text style={s.erro}>{erro}</Text>}
          <View style={s.barra}>
            <TextInput
              style={s.input}
              value={texto}
              onChangeText={setTexto}
              placeholder="Mensagem"
              placeholderTextColor={colors.authPlaceholder}
              maxLength={CHAT_TEXTO_MAX}
              multiline
            />
            <TouchableOpacity
              style={[s.enviar, bloqueado && { opacity: 0.5 }]}
              onPress={enviar}
              disabled={bloqueado}
              accessibilityRole="button"
              activeOpacity={0.8}
            >
              {enviando ? <ActivityIndicator color="#000" /> : <Text style={s.enviarTexto}>Enviar</Text>}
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
    // Título e mensagens abaixo da logo (pedido do dono, 2026-11-18): antes o
    // cabeçalho ficava acima da logo e as conversas passavam por cima dela.
    container: { flex: 1, paddingTop: LOGO_CLIP_TOP },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    lista: { paddingHorizontal: 16, paddingBottom: 12, flexGrow: 1 },
    vazio: { textAlign: 'center', color: c.authTextSecondary, marginTop: 24, fontSize: 13 },
    bolha: { maxWidth: '80%', borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8, marginVertical: 4 },
    minha: { alignSelf: 'flex-end', backgroundColor: c.turquoise },
    dele: { alignSelf: 'flex-start', backgroundColor: c.authSurface, borderWidth: 1, borderColor: c.authBorder },
    texto: { fontSize: 14, color: textColor },
    textoMinha: { color: '#000' },
    hora: { fontSize: 10.5, color: c.authTextSecondary, marginTop: 2, alignSelf: 'flex-end' },
    erro: { color: c.error, fontSize: 12.5, textAlign: 'center', paddingHorizontal: 16, marginBottom: 6 },
    barra: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingHorizontal: 12, paddingVertical: 10 },
    input: {
      flex: 1, minHeight: 44, maxHeight: 120, borderRadius: 14, borderWidth: 1, borderColor: c.authBorder,
      backgroundColor: c.authSurface, color: textColor, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14,
    },
    enviar: { height: 44, paddingHorizontal: 16, borderRadius: 14, backgroundColor: c.turquoise, alignItems: 'center', justifyContent: 'center' },
    enviarTexto: { fontWeight: '700', color: '#000' },
  });
}
