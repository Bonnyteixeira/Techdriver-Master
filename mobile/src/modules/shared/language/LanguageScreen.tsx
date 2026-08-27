import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { Check } from 'lucide-react-native';
import { useTheme, ThemeColors, ThemeMode } from '@shared/theme';
import { ScreenBackground, ScreenHeader, LOGO_SAFE_TOP } from '@shared/components';
import ScreenModal from '@shared/components/Modal/Modal';
import { useLanguage } from '@core/localization/LanguageContext';
import { translate, TranslationKey } from '@core/localization/i18n';
import { AppLanguage } from '@core/localization/language.service';

const PREVIEW_KEYS: TranslationKey[] = ['preview.home', 'preview.rides', 'preview.wallet', 'preview.profile'];

export default function LanguageScreen() {
  const navigation = useNavigation<any>();
  const { colors, theme } = useTheme();
  const s = createStyles(colors, theme);
  const { language, availableLanguages, loadingLanguages, t, setLanguage, changing } = useLanguage();

  const [pendente, setPendente] = useState<AppLanguage | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  const atual = availableLanguages.find((l) => l.codigo === language);

  const confirmarTroca = async () => {
    if (!pendente) return;
    const codigo = pendente.codigo;
    setPendente(null);
    setErro(null);
    try {
      await setLanguage(codigo);
    } catch {
      setErro(t('language.errorSaving'));
    }
  };

  return (
    <ScreenBackground>
      <SafeAreaView style={s.container}>
        <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
          <ScreenHeader title={t('language.title')} subtitle={t('language.subtitle')} onBack={() => navigation.goBack()} />

          <Text style={s.sectionLabel}>{t('language.currentLanguage')}</Text>
          <View style={s.currentCard}>
            <Text style={s.currentFlag}>{atual?.bandeira ?? '🌐'}</Text>
            <View style={{ flex: 1 }}>
              <Text style={s.currentName}>{atual?.nome ?? language}</Text>
              <Text style={s.currentCode}>{language}</Text>
            </View>
          </View>

          {erro && <Text style={s.errorText}>{erro}</Text>}

          <Text style={s.sectionLabel}>{t('language.available')}</Text>
          {loadingLanguages ? (
            <View style={s.centerBox}><ActivityIndicator color={colors.turquoise} /></View>
          ) : availableLanguages.length === 0 ? (
            <Text style={s.errorText}>{t('language.errorLoading')}</Text>
          ) : (
            <View style={s.card}>
              {availableLanguages.map((lang, i) => {
                const isSelected = lang.codigo === language;
                return (
                  <TouchableOpacity
                    key={lang.id}
                    style={[s.langRow, i < availableLanguages.length - 1 && s.rowBorder, isSelected && s.langRowSelected]}
                    onPress={() => !isSelected && setPendente(lang)}
                    activeOpacity={0.75}
                    disabled={changing}
                  >
                    <Text style={s.langFlag}>{lang.bandeira}</Text>
                    <View style={s.langInfo}>
                      <Text style={[s.langName, isSelected && s.langNameSelected]}>{lang.nome}</Text>
                      <Text style={s.langCode}>{lang.codigo}</Text>
                    </View>
                    {isSelected ? (
                      <View style={s.checkWrap}><Check size={14} color={colors.black} /></View>
                    ) : (
                      <View style={s.radio} />
                    )}
                  </TouchableOpacity>
                );
              })}
            </View>
          )}

          <View style={{ height: 24 }} />
        </ScrollView>

        <ScreenModal
          visible={!!pendente}
          title={t('language.confirmTitle')}
          message={t('language.confirmMessage')}
          onClose={() => setPendente(null)}
          onConfirm={confirmarTroca}
          confirmLabel={t('language.confirmButton')}
          cancelLabel={t('common.cancel')}
        >
          {pendente && (
            <View style={s.previewBox}>
              <Text style={s.previewLabel}>{translate(pendente.codigo, 'language.preview')}</Text>
              <View style={s.previewRow}>
                {PREVIEW_KEYS.map((key) => (
                  <View key={key} style={s.previewChip}>
                    <Text style={s.previewChipText}>{translate(pendente.codigo, key)}</Text>
                  </View>
                ))}
              </View>
            </View>
          )}
        </ScreenModal>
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
    centerBox: { paddingVertical: 30, alignItems: 'center' },

    sectionLabel: {
      fontSize: 11, fontWeight: '700', color: c.authTextSecondary,
      textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 10, marginTop: 18,
    },

    currentCard: {
      flexDirection: 'row', alignItems: 'center', gap: 14,
      backgroundColor: c.turquoise + '14', borderWidth: 1, borderColor: c.turquoise + '55',
      borderRadius: 16, padding: 16,
    },
    currentFlag: { fontSize: 30 },
    currentName: { fontSize: 15, fontWeight: '700', color: textColor },
    currentCode: { fontSize: 12, color: c.authTextSecondary, marginTop: 2 },

    errorText: { fontSize: 12, color: c.error, marginTop: 8 },

    card: {
      backgroundColor: c.authSurface + 'CC',
      borderRadius: 16, borderWidth: 1, borderColor: c.authBorder, overflow: 'hidden',
    },
    langRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 14 },
    langRowSelected: { backgroundColor: c.turquoise + '0C' },
    rowBorder: { borderBottomWidth: 1, borderBottomColor: c.authBorder },
    langFlag: { fontSize: 24, marginRight: 14 },
    langInfo: { flex: 1 },
    langName: { fontSize: 14, fontWeight: '600', color: textColor },
    langNameSelected: { color: accentText },
    langCode: { fontSize: 11, color: c.authTextSecondary, marginTop: 2 },
    radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: c.authBorder },
    checkWrap: { width: 20, height: 20, borderRadius: 10, backgroundColor: c.turquoise, alignItems: 'center', justifyContent: 'center' },

    previewBox: { marginBottom: 8 },
    previewLabel: { fontSize: 11, fontWeight: '700', color: c.authTextSecondary, textTransform: 'uppercase', letterSpacing: 0.6, marginBottom: 8 },
    previewRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    previewChip: { backgroundColor: c.authBg, borderWidth: 1, borderColor: c.authBorder, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
    previewChipText: { fontSize: 12, fontWeight: '600', color: textColor },
  });
}
