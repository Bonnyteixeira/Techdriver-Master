import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useTheme, useThemedStyles } from '@shared/theme';
import { ThemeColors } from '@shared/theme';

interface Props {
  title: string;
  subtitle?: string;
  children?: React.ReactNode;
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: c.authBg },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 16,
      paddingVertical: 14,
      borderBottomWidth: 1,
      borderBottomColor: c.authBorder,
    },
    backBtn: { width: 40, alignItems: 'center' },
    backArrow: { fontSize: 28, color: c.turquoiseText, lineHeight: 32, fontWeight: '300' },
    title: {
      flex: 1, textAlign: 'center',
      fontSize: 17, fontWeight: '700', color: c.authText,
    },
    body: { flex: 1 },
    placeholder: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
    badge: {
      width: 72, height: 72, borderRadius: 36,
      backgroundColor: c.authSurface,
      borderWidth: 1.5, borderColor: c.authBorder,
      alignItems: 'center', justifyContent: 'center',
      marginBottom: 20,
    },
    badgeIcon: { fontSize: 30, color: c.turquoiseText },
    placeholderTitle: { fontSize: 20, fontWeight: '700', color: c.authText, marginBottom: 8 },
    placeholderSub: { fontSize: 14, color: c.authTextSecondary },
  });
}

export default function ScreenShell({ title, children }: Props) {
  const navigation = useNavigation<any>();
  const s = useThemedStyles(createStyles);
  const { colors, theme } = useTheme();
  // Gold: container é authBg (claro/creme), sem ScreenBackground — texto
  // dourado fica ilegível ali.
  const accentText = theme === 'gold' ? colors.authText : colors.turquoise;

  return (
    <SafeAreaView style={s.container} edges={['top', 'bottom']}>
      <View style={s.header}>
        <TouchableOpacity style={s.backBtn} onPress={() => navigation.goBack()} activeOpacity={0.7}>
          <Text style={[s.backArrow, { color: accentText }]}>‹</Text>
        </TouchableOpacity>
        <Text style={s.title}>{title}</Text>
        <View style={s.backBtn} />
      </View>

      <View style={s.body}>
        {children ?? (
          <View style={s.placeholder}>
            <View style={s.badge}>
              <Text style={[s.badgeIcon, { color: accentText }]}>⚙</Text>
            </View>
            <Text style={s.placeholderTitle}>{title}</Text>
            <Text style={s.placeholderSub}>Em desenvolvimento</Text>
          </View>
        )}
      </View>
    </SafeAreaView>
  );
}
