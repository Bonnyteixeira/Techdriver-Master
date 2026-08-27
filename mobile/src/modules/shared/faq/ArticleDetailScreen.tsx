import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, Image, Linking } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import { Heart, ThumbsUp, ThumbsDown, PlayCircle, Paperclip } from 'lucide-react-native';
import { useTheme, ThemeColors, ThemeMode } from '@shared/theme';
import { ScreenBackground, ScreenHeader, LOGO_SAFE_TOP } from '@shared/components';
import { useAuth } from '@core/auth/AuthContext';
import { createHelpService, HelpArticle } from './help.service';

export default function ArticleDetailScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { colors, theme } = useTheme();
  const s = createStyles(colors, theme);
  const id: string = route.params?.id;
  const { user } = useAuth();
  const helpService = useMemo(() => createHelpService(user?.role === 'driver' ? 'motoristas' : 'passengers'), [user?.role]);

  const [artigo, setArtigo] = useState<HelpArticle | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [favorito, setFavorito] = useState(false);
  const [feedback, setFeedback] = useState<boolean | null>(null);
  const [enviandoFavorito, setEnviandoFavorito] = useState(false);

  useEffect(() => {
    helpService.getArticle(id)
      .then((a) => { setArtigo(a); setFavorito(!!a.favorito); })
      .catch(() => setFailed(true))
      .finally(() => setLoading(false));
  }, [id, helpService]);

  const alternarFavorito = async () => {
    if (enviandoFavorito) return;
    setEnviandoFavorito(true);
    setFavorito((prev) => !prev);
    try {
      const { favorito: novo } = await helpService.toggleFavorite(id);
      setFavorito(novo);
    } catch {
      setFavorito((prev) => !prev);
    } finally {
      setEnviandoFavorito(false);
    }
  };

  const avaliar = async (util: boolean) => {
    if (feedback === util) return;
    setFeedback(util);
    try {
      await helpService.sendFeedback(id, util);
    } catch {
      // feedback é best-effort — não bloqueia a leitura do artigo
    }
  };

  return (
    <ScreenBackground>
      <SafeAreaView style={s.container}>
        <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
          <ScreenHeader
            title="Artigo"
            onBack={() => navigation.goBack()}
            right={
              <TouchableOpacity onPress={alternarFavorito} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} disabled={!artigo}>
                <Heart size={22} color={favorito ? colors.error : colors.authTextSecondary} fill={favorito ? colors.error : 'transparent'} />
              </TouchableOpacity>
            }
          />

          {loading ? (
            <View style={s.centerBox}><ActivityIndicator color={colors.turquoise} /></View>
          ) : failed || !artigo ? (
            <View style={s.centerBox}>
              <Text style={s.stateTitle}>Não foi possível carregar este artigo</Text>
            </View>
          ) : (
            <>
              <Text style={s.title}>{artigo.titulo}</Text>
              <Text style={s.date}>Atualizado em {new Date(artigo.updatedAt).toLocaleDateString('pt-BR')} · {artigo.visualizacoesCount} visualizações</Text>

              {artigo.imagens.map((url) => (
                <Image key={url} source={{ uri: url }} style={s.image} resizeMode="cover" />
              ))}

              {!!artigo.videoUrl && (
                <TouchableOpacity style={s.mediaRow} onPress={() => Linking.openURL(artigo.videoUrl as string)} activeOpacity={0.8}>
                  <PlayCircle size={18} color={colors.turquoise} />
                  <Text style={s.mediaLabel}>Assistir vídeo</Text>
                </TouchableOpacity>
              )}

              <Text style={s.content}>{artigo.conteudo}</Text>

              {artigo.tags.length > 0 && (
                <View style={s.tagsRow}>
                  {artigo.tags.map((t) => <Text key={t} style={s.tag}>#{t}</Text>)}
                </View>
              )}

              {artigo.anexos.length > 0 && (
                <View style={s.anexos}>
                  {artigo.anexos.map((a) => (
                    <TouchableOpacity key={a.url} style={s.mediaRow} onPress={() => Linking.openURL(a.url)} activeOpacity={0.8}>
                      <Paperclip size={16} color={colors.turquoise} />
                      <Text style={s.mediaLabel}>{a.nome}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              )}

              <View style={s.feedbackBox}>
                <Text style={s.feedbackTitle}>Essa informação ajudou você?</Text>
                <View style={s.feedbackRow}>
                  <TouchableOpacity
                    style={[s.feedbackBtn, feedback === true && s.feedbackBtnActive]}
                    onPress={() => avaliar(true)}
                    activeOpacity={0.8}
                  >
                    <ThumbsUp size={16} color={feedback === true ? colors.black : colors.text} />
                    <Text style={[s.feedbackBtnText, feedback === true && s.feedbackBtnTextActive]}>Sim</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[s.feedbackBtn, feedback === false && s.feedbackBtnActiveNeg]}
                    onPress={() => avaliar(false)}
                    activeOpacity={0.8}
                  >
                    <ThumbsDown size={16} color={feedback === false ? colors.white : colors.text} />
                    <Text style={[s.feedbackBtnText, feedback === false && s.feedbackBtnTextActiveNeg]}>Não</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </>
          )}

          <View style={{ height: 24 }} />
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
    scroll: { paddingHorizontal: 20, paddingTop: LOGO_SAFE_TOP + 28, paddingBottom: 16 },
    centerBox: { paddingVertical: 60, alignItems: 'center' },
    stateTitle: { fontSize: 15, fontWeight: '700', color: textColor, textAlign: 'center' },

    title: { fontSize: 20, fontWeight: '800', color: textColor, lineHeight: 27, marginBottom: 6 },
    date: { fontSize: 12, color: c.authTextSecondary, marginBottom: 18 },

    image: { width: '100%', height: 190, borderRadius: 14, marginBottom: 14, backgroundColor: c.authSurface },

    mediaRow: {
      flexDirection: 'row', alignItems: 'center', gap: 8,
      backgroundColor: c.authSurface + 'CC', borderWidth: 1, borderColor: c.authBorder,
      borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, marginBottom: 10,
    },
    mediaLabel: { fontSize: 13, fontWeight: '600', color: accentText },

    content: { fontSize: 14, color: textColor, lineHeight: 22, marginTop: 4 },

    tagsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 16 },
    tag: {
      fontSize: 11, color: c.authTextSecondary, backgroundColor: c.authSurface + 'CC',
      borderWidth: 1, borderColor: c.authBorder, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4,
    },

    anexos: { marginTop: 16 },

    feedbackBox: {
      marginTop: 26, backgroundColor: c.authSurface + 'CC', borderRadius: 16,
      borderWidth: 1, borderColor: c.authBorder, padding: 18, alignItems: 'center',
    },
    feedbackTitle: { fontSize: 14, fontWeight: '700', color: textColor, marginBottom: 12 },
    feedbackRow: { flexDirection: 'row', gap: 10 },
    feedbackBtn: {
      flexDirection: 'row', alignItems: 'center', gap: 6,
      borderWidth: 1, borderColor: c.authBorder, borderRadius: 12, paddingHorizontal: 20, paddingVertical: 10,
    },
    feedbackBtnActive: { backgroundColor: c.turquoise, borderColor: c.turquoise },
    feedbackBtnActiveNeg: { backgroundColor: c.error, borderColor: c.error },
    feedbackBtnText: { fontSize: 13, fontWeight: '700', color: textColor },
    feedbackBtnTextActive: { color: c.black },
    feedbackBtnTextActiveNeg: { color: c.white },
  });
}
