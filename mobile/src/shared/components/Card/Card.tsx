import React from 'react';
import { View, Text, StyleSheet, ViewStyle, StyleProp } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { LucideIcon } from 'lucide-react-native';
import { useTheme, ThemeColors } from '@shared/theme';

interface CardProps {
  children: React.ReactNode;
  tint?: string;
  hero?: boolean;
  noPadding?: boolean;
  style?: StyleProp<ViewStyle>;
}

// Card "premium" — substitui o antigo `authSurface` sólido + borda 1px reta
// usado nas telas de menu (achado real: usuário rejeitou o resultado
// chamando de "muito feio"). Superfície semi-translúcida (deixa o
// background/logo respirar atrás), borda quase invisível, sombra suave e um
// tingimento em gradiente (`tint`) no canto superior — sem depender de
// expo-blur (não instalado no projeto) pra sugerir profundidade "vidro".
// `noPadding`: o `content` interno some (0 padding) — usado quando o próprio
// conteúdo já controla seu espaçamento (ex.: card de lista com zonas
// internas distintas, como o card de corrida do Histórico).
export default function Card({ children, tint, hero, noPadding, style }: CardProps) {
  const { colors } = useTheme();
  const s = createStyles(colors);
  return (
    <View style={[hero ? s.hero : s.card, style]}>
      {tint && (
        <LinearGradient
          colors={[tint + '3D', tint + '00']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFillObject}
        />
      )}
      <View style={noPadding ? undefined : s.content}>{children}</View>
    </View>
  );
}

export function CardHeader({ icon: Icon, title, tint }: { icon: LucideIcon; title: string; tint: string }) {
  const { colors } = useTheme();
  const s = createStyles(colors);
  return (
    <View style={s.headerRow}>
      <View style={[s.iconBadge, { backgroundColor: tint + '22', borderColor: tint + '45' }]}>
        <Icon size={15} color={tint} />
      </View>
      <Text style={s.headerTitle}>{title}</Text>
    </View>
  );
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    card: {
      borderRadius: 20,
      backgroundColor: c.authSurface + 'A8',
      marginBottom: 12,
      overflow: 'hidden',
      shadowColor: '#000', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.18, shadowRadius: 14, elevation: 4,
    },
    hero: {
      borderRadius: 24,
      backgroundColor: c.authSurface + 'B8',
      marginBottom: 12,
      overflow: 'hidden',
      shadowColor: '#000', shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.24, shadowRadius: 20, elevation: 6,
    },
    content: { padding: 16 },
    headerRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 },
    iconBadge: {
      width: 30, height: 30, borderRadius: 10,
      borderWidth: 1, alignItems: 'center', justifyContent: 'center',
    },
    headerTitle: {
      fontSize: 12, fontWeight: '700', color: c.text,
      textTransform: 'uppercase', letterSpacing: 0.6,
    },
  });
}
