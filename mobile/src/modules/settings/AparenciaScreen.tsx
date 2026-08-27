import React, { useMemo, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, Switch, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { Check, Lock, Smartphone, Sparkles, Clock, Eye } from 'lucide-react-native';
import { useTheme, ThemeColors, ThemeMode } from '@shared/theme';
import { THEME_CATALOG, UPCOMING_THEMES, ThemeCatalogEntry } from '@shared/theme';
import { ScreenBackground, ScreenHeader, LOGO_SAFE_TOP, SectionTitle, GradientHairline } from '@shared/components';
import ScreenModal from '@shared/components/Modal/Modal';
import { useLanguage } from '@core/localization/LanguageContext';

// Central de Aparência — reconstruída do zero sobre o Theme Engine já
// existente (@shared/theme). Layout deliberadamente sem `Card`/caixas com
// fundo: hierarquia vem de tipografia grande, halos de cor (glow) atrás das
// miniaturas e linhas finas em gradiente separando seções — não de
// retângulos com borda. Só consome `useTheme()` e o catálogo `THEME_CATALOG`.
export default function AparenciaScreen() {
  const navigation = useNavigation<any>();
  const { colors, theme, autoMode, setAutoMode, setTheme, changingTheme } = useTheme();
  const { t } = useLanguage();
  const s = useMemo(() => createStyles(colors, theme), [colors, theme]);
  // Gold: fundo real é claro/creme — texto dourado fica ilegível ali.
  const accentText = theme === 'gold' ? colors.authText : colors.turquoise;
  const accentStar = theme === 'gold' ? colors.authText : colors.starGold;

  const [pending, setPending] = useState<ThemeCatalogEntry | null>(null);

  const currentEntry = THEME_CATALOG.find((c) => c.mode === theme) ?? THEME_CATALOG[1];

  const heroTags = [
    currentEntry.isDefault ? t('appearance.defaultBadge') : null,
    currentEntry.isPremium ? t('appearance.premiumBadge') : null,
    autoMode ? t('appearance.autoModeActive') : null,
  ].filter((v): v is string => !!v);

  const confirmarTroca = () => {
    if (!pending) return;
    setTheme(pending.mode);
    setPending(null);
  };

  return (
    <ScreenBackground>
      <SafeAreaView style={s.container}>
        <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
          <ScreenHeader title={t('appearance.title')} subtitle={t('appearance.subtitle')} onBack={() => navigation.goBack()} />

          {/* ── Hero: tema atual, sem caixa — halo de cor + tipografia grande ── */}
          <View style={s.hero}>
            <View style={s.heroArt}>
              <GlowBlob color={currentEntry.colors.primary} size={150} />
              <ThemeMockup colors={currentEntry.colors} width={108} active />
            </View>
            <Text style={s.heroEyebrow}>{t('appearance.currentTheme')}</Text>
            <Text style={s.heroName}>{currentEntry.label}</Text>
            <Text style={s.heroDescription}>{currentEntry.description}</Text>
            {heroTags.length > 0 && <Text style={[s.heroTags, { color: accentText }]}>{heroTags.join('   ·   ')}</Text>}
          </View>

          <GradientHairline color={colors.authBorder} />

          {/* ── Preview em tempo real ──────────────────────────────────── */}
          <SectionTitle icon={Eye} label={t('appearance.preview')} />
          <MiniInterfacePreview colors={colors} t={t} />

          <GradientHairline color={colors.authBorder} />

          {/* ── Temas disponíveis — carrossel de miniaturas flutuantes ──── */}
          <SectionTitle icon={Sparkles} label={t('appearance.available')} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.carousel}>
            {THEME_CATALOG.map((entry) => {
              const isActive = !autoMode && entry.mode === theme;
              return (
                <TouchableOpacity
                  key={entry.mode}
                  activeOpacity={0.75}
                  disabled={isActive}
                  onPress={() => setPending(entry)}
                  style={s.tile}
                >
                  <View style={s.tileArt}>
                    {isActive && <GlowBlob color={entry.colors.primary} size={112} />}
                    <ThemeMockup colors={entry.colors} width={84} active={isActive} />
                    {isActive && (
                      <View style={[s.tileCheck, { backgroundColor: entry.colors.primary }]}>
                        <Check size={11} color={colors.black} />
                      </View>
                    )}
                  </View>
                  <Text style={s.tileLabel}>{entry.label}</Text>
                  {entry.isDefault && <Text style={[s.tileTagDefault, { color: accentText }]}>{t('appearance.defaultBadge')}</Text>}
                  {entry.isPremium && <Text style={[s.tileTagPremium, { color: accentStar }]}>{t('appearance.premiumBadge')}</Text>}
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          <GradientHairline color={colors.authBorder} />

          {/* ── Modo automático — linha simples, sem caixa ────────────── */}
          <View style={s.settingsRow}>
            <View style={s.settingsIconWrap}>
              <Smartphone size={17} color={colors.turquoise} />
            </View>
            <View style={{ flex: 1, marginLeft: 13, marginRight: 12 }}>
              <Text style={s.settingsTitle}>{t('appearance.autoModeTitle')}</Text>
              <Text style={s.settingsDescription}>{t('appearance.autoModeDescription')}</Text>
            </View>
            <Switch
              value={autoMode}
              onValueChange={setAutoMode}
              trackColor={{ true: colors.turquoise, false: colors.border }}
              thumbColor={colors.background}
            />
          </View>

          <GradientHairline color={colors.authBorder} />

          {/* ── Futuros temas (arquitetura extensível — BR-THEME-011) ──── */}
          <SectionTitle icon={Clock} label={t('appearance.upcoming')} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.carousel}>
            {UPCOMING_THEMES.map((upcoming) => (
              <View key={upcoming.label} style={s.ghostTile}>
                <View style={s.tileArt}>
                  <View style={[s.ghostSwatch, { backgroundColor: upcoming.previewColor + '26' }]}>
                    <Text style={s.ghostIcon}>{upcoming.icon}</Text>
                  </View>
                  <View style={s.ghostLock}>
                    <Lock size={10} color={colors.authTextSecondary} />
                  </View>
                </View>
                <Text style={s.tileLabel} numberOfLines={1}>{upcoming.label}</Text>
                <Text style={s.ghostCaption}>{t('appearance.upcomingBadge')}</Text>
              </View>
            ))}
          </ScrollView>

          <View style={{ height: 24 }} />
        </ScrollView>

        <ScreenModal
          visible={!!pending}
          title={t('appearance.confirmTitle')}
          message={t('appearance.confirmMessage')}
          onClose={() => setPending(null)}
          onConfirm={confirmarTroca}
          confirmLabel={t('appearance.confirmButton')}
          cancelLabel={t('common.cancel')}
        >
          {pending && (
            <View style={s.modalPreviewBox}>
              <ThemeMockup colors={pending.colors} width={104} active />
              {changingTheme && <ActivityIndicator size="small" color={colors.turquoise} style={{ marginTop: 12 }} />}
            </View>
          )}
        </ScreenModal>
      </SafeAreaView>
    </ScreenBackground>
  );
}

// Halo de cor atrás de uma miniatura — o "glow" premium que substitui fundo
// de card. Um degradê vertical recortado num círculo (sem depender de
// expo-blur, que não é dependência do projeto) já lê como luz suave atrás
// do mockup. Sem `top`/offset manual de propósito: fica centralizado pelo
// `alignItems`/`justifyContent` do próprio pai (Yoga centraliza filho
// absoluto sem top/left definidos) — um offset manual fazia o halo vazar
// pra fora da caixa e sobrepor o texto da seção anterior.
function GlowBlob({ color, size = 140 }: { color: string; size?: number }) {
  return (
    <LinearGradient
      colors={[color + '4D', color + '00']}
      start={{ x: 0.5, y: 0 }}
      end={{ x: 0.5, y: 1 }}
      style={{ position: 'absolute', width: size, height: size, borderRadius: size / 2 }}
    />
  );
}

// Miniatura real do tema em forma de "telefone" — usa as cores reais
// (background/surface/primary/text) de uma `ThemeCatalogEntry`. `active`
// acende a borda + sombra na cor do próprio tema (o "selecionado" some sem
// precisar de um selo com fundo em volta).
function ThemeMockup({ colors, width = 56, active }: { colors: ThemeCatalogEntry['colors']; width?: number; active?: boolean }) {
  const h = width * 1.34;
  const border = active ? colors.primary : colors.primary + '40';
  return (
    <View
      style={[
        mockStyles.phoneSm,
        {
          width, height: h, borderRadius: width * 0.22, backgroundColor: colors.background, borderColor: border,
          borderWidth: active ? 2.5 : 1.5,
          shadowColor: active ? colors.primary : '#000',
          shadowOpacity: active ? 0.45 : 0.15,
          shadowRadius: active ? 9 : 5,
          elevation: active ? 6 : 2,
        },
      ]}
    >
      <View style={[mockStyles.phoneSmNotch, { backgroundColor: colors.primary, width: width * 0.34 }]} />
      <View style={[mockStyles.phoneSmBar, { backgroundColor: colors.primary, width: width * 0.62 }]} />
      <View style={[mockStyles.phoneSmLine, { backgroundColor: colors.textSecondary + '99', width: width * 0.42 }]} />
      <View style={[mockStyles.phoneSmCard, { backgroundColor: colors.surface, borderColor: colors.primary + '40', width: width * 0.72, height: h * 0.22 }]} />
      <View style={mockStyles.phoneSmDotsRow}>
        {[0, 1, 2, 3].map((i) => (
          <View key={i} style={[mockStyles.phoneSmDot, { backgroundColor: i === 0 ? colors.primary : colors.textSecondary + '55' }]} />
        ))}
      </View>
    </View>
  );
}

const mockStyles = StyleSheet.create({
  phoneSm: {
    alignItems: 'center', overflow: 'hidden', paddingTop: 8, gap: 5,
    shadowOffset: { width: 0, height: 3 },
  },
  phoneSmNotch: { height: 3, borderRadius: 2, opacity: 0.9 },
  phoneSmBar: { height: 5, borderRadius: 2.5, marginTop: 2 },
  phoneSmLine: { height: 4, borderRadius: 2 },
  phoneSmCard: { borderRadius: 6, borderWidth: 1 },
  phoneSmDotsRow: { flexDirection: 'row', gap: 4, marginTop: 'auto', marginBottom: 8 },
  phoneSmDot: { width: 5, height: 5, borderRadius: 2.5 },
});

// Mockup "Home / Corridas / Carteira / Perfil" que reage instantaneamente ao
// tema ativo (usa `colors` do contexto, não uma cópia).
function MiniInterfacePreview({ colors, t }: { colors: ThemeColors; t: (k: any) => string }) {
  const items: Array<{ key: string; icon: string }> = [
    { key: 'preview.home', icon: '🏠' },
    { key: 'preview.rides', icon: '🚗' },
    { key: 'preview.wallet', icon: '💳' },
    { key: 'preview.profile', icon: '👤' },
  ];
  return (
    <View style={[previewStyles.phone, { backgroundColor: colors.background, borderColor: colors.authBorder }]}>
      <View style={[previewStyles.topBar, { backgroundColor: colors.primary }]} />
      <View style={[previewStyles.body, { backgroundColor: colors.surface }]}>
        <View style={[previewStyles.line, { backgroundColor: colors.text, width: '55%' }]} />
        <View style={[previewStyles.line, { backgroundColor: colors.textSecondary, width: '35%', marginTop: 6 }]} />
        <View style={[previewStyles.card, { backgroundColor: colors.card, borderColor: colors.cardBorder }]} />
      </View>
      <View style={[previewStyles.tabBar, { backgroundColor: colors.surface, borderTopColor: colors.authBorder }]}>
        {items.map((item) => (
          <View key={item.key} style={previewStyles.tabItem}>
            <Text style={previewStyles.tabIcon}>{item.icon}</Text>
            <Text style={[previewStyles.tabLabel, { color: colors.textSecondary }]} numberOfLines={1}>{t(item.key as any)}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const previewStyles = StyleSheet.create({
  phone: {
    borderRadius: 18, borderWidth: 1, overflow: 'hidden',
    shadowColor: '#000', shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.18, shadowRadius: 12, elevation: 4,
  },
  topBar: { height: 10 },
  body: { padding: 16, gap: 4 },
  line: { height: 8, borderRadius: 4 },
  card: { height: 40, borderRadius: 10, borderWidth: 1, marginTop: 10 },
  tabBar: { flexDirection: 'row', borderTopWidth: 1, paddingVertical: 10 },
  tabItem: { flex: 1, alignItems: 'center', gap: 2 },
  tabIcon: { fontSize: 16 },
  tabLabel: { fontSize: 9, fontWeight: '600' },
});

function createStyles(c: ThemeColors, theme: ThemeMode) {
  const textColor = theme === 'gold' ? c.authText : c.text;
  return StyleSheet.create({
    container: { flex: 1 },
    scroll: { paddingHorizontal: 20, paddingTop: LOGO_SAFE_TOP + 28, paddingBottom: 16 },

    hero: { alignItems: 'center', paddingTop: 4 },
    heroArt: { width: 150, height: 150, alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
    heroEyebrow: { fontSize: 10.5, fontWeight: '800', color: c.authTextSecondary, textTransform: 'uppercase', letterSpacing: 1.4 },
    heroName: { fontSize: 28, fontWeight: '800', color: textColor, marginTop: 8, letterSpacing: -0.6 },
    heroDescription: { fontSize: 13, color: c.authTextSecondary, marginTop: 8, textAlign: 'center', lineHeight: 18, maxWidth: 280 },
    heroTags: { fontSize: 10.5, fontWeight: '700', color: c.turquoiseText, marginTop: 14, letterSpacing: 0.4, textTransform: 'uppercase' },

    carousel: { gap: 24, paddingHorizontal: 4, paddingTop: 6, paddingBottom: 2 },
    tile: { alignItems: 'center', width: 96 },
    tileArt: { width: 96, height: 96, alignItems: 'center', justifyContent: 'center' },
    tileCheck: {
      position: 'absolute', top: -2, right: -2, width: 22, height: 22, borderRadius: 11,
      alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: c.background,
    },
    tileLabel: { fontSize: 12.5, fontWeight: '700', color: textColor, marginTop: 10, textAlign: 'center' },
    tileTagDefault: { fontSize: 9.5, fontWeight: '700', color: c.turquoiseText, marginTop: 2, textTransform: 'uppercase', letterSpacing: 0.4 },
    tileTagPremium: { fontSize: 9.5, fontWeight: '700', color: c.starGoldText, marginTop: 2, textTransform: 'uppercase', letterSpacing: 0.4 },

    ghostTile: { alignItems: 'center', width: 96, opacity: 0.65 },
    ghostSwatch: { width: 62, height: 62, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
    ghostIcon: { fontSize: 22 },
    ghostLock: {
      position: 'absolute', bottom: -2, right: 8, width: 20, height: 20, borderRadius: 10,
      backgroundColor: c.authBg, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: c.background,
    },
    ghostCaption: { fontSize: 9.5, fontWeight: '600', color: c.authTextSecondary, marginTop: 2 },

    settingsRow: { flexDirection: 'row', alignItems: 'center' },
    settingsIconWrap: { width: 36, height: 36, borderRadius: 18, backgroundColor: c.turquoise + '1A', alignItems: 'center', justifyContent: 'center' },
    settingsTitle: { fontSize: 14, fontWeight: '700', color: textColor },
    settingsDescription: { fontSize: 12, color: c.authTextSecondary, marginTop: 4, lineHeight: 17 },

    modalPreviewBox: { alignItems: 'center', marginBottom: 8 },
  });
}
