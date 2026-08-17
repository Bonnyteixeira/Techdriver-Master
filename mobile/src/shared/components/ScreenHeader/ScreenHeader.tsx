import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useTheme, ThemeColors } from '@shared/theme';

interface Props {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  right?: React.ReactNode;
}

// Header "flutuante" — vive DENTRO do conteúdo rolável (depois de
// `paddingTop: LOGO_SAFE_TOP`), nunca como barra opaca fixa no topo. Uma
// barra opaca ali cobriria a logomarca do background (Background-Dark/
// Light/Gold.png) — mesmo raciocínio já usado no StepHeader do wizard de
// cadastro, só que genérico (título + voltar + ação opcional) pras telas de
// menu que não são um wizard.
export default function ScreenHeader({ title, subtitle, onBack, right }: Props) {
  const { colors } = useTheme();
  const s = createStyles(colors);
  return (
    <View style={s.row}>
      {onBack ? (
        <TouchableOpacity
          style={s.backBtn}
          onPress={onBack}
          activeOpacity={0.8}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Text style={s.backIcon}>‹</Text>
        </TouchableOpacity>
      ) : (
        <View style={s.backBtn} />
      )}
      <View style={s.titleWrap}>
        <Text style={s.title} numberOfLines={1}>{title}</Text>
        {subtitle ? <Text style={s.subtitle} numberOfLines={1}>{subtitle}</Text> : null}
      </View>
      <View style={s.rightSlot}>{right}</View>
    </View>
  );
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', marginBottom: 18 },
    backBtn: {
      width: 40, height: 40, borderRadius: 20,
      alignItems: 'center', justifyContent: 'center',
      backgroundColor: c.authSurface + 'B3',
      borderWidth: 1, borderColor: c.authBorder,
    },
    backIcon: { fontSize: 24, color: c.text, lineHeight: 26, marginLeft: -1 },
    titleWrap: { flex: 1, paddingHorizontal: 12 },
    title: { fontSize: 19, fontWeight: '800', color: c.text, letterSpacing: -0.3 },
    subtitle: { fontSize: 12, color: c.authTextSecondary, marginTop: 2 },
    rightSlot: { minWidth: 40, alignItems: 'flex-end' },
  });
}
