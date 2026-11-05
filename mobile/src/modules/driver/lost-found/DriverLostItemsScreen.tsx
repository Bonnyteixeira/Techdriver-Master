import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, ActivityIndicator, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { PackageSearch, ChevronRight, AlertTriangle, RotateCw } from 'lucide-react-native';
import { useTheme, ThemeColors, ThemeMode } from '@shared/theme';
import { ScreenBackground, ScreenHeader, LOGO_SAFE_TOP } from '@shared/components';
import { Routes } from '@navigation/routes';
import { lostFoundService, LostItem, STAGE_LABEL } from './services/lost-found.service';
import { mesclarPagina, PaginaMeta, temMaisPaginas } from '@modules/shared/lost-found/lostFound.utils';

const STAGE_COLOR_KEY: Record<string, 'turquoise' | 'success' | 'authTextSecondary'> = {
  ABERTO: 'turquoise',
  EM_ANALISE: 'turquoise',
  MOTORISTA_NOTIFICADO: 'turquoise',
  OBJETO_ENCONTRADO: 'success',
  EM_DEVOLUCAO: 'success',
  CONCLUIDO: 'success',
  ENCERRADO: 'authTextSecondary',
};

export default function DriverLostItemsScreen() {
  const navigation = useNavigation<any>();
  const { colors, theme } = useTheme();
  const s = useMemo(() => createStyles(colors, theme), [colors, theme]);

  const [itens, setItens] = useState<LostItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [meta, setMeta] = useState<PaginaMeta | null>(null);
  const [carregandoMais, setCarregandoMais] = useState(false);

  // F7-09 — primeira página; "Carregar mais" busca as seguintes.
  const load = useCallback(async () => {
    try {
      const pagina = await lostFoundService.listPage(1);
      setItens(pagina.items);
      setMeta(pagina.meta);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);

  const carregarMais = useCallback(async () => {
    if (!meta || carregandoMais) return;
    setCarregandoMais(true);
    try {
      const pagina = await lostFoundService.listPage(meta.page + 1);
      setItens((atual) => mesclarPagina(atual, pagina.items));
      setMeta(pagina.meta);
    } catch {
      // mantém o que já está na tela; o usuário pode tentar de novo
    } finally {
      setCarregandoMais(false);
    }
  }, [meta, carregandoMais]);

  useEffect(() => { load().finally(() => setLoading(false)); }, [load]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  return (
    <ScreenBackground>
      <SafeAreaView style={s.container}>
        <ScrollView
          contentContainerStyle={s.scroll}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={colors.turquoise} />}
        >
          <ScreenHeader title="Objetos Perdidos" subtitle="Passageiros reportam aqui um objeto esquecido em uma corrida sua." onBack={() => navigation.goBack()} />

          {loading ? (
            <View style={s.centerBox}><ActivityIndicator color={colors.turquoise} /></View>
          ) : failed ? (
            <View style={s.centerBox}>
              <AlertTriangle size={22} color={colors.error} />
              <Text style={s.emptyText}>Não foi possível carregar seus protocolos agora.</Text>
              <TouchableOpacity style={s.retryBtn} onPress={load} activeOpacity={0.8}>
                <RotateCw size={14} color={colors.black} />
                <Text style={s.retryText}>Tentar novamente</Text>
              </TouchableOpacity>
            </View>
          ) : itens.length === 0 ? (
            <View style={s.centerBox}>
              <PackageSearch size={26} color={colors.authTextSecondary} />
              <Text style={s.emptyText}>Nenhum objeto perdido reportado nas suas corridas até agora.</Text>
            </View>
          ) : (
            itens.map((item) => {
              const colorKey = STAGE_COLOR_KEY[item.lostItemStage ?? 'ABERTO'];
              const stageColor = colors[colorKey];
              const stageTextColor = theme === 'gold' && colorKey === 'turquoise' ? colors.authText : stageColor;
              const precisaResponder = item.lostItemDriverResponse === 'PENDENTE';
              return (
                <TouchableOpacity
                  key={item.id}
                  style={[s.card, precisaResponder && s.cardHighlight]}
                  onPress={() => navigation.navigate(Routes.DRIVER_LOST_ITEM_DETAIL, { id: item.id })}
                  activeOpacity={0.8}
                >
                  <View style={{ flex: 1 }}>
                    <View style={s.cardTopRow}>
                      <Text style={s.cardProtocolo}>{item.protocolo}</Text>
                      <View style={[s.statusDot, { backgroundColor: stageColor }]} />
                      <Text style={[s.cardStatus, { color: stageTextColor }]}>{item.lostItemStage ? STAGE_LABEL[item.lostItemStage] : '—'}</Text>
                    </View>
                    <Text style={s.cardSubject}>{item.subcategoria ?? item.subject}</Text>
                    <Text style={s.cardDate}>{new Date(item.createdAt).toLocaleDateString('pt-BR')}</Text>
                    {precisaResponder && <Text style={s.cardAction}>Toque para responder se localizou o objeto</Text>}
                  </View>
                  <ChevronRight size={16} color={colors.authPlaceholder} />
                </TouchableOpacity>
              );
            })
          )}

          {!loading && !failed && temMaisPaginas(meta, itens.length) && (
            <TouchableOpacity style={s.loadMoreBtn} onPress={carregarMais} disabled={carregandoMais} activeOpacity={0.8}>
              {carregandoMais ? <ActivityIndicator color={colors.turquoise} /> : <Text style={s.loadMoreText}>Carregar mais</Text>}
            </TouchableOpacity>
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
    centerBox: { alignItems: 'center', gap: 10, paddingVertical: 50 },
    emptyText: { fontSize: 13, color: c.authTextSecondary, textAlign: 'center', paddingHorizontal: 20 },
    retryBtn: {
      flexDirection: 'row', alignItems: 'center', gap: 8,
      backgroundColor: c.turquoise, paddingHorizontal: 18, paddingVertical: 10,
      borderRadius: 14, marginTop: 4,
    },
    retryText: { fontSize: 13, fontWeight: '700', color: c.black },
    loadMoreBtn: { alignItems: 'center', paddingVertical: 12, marginTop: 4 },
    loadMoreText: { fontSize: 13, fontWeight: '700', color: accentText },

    card: {
      flexDirection: 'row', alignItems: 'center',
      backgroundColor: c.authSurface + 'A8', borderWidth: 1, borderColor: c.authBorder,
      borderRadius: 14, padding: 14, marginBottom: 10,
    },
    cardHighlight: { borderColor: c.turquoise + '60', backgroundColor: c.turquoise + '0C' },
    cardTopRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    cardProtocolo: { fontSize: 12, fontWeight: '700', color: accentText, marginRight: 4 },
    statusDot: { width: 6, height: 6, borderRadius: 3 },
    cardStatus: { fontSize: 10.5, fontWeight: '700', textTransform: 'uppercase' },
    cardSubject: { fontSize: 14, fontWeight: '600', color: textColor, marginTop: 4 },
    cardDate: { fontSize: 11, color: c.authTextSecondary, marginTop: 4 },
    cardAction: { fontSize: 11.5, fontWeight: '700', color: accentText, marginTop: 6 },
  });
}
