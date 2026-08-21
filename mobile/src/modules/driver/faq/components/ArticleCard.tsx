import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useTheme, ThemeColors } from '@shared/theme';
import { HelpArticle } from '../services/help.service';

interface Props {
  article: HelpArticle;
  categoriaNome?: string;
  onPress: () => void;
  compact?: boolean;
}

export default function ArticleCard({ article, categoriaNome, onPress, compact }: Props) {
  const { colors } = useTheme();
  const s = createStyles(colors);
  return (
    <TouchableOpacity style={[s.card, compact && s.cardCompact]} onPress={onPress} activeOpacity={0.8}>
      {article.destaque && <Text style={s.badge}>★ Destaque</Text>}
      <Text style={s.title} numberOfLines={2}>{article.titulo}</Text>
      {!!article.resumo && <Text style={s.summary} numberOfLines={compact ? 2 : 3}>{article.resumo}</Text>}
      <View style={s.metaRow}>
        {!!categoriaNome && <Text style={s.metaCategory} numberOfLines={1}>{categoriaNome}</Text>}
        <Text style={s.metaViews}>{article.visualizacoesCount} visualizações</Text>
      </View>
    </TouchableOpacity>
  );
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    card: {
      backgroundColor: c.authSurface + 'CC',
      borderRadius: 16, borderWidth: 1, borderColor: c.authBorder,
      padding: 14,
    },
    cardCompact: { width: 240, marginRight: 12 },
    badge: { fontSize: 10, fontWeight: '800', color: c.starGold, marginBottom: 4, textTransform: 'uppercase', letterSpacing: 0.5 },
    title: { fontSize: 14, fontWeight: '700', color: c.text, lineHeight: 19 },
    summary: { fontSize: 12, color: c.authTextSecondary, marginTop: 4, lineHeight: 17 },
    metaRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10 },
    metaCategory: {
      fontSize: 10, fontWeight: '700', color: c.turquoise, textTransform: 'uppercase', letterSpacing: 0.4,
      flexShrink: 1, marginRight: 8,
    },
    metaViews: { fontSize: 10, color: c.authTextSecondary },
  });
}
