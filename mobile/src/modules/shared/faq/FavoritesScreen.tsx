import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, ActivityIndicator, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useTheme, ThemeColors } from '@shared/theme';
import { ScreenBackground, ScreenHeader, LOGO_SAFE_TOP } from '@shared/components';
import { Routes } from '@navigation/routes';
import { useAuth } from '@core/auth/AuthContext';
import { createHelpService, HelpArticle } from './help.service';
import ArticleCard from './components/ArticleCard';

export default function FavoritesScreen() {
  const navigation = useNavigation<any>();
  const { colors } = useTheme();
  const s = createStyles(colors);
  const { user } = useAuth();
  const isDriver = user?.role === 'driver';
  const helpService = useMemo(() => createHelpService(isDriver ? 'motoristas' : 'passengers'), [isDriver]);
  const articleRoute = isDriver ? Routes.DRIVER_FAQ_ARTICLE : Routes.PASSENGER_FAQ_ARTICLE;

  const [artigos, setArtigos] = useState<HelpArticle[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    try {
      setArtigos(await helpService.listFavorites());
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

  return (
    <ScreenBackground>
      <SafeAreaView style={s.container}>
        <ScrollView
          contentContainerStyle={s.scroll}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={colors.turquoise} />}
        >
          <ScreenHeader title="Meus Favoritos" onBack={() => navigation.goBack()} />

          {loading ? (
            <View style={s.centerBox}><ActivityIndicator color={colors.turquoise} /></View>
          ) : failed ? (
            <View style={s.centerBox}><Text style={s.stateBody}>Não foi possível carregar seus favoritos.</Text></View>
          ) : artigos.length === 0 ? (
            <View style={s.centerBox}>
              <Text style={s.emptyIcon}>♡</Text>
              <Text style={s.stateBody}>Você ainda não favoritou nenhum artigo.{'\n'}Toque no coração dentro de um artigo pra salvá-lo aqui.</Text>
            </View>
          ) : (
            artigos.map((a) => (
              <View key={a.id} style={{ marginBottom: 10 }}>
                <ArticleCard article={a} onPress={() => navigation.navigate(articleRoute, { id: a.id })} />
              </View>
            ))
          )}

          <View style={{ height: 24 }} />
        </ScrollView>
      </SafeAreaView>
    </ScreenBackground>
  );
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    container: { flex: 1 },
    scroll: { paddingHorizontal: 20, paddingTop: LOGO_SAFE_TOP + 28, paddingBottom: 16 },
    centerBox: { paddingVertical: 60, alignItems: 'center', paddingHorizontal: 40 },
    emptyIcon: { fontSize: 40, marginBottom: 16, color: c.authTextSecondary },
    stateBody: { fontSize: 13, color: c.authTextSecondary, textAlign: 'center', lineHeight: 20 },
  });
}
