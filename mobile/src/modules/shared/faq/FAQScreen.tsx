import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, ScrollView, TextInput, ActivityIndicator, RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useTheme, ThemeColors, ThemeMode } from '@shared/theme';
import { ScreenBackground, ScreenHeader, LOGO_SAFE_TOP } from '@shared/components';
import { Routes } from '@navigation/routes';
import { useAuth } from '@core/auth/AuthContext';
import { createHelpService, HelpArticle, HelpCategory, HelpFaqItem } from './help.service';
import ArticleCard from './components/ArticleCard';

// Central de Ajuda do Motorista — 100% dirigida por conteúdo do Painel
// Master (Central de Suporte → Central de Ajuda do Motorista). Nenhuma
// pergunta/categoria é fixa aqui: tudo vem de help.service.ts (BR-FAQ-001/002).
export default function FAQScreen() {
  const navigation = useNavigation<any>();
  const { colors, theme } = useTheme();
  const s = createStyles(colors, theme);
  const { user } = useAuth();
  const isDriver = user?.role === 'driver';
  const helpService = useMemo(() => createHelpService(isDriver ? 'motoristas' : 'passengers'), [isDriver]);
  const articleRoute = isDriver ? Routes.DRIVER_FAQ_ARTICLE : Routes.PASSENGER_FAQ_ARTICLE;
  const favoritesRoute = isDriver ? Routes.DRIVER_FAQ_FAVORITES : Routes.PASSENGER_FAQ_FAVORITES;
  const complaintsRoute = isDriver ? Routes.DRIVER_COMPLAINTS : Routes.PASSENGER_COMPLAINTS;
  const chatRoute = isDriver ? Routes.DRIVER_SUPPORT_CHAT : Routes.PASSENGER_SUPPORT_CHAT;

  const [categories, setCategories] = useState<HelpCategory[]>([]);
  const [articles, setArticles] = useState<HelpArticle[]>([]);
  const [popular, setPopular] = useState<HelpArticle[]>([]);
  const [faqItems, setFaqItems] = useState<HelpFaqItem[]>([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [failed, setFailed] = useState(false);
  const [openFaq, setOpenFaq] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<{ articles: HelpArticle[]; faq: HelpFaqItem[] } | null>(null);
  const searchDebounce = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(async () => {
    try {
      const [cats, arts, pop, faq] = await Promise.all([
        helpService.listCategories(),
        helpService.listArticles(),
        helpService.popular(),
        helpService.listFaq(),
      ]);
      setCategories(cats);
      setArticles(arts);
      setPopular(pop);
      setFaqItems(faq);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [helpService]);

  useEffect(() => { load().finally(() => setLoading(false)); }, [load]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  useEffect(() => {
    if (searchDebounce.current) clearTimeout(searchDebounce.current);
    const termo = search.trim();
    if (termo.length < 2) {
      setSearchResults(null);
      setSearching(false);
      return;
    }
    setSearching(true);
    searchDebounce.current = setTimeout(() => {
      helpService.search(termo)
        .then(setSearchResults)
        .catch(() => setSearchResults({ articles: [], faq: [] }))
        .finally(() => setSearching(false));
    }, 350);
    return () => { if (searchDebounce.current) clearTimeout(searchDebounce.current); };
  }, [search, helpService]);

  const isSearchMode = search.trim().length >= 2;

  const destaqueArticles = useMemo(() => articles.filter((a) => a.destaque), [articles]);
  const filteredArticles = useMemo(
    () => selectedCategoryId ? articles.filter((a) => a.categoriaId === selectedCategoryId) : articles,
    [articles, selectedCategoryId],
  );
  const filteredFaq = useMemo(
    () => selectedCategoryId ? faqItems.filter((f) => f.categoriaId === selectedCategoryId) : faqItems,
    [faqItems, selectedCategoryId],
  );
  const categoriaNome = useCallback((id: string | null) => categories.find((c) => c.id === id)?.nome, [categories]);

  const abrirArtigo = (id: string) => navigation.navigate(articleRoute, { id });

  return (
    <ScreenBackground>
      <SafeAreaView style={s.container}>
        <ScrollView
          contentContainerStyle={s.scroll}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={colors.turquoise} />}
        >
          <ScreenHeader
            title="Central de Ajuda"
            subtitle="Encontre respostas rápidas para suas dúvidas."
            onBack={() => navigation.goBack()}
            right={
              <TouchableOpacity onPress={() => navigation.navigate(favoritesRoute)} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                <Text style={s.favIcon}>♥</Text>
              </TouchableOpacity>
            }
          />

          <View style={s.searchWrap}>
            <Text style={s.searchIcon}>⌕</Text>
            <TextInput
              style={s.searchInput}
              value={search}
              onChangeText={setSearch}
              placeholder="Pesquisar ajuda..."
              placeholderTextColor={colors.authPlaceholder}
              returnKeyType="search"
            />
            {search.length > 0 && (
              <TouchableOpacity onPress={() => setSearch('')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <Text style={s.searchClear}>✕</Text>
              </TouchableOpacity>
            )}
          </View>

          {loading ? (
            <View style={s.centerBox}><ActivityIndicator color={colors.turquoise} /></View>
          ) : failed ? (
            <View style={s.centerBox}>
              <Text style={s.stateTitle}>Não foi possível carregar a Central de Ajuda</Text>
              <Text style={s.stateBody}>Puxe a tela para baixo para tentar novamente.</Text>
            </View>
          ) : isSearchMode ? (
            <SearchResults
              s={s}
              colors={colors}
              searching={searching}
              results={searchResults}
              categoriaNome={categoriaNome}
              onOpenArticle={abrirArtigo}
              openFaq={openFaq}
              setOpenFaq={setOpenFaq}
            />
          ) : (
            <>
              {categories.length > 0 && (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.catScroll} contentContainerStyle={s.catScrollContent}>
                  <TouchableOpacity
                    style={[s.catChip, selectedCategoryId === null && s.catChipActive]}
                    onPress={() => setSelectedCategoryId(null)}
                    activeOpacity={0.8}
                  >
                    <Text style={[s.catChipText, selectedCategoryId === null && s.catChipTextActive]}>Todas</Text>
                  </TouchableOpacity>
                  {categories.map((c) => (
                    <TouchableOpacity
                      key={c.id}
                      style={[s.catChip, selectedCategoryId === c.id && s.catChipActive]}
                      onPress={() => setSelectedCategoryId(c.id === selectedCategoryId ? null : c.id)}
                      activeOpacity={0.8}
                    >
                      <Text style={[s.catChipText, selectedCategoryId === c.id && s.catChipTextActive]}>{c.nome}</Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              )}

              {destaqueArticles.length > 0 && (
                <View style={s.section}>
                  <Text style={s.sectionTitle}>Central de Avisos Importantes</Text>
                  {destaqueArticles.map((a) => (
                    <View key={a.id} style={{ marginBottom: 10 }}>
                      <ArticleCard article={a} categoriaNome={categoriaNome(a.categoriaId)} onPress={() => abrirArtigo(a.id)} />
                    </View>
                  ))}
                </View>
              )}

              {popular.length > 0 && (
                <View style={s.section}>
                  <Text style={s.sectionTitle}>Perguntas Mais Acessadas</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                    {popular.map((a) => (
                      <ArticleCard key={a.id} article={a} categoriaNome={categoriaNome(a.categoriaId)} onPress={() => abrirArtigo(a.id)} compact />
                    ))}
                  </ScrollView>
                </View>
              )}

              <View style={s.section}>
                <Text style={s.sectionTitle}>Artigos</Text>
                {filteredArticles.length === 0 ? (
                  <Text style={s.stateBody}>Nenhum artigo nesta categoria ainda.</Text>
                ) : (
                  filteredArticles.map((a) => (
                    <View key={a.id} style={{ marginBottom: 10 }}>
                      <ArticleCard article={a} categoriaNome={categoriaNome(a.categoriaId)} onPress={() => abrirArtigo(a.id)} />
                    </View>
                  ))
                )}
              </View>

              {filteredFaq.length > 0 && (
                <View style={s.section}>
                  <Text style={s.sectionTitle}>Perguntas Frequentes</Text>
                  <View style={s.card}>
                    {filteredFaq.map((item, i) => {
                      const isOpen = openFaq === item.id;
                      return (
                        <View key={item.id} style={i < filteredFaq.length - 1 ? s.itemBorder : undefined}>
                          <TouchableOpacity style={s.itemHeader} onPress={() => setOpenFaq(isOpen ? null : item.id)} activeOpacity={0.75}>
                            <Text style={s.itemQ}>{item.pergunta}</Text>
                            <Text style={[s.itemChevron, isOpen && s.itemChevronOpen]}>›</Text>
                          </TouchableOpacity>
                          {isOpen && (
                            <View style={s.itemBody}>
                              <Text style={s.itemA}>{item.resposta}</Text>
                            </View>
                          )}
                        </View>
                      );
                    })}
                  </View>
                </View>
              )}
            </>
          )}

          <View style={s.contactBox}>
            <Text style={s.contactTitle}>Não encontrou sua resposta?</Text>
            <Text style={s.contactSub}>Converse com o suporte ou abra uma reclamação.</Text>
            {/* COMP-F8-01 — chat com o suporte. */}
            <TouchableOpacity style={s.contactBtn} onPress={() => navigation.navigate(chatRoute)} activeOpacity={0.85}>
              <Text style={s.contactBtnText}>Falar com o suporte</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => navigation.navigate(complaintsRoute)} activeOpacity={0.7} style={{ marginTop: 10 }}>
              <Text style={s.contactSub}>Abrir uma reclamação</Text>
            </TouchableOpacity>
          </View>

          <View style={{ height: 24 }} />
        </ScrollView>
      </SafeAreaView>
    </ScreenBackground>
  );
}

function SearchResults({ s, colors, searching, results, categoriaNome, onOpenArticle, openFaq, setOpenFaq }: {
  s: ReturnType<typeof createStyles>; colors: ThemeColors; searching: boolean;
  results: { articles: HelpArticle[]; faq: HelpFaqItem[] } | null;
  categoriaNome: (id: string | null) => string | undefined;
  onOpenArticle: (id: string) => void;
  openFaq: string | null; setOpenFaq: (id: string | null) => void;
}) {
  if (searching) return <View style={s.centerBox}><ActivityIndicator color={colors.turquoise} /></View>;
  if (!results || (results.articles.length === 0 && results.faq.length === 0)) {
    return (
      <View style={s.centerBox}>
        <Text style={s.emptyIcon}>🔍</Text>
        <Text style={s.stateBody}>Nenhum resultado encontrado.</Text>
      </View>
    );
  }
  return (
    <>
      {results.articles.length > 0 && (
        <View style={s.section}>
          <Text style={s.sectionTitle}>Artigos</Text>
          {results.articles.map((a) => (
            <View key={a.id} style={{ marginBottom: 10 }}>
              <ArticleCard article={a} categoriaNome={categoriaNome(a.categoriaId)} onPress={() => onOpenArticle(a.id)} />
            </View>
          ))}
        </View>
      )}
      {results.faq.length > 0 && (
        <View style={s.section}>
          <Text style={s.sectionTitle}>Perguntas Frequentes</Text>
          <View style={s.card}>
            {results.faq.map((item, i) => {
              const isOpen = openFaq === item.id;
              return (
                <View key={item.id} style={i < results.faq.length - 1 ? s.itemBorder : undefined}>
                  <TouchableOpacity style={s.itemHeader} onPress={() => setOpenFaq(isOpen ? null : item.id)} activeOpacity={0.75}>
                    <Text style={s.itemQ}>{item.pergunta}</Text>
                    <Text style={[s.itemChevron, isOpen && s.itemChevronOpen]}>›</Text>
                  </TouchableOpacity>
                  {isOpen && <View style={s.itemBody}><Text style={s.itemA}>{item.resposta}</Text></View>}
                </View>
              );
            })}
          </View>
        </View>
      )}
    </>
  );
}

function createStyles(c: ThemeColors, theme: ThemeMode) {
  const textColor = theme === 'gold' ? c.authText : c.text;
  const accentText = theme === 'gold' ? c.authText : c.turquoiseText;
  return StyleSheet.create({
    container: { flex: 1 },
    scroll: { paddingHorizontal: 20, paddingTop: LOGO_SAFE_TOP + 28, paddingBottom: 16 },
    favIcon: { fontSize: 20, color: accentText },

    searchWrap: {
      flexDirection: 'row', alignItems: 'center',
      marginBottom: 18,
      backgroundColor: c.authSurface + 'CC',
      borderRadius: 14, borderWidth: 1, borderColor: c.authBorder,
      paddingHorizontal: 14,
    },
    searchIcon: { fontSize: 18, color: c.authTextSecondary, marginRight: 8 },
    searchInput: { flex: 1, fontSize: 15, color: textColor, paddingVertical: 12 },
    searchClear: { fontSize: 14, color: c.authTextSecondary, padding: 4 },

    catScroll: { marginBottom: 20 },
    catScrollContent: { gap: 8, paddingRight: 8 },
    catChip: {
      paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999,
      backgroundColor: c.authSurface + 'CC', borderWidth: 1, borderColor: c.authBorder, marginRight: 8,
    },
    catChipActive: { backgroundColor: c.turquoise, borderColor: c.turquoise },
    catChipText: { fontSize: 12, fontWeight: '700', color: c.authTextSecondary },
    catChipTextActive: { color: c.black },

    section: { marginBottom: 22 },
    sectionTitle: {
      fontSize: 11, fontWeight: '700', color: c.authTextSecondary,
      textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 10,
    },

    card: {
      backgroundColor: c.authSurface + 'CC',
      borderRadius: 16, borderWidth: 1, borderColor: c.authBorder, overflow: 'hidden',
    },
    itemBorder: { borderBottomWidth: 1, borderBottomColor: c.authBorder },
    itemHeader: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 14 },
    itemQ: { flex: 1, fontSize: 14, fontWeight: '600', color: textColor, lineHeight: 20 },
    itemChevron: { fontSize: 22, color: c.authTextSecondary, fontWeight: '300', marginLeft: 8 },
    itemChevronOpen: { transform: [{ rotate: '90deg' }] },
    itemBody: { paddingHorizontal: 16, paddingBottom: 14, borderTopWidth: 1, borderTopColor: c.authBorder + '80' },
    itemA: { fontSize: 13, color: c.authTextSecondary, lineHeight: 20 },

    centerBox: { paddingVertical: 60, alignItems: 'center', paddingHorizontal: 40 },
    emptyIcon: { fontSize: 40, marginBottom: 16 },
    stateTitle: { fontSize: 15, fontWeight: '700', color: textColor, textAlign: 'center', marginBottom: 6 },
    stateBody: { fontSize: 13, color: c.authTextSecondary, textAlign: 'center', lineHeight: 20 },

    contactBox: {
      marginTop: 8,
      backgroundColor: c.authSurface + 'CC',
      borderRadius: 16, borderWidth: 1, borderColor: c.authBorder,
      padding: 20, alignItems: 'center',
    },
    contactTitle: { fontSize: 15, fontWeight: '700', color: textColor, marginBottom: 6 },
    contactSub: { fontSize: 13, color: c.authTextSecondary, textAlign: 'center', lineHeight: 19, marginBottom: 16 },
    contactBtn: { backgroundColor: c.turquoise, borderRadius: 12, paddingVertical: 12, paddingHorizontal: 28 },
    contactBtnText: { fontSize: 14, fontWeight: '700', color: c.black },
  });
}
