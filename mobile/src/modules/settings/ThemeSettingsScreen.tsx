import React, { useMemo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  StatusBar,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useTheme } from '@shared/theme/useTheme';
import { ThemeColors } from '@shared/theme/themes/types';
import { ThemeMode } from '@shared/theme/themes/types';

interface ThemeOption {
  mode: ThemeMode;
  icon: string;
  label: string;
  description: string;
}

const THEME_OPTIONS: ThemeOption[] = [
  {
    mode: 'light',
    icon: '☀️',
    label: 'Light',
    description: 'Fundo claro, textos escuros',
  },
  {
    mode: 'dark',
    icon: '🌙',
    label: 'Dark Blue',
    description: 'Tema padrão — visual tecnológico',
  },
  {
    mode: 'gold',
    icon: '🟡',
    label: 'Gold Premium',
    description: 'Fundo preto com detalhes dourados',
  },
];

export default function ThemeSettingsScreen() {
  const navigation = useNavigation();
  const { theme, setTheme, colors } = useTheme();

  const s = useMemo(() => createStyles(colors), [colors]);

  return (
    <SafeAreaView style={s.safeArea}>
      <StatusBar
        barStyle={theme === 'light' ? 'dark-content' : 'light-content'}
        backgroundColor={colors.background}
      />

      <View style={s.header}>
        <TouchableOpacity style={s.backBtn} onPress={() => navigation.goBack()}>
          <Text style={s.backIcon}>{'<'}</Text>
        </TouchableOpacity>
        <Text style={s.headerTitle}>Aparência</Text>
      </View>

      <View style={s.content}>
        <Text style={s.sectionLabel}>Selecione o tema</Text>

        {THEME_OPTIONS.map((option) => {
          const active = theme === option.mode;
          return (
            <TouchableOpacity
              key={option.mode}
              style={[s.card, active && s.cardActive]}
              activeOpacity={0.75}
              onPress={() => setTheme(option.mode)}
            >
              <Text style={s.cardIcon}>{option.icon}</Text>
              <View style={s.cardText}>
                <Text style={[s.cardLabel, active && s.cardLabelActive]}>
                  {option.label}
                </Text>
                <Text style={s.cardDescription}>{option.description}</Text>
              </View>
              <View style={[s.radio, active && s.radioActive]}>
                {active && <View style={s.radioDot} />}
              </View>
            </TouchableOpacity>
          );
        })}
      </View>
    </SafeAreaView>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: colors.background,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 16,
      paddingVertical: 14,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    backBtn: {
      padding: 4,
      marginRight: 12,
    },
    backIcon: {
      fontSize: 20,
      color: colors.text,
      fontWeight: '600',
    },
    headerTitle: {
      fontSize: 18,
      fontWeight: '700',
      color: colors.text,
    },
    content: {
      flex: 1,
      paddingHorizontal: 16,
      paddingTop: 24,
    },
    sectionLabel: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.textSecondary,
      letterSpacing: 0.5,
      textTransform: 'uppercase',
      marginBottom: 16,
    },
    card: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.surface,
      borderRadius: 12,
      padding: 16,
      marginBottom: 12,
      borderWidth: 1.5,
      borderColor: colors.cardBorder,
    },
    cardActive: {
      borderColor: colors.primary,
    },
    cardIcon: {
      fontSize: 28,
      marginRight: 14,
    },
    cardText: {
      flex: 1,
    },
    cardLabel: {
      fontSize: 16,
      fontWeight: '600',
      color: colors.text,
      marginBottom: 2,
    },
    cardLabelActive: {
      color: colors.primary,
    },
    cardDescription: {
      fontSize: 13,
      color: colors.textSecondary,
    },
    radio: {
      width: 22,
      height: 22,
      borderRadius: 11,
      borderWidth: 2,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    radioActive: {
      borderColor: colors.primary,
    },
    radioDot: {
      width: 10,
      height: 10,
      borderRadius: 5,
      backgroundColor: colors.primary,
    },
  });
}
