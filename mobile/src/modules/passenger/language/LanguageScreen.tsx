import React, { useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useThemedStyles, ThemeColors } from '@shared/theme';
import DevNavBar from '@shared/components/DevNavBar/DevNavBar';
import { Routes } from '@navigation/routes';

type Language = { code: string; name: string; nativeName: string; flag: string };

const LANGUAGES: Language[] = [
  { code: 'pt-BR', name: 'Português', nativeName: 'Português (Brasil)', flag: '🇧🇷' },
  { code: 'en-US', name: 'Inglês', nativeName: 'English (US)', flag: '🇺🇸' },
  { code: 'es-ES', name: 'Espanhol', nativeName: 'Español', flag: '🇪🇸' },
  { code: 'fr-FR', name: 'Francês', nativeName: 'Français', flag: '🇫🇷' },
  { code: 'de-DE', name: 'Alemão', nativeName: 'Deutsch', flag: '🇩🇪' },
  { code: 'it-IT', name: 'Italiano', nativeName: 'Italiano', flag: '🇮🇹' },
];

export default function LanguageScreen() {
  const navigation = useNavigation<any>();
  const s = useThemedStyles(createStyles);
  const [selected, setSelected] = useState('pt-BR');
  const [saved, setSaved] = useState(false);

  const handleSelect = (code: string) => {
    setSelected(code);
    setSaved(false);
  };

  const handleSave = () => {
    setSaved(true);
    setTimeout(() => navigation.goBack(), 700);
  };

  return (
    <SafeAreaView style={s.container}>
      <View style={s.header}>
        <TouchableOpacity style={s.backBtn} onPress={() => navigation.goBack()} activeOpacity={0.7}>
          <Text style={s.backArrow}>‹</Text>
        </TouchableOpacity>
        <Text style={s.title}>Idioma</Text>
        <View style={s.backBtn} />
      </View>

      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
        <Text style={s.subtitle}>Escolha o idioma do aplicativo</Text>

        <View style={s.card}>
          {LANGUAGES.map((lang, i) => {
            const isSelected = selected === lang.code;
            return (
              <TouchableOpacity
                key={lang.code}
                style={[s.langRow, i < LANGUAGES.length - 1 && s.rowBorder, isSelected && s.langRowSelected]}
                onPress={() => handleSelect(lang.code)}
                activeOpacity={0.75}
              >
                <Text style={s.langFlag}>{lang.flag}</Text>
                <View style={s.langInfo}>
                  <Text style={[s.langName, isSelected && s.langNameSelected]}>{lang.name}</Text>
                  <Text style={s.langNative}>{lang.nativeName}</Text>
                </View>
                <View style={[s.radio, isSelected && s.radioSelected]}>
                  {isSelected && <View style={s.radioDot} />}
                </View>
              </TouchableOpacity>
            );
          })}
        </View>

        <View style={s.footer}>
          <TouchableOpacity
            style={[s.saveBtn, saved && s.saveBtnDone]}
            onPress={handleSave}
            activeOpacity={0.85}
          >
            <Text style={s.saveBtnText}>{saved ? 'Salvo ✓' : 'Confirmar idioma'}</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>

      <DevNavBar
        label="Idioma"
        onPrev={() => navigation.navigate(Routes.PASSENGER_HOME)}
        onNext={() => navigation.navigate(Routes.PASSENGER_HOME)}
      />
    </SafeAreaView>
  );
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: c.authBg },
    header: {
      flexDirection: 'row', alignItems: 'center',
      paddingHorizontal: 16, paddingVertical: 14,
      borderBottomWidth: 1, borderBottomColor: c.authBorder,
    },
    backBtn: { width: 40, alignItems: 'center' },
    backArrow: { fontSize: 28, color: c.turquoise, lineHeight: 32, fontWeight: '300' },
    title: { flex: 1, textAlign: 'center', fontSize: 17, fontWeight: '700', color: c.text },

    scroll: { padding: 20, paddingBottom: 40 },
    subtitle: { fontSize: 14, color: c.authTextSecondary, marginBottom: 20, lineHeight: 21 },

    card: {
      backgroundColor: c.authSurface,
      borderRadius: 16, borderWidth: 1, borderColor: c.authBorder, overflow: 'hidden',
    },
    langRow: {
      flexDirection: 'row', alignItems: 'center',
      paddingHorizontal: 16, paddingVertical: 14,
    },
    langRowSelected: { backgroundColor: c.turquoise + '0C' },
    rowBorder: { borderBottomWidth: 1, borderBottomColor: c.authBorder },
    langFlag: { fontSize: 26, marginRight: 14 },
    langInfo: { flex: 1 },
    langName: { fontSize: 15, fontWeight: '600', color: c.text, marginBottom: 2 },
    langNameSelected: { color: c.turquoise },
    langNative: { fontSize: 12, color: c.authTextSecondary },
    radio: {
      width: 22, height: 22, borderRadius: 11,
      borderWidth: 2, borderColor: c.authBorder,
      alignItems: 'center', justifyContent: 'center',
    },
    radioSelected: { borderColor: c.turquoise },
    radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: c.turquoise },

    footer: { marginTop: 28 },
    saveBtn: {
      backgroundColor: c.turquoise, borderRadius: 14,
      paddingVertical: 16, alignItems: 'center',
      shadowColor: c.turquoise, shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.35, shadowRadius: 12, elevation: 8,
    },
    saveBtnDone: { opacity: 0.7 },
    saveBtnText: { fontSize: 16, fontWeight: '700', color: c.black },
  });
}
