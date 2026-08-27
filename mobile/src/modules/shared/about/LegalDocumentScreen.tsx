import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, ActivityIndicator, RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useTheme, ThemeColors, ThemeMode } from '@shared/theme';
import { ScreenBackground, ScreenHeader, LOGO_SAFE_TOP } from '@shared/components';
import { useAuth } from '@core/auth/AuthContext';
import { createAboutService, AboutPolicy } from './about.service';

// Leitura de um termo/política vigente (Termos de Uso, Política de
// Privacidade, Política de Segurança, LGPD...) — compartilhada entre
// motorista e passageiro (ver AboutScreen.tsx). O conteúdo vem de
// juridico_documentos, administrado no Painel Master em Jurídico & Contratos
// → Termos e Políticas — nada é fixo no app (BR-ABOUT-005).
export default function LegalDocumentScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { id, titulo } = route.params ?? {};
  const { colors, theme } = useTheme();
  const s = createStyles(colors, theme);
  const { user } = useAuth();
  const aboutService = useMemo(() => createAboutService(user?.role === 'driver' ? 'motoristas' : 'passengers'), [user?.role]);

  const [doc, setDoc] = useState<AboutPolicy | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    try {
      setDoc(await aboutService.getPolicy(id));
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [id, aboutService]);

  useEffect(() => { load().finally(() => setLoading(false)); }, [load]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  const subtitle = doc?.versao
    ? `Versão ${doc.versao}${doc.data ? ` · ${formatDate(doc.data)}` : ''}`
    : undefined;

  return (
    <ScreenBackground>
      <SafeAreaView style={s.container}>
        <ScrollView
          contentContainerStyle={s.scroll}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={colors.turquoise} />}
        >
          <ScreenHeader
            title={doc?.tipo ?? titulo ?? 'Documento'}
            subtitle={subtitle}
            onBack={() => navigation.goBack()}
          />

          {loading ? (
            <View style={s.centerBox}><ActivityIndicator color={colors.turquoise} /></View>
          ) : failed && !doc ? (
            <View style={s.centerBox}>
              <Text style={s.stateTitle}>Não foi possível carregar o documento</Text>
              <Text style={s.stateBody}>Puxe a tela para baixo para tentar novamente.</Text>
            </View>
          ) : doc?.conteudo ? (
            <View style={s.card}>
              <Text style={s.body}>{doc.conteudo}</Text>
            </View>
          ) : (
            // O Painel Master permite publicar o termo como texto ou como
            // arquivo anexo. Sem texto cadastrado não há o que renderizar
            // aqui — dizer isso é mais honesto do que abrir uma tela em branco.
            <View style={s.card}>
              <Text style={s.body}>
                {doc?.temArquivo
                  ? `Este documento está publicado como arquivo${doc.arquivoNome ? ` (${doc.arquivoNome})` : ''}. `
                    + 'Solicite a versão em texto ao suporte para leitura dentro do aplicativo.'
                  : 'O conteúdo deste documento ainda não foi publicado.'}
              </Text>
            </View>
          )}
        </ScrollView>
      </SafeAreaView>
    </ScreenBackground>
  );
}

function formatDate(value: string): string {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

function createStyles(c: ThemeColors, theme: ThemeMode) {
  const textColor = theme === 'gold' ? c.authText : c.text;
  return StyleSheet.create({
    container: { flex: 1 },
    scroll: { paddingHorizontal: 20, paddingTop: LOGO_SAFE_TOP + 28, paddingBottom: 32 },
    card: {
      backgroundColor: c.authSurface + 'CC',
      borderRadius: 16, borderWidth: 1, borderColor: c.authBorder,
      padding: 18,
    },
    body: { fontSize: 14, color: c.authTextSecondary, lineHeight: 23 },
    centerBox: { paddingVertical: 60, alignItems: 'center', paddingHorizontal: 30 },
    stateTitle: { fontSize: 15, fontWeight: '700', color: textColor, textAlign: 'center', marginBottom: 6 },
    stateBody: { fontSize: 13, color: c.authTextSecondary, textAlign: 'center', lineHeight: 20 },
  });
}
