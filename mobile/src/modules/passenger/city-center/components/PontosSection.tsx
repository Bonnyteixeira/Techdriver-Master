import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Linking } from 'react-native';
import { MapPinned } from 'lucide-react-native';
import { ThemeColors } from '@shared/theme';
import { StrategicPoint } from '../city-center.service';
import { TIPO_PONTO_LABEL, iconeDoPonto } from './pontoIcon';

interface Props {
  pontos: StrategicPoint[];
  colors: ThemeColors;
}

// "Ao clicar: Abre detalhes" — sem uma tela de mapa própria, o detalhe útil é
// abrir o app de mapas nativo do aparelho na coordenada real do ponto.
export default function PontosSection({ pontos, colors }: Props) {
  const s = createStyles(colors);

  return (
    <View style={s.card}>
      <View style={s.headerRow}><MapPinned size={16} color={colors.turquoise} /><Text style={s.headerTitle}>Pontos Estratégicos</Text></View>

      {pontos.length === 0 ? (
        <Text style={s.emptyText}>Nenhum ponto estratégico cadastrado para esta região ainda.</Text>
      ) : (
        <View style={s.grid}>
          {pontos.map((p) => {
            const Icon = iconeDoPonto(p.tipo);
            return (
              <TouchableOpacity
                key={p.id}
                style={s.item}
                activeOpacity={0.75}
                onPress={() => Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lng}`).catch(() => {})}
              >
                <View style={s.itemIcon}><Icon size={18} color={colors.turquoise} /></View>
                <Text style={s.itemName} numberOfLines={1}>{p.nome}</Text>
                <Text style={s.itemTipo}>{TIPO_PONTO_LABEL[p.tipo] ?? p.tipo}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      )}
    </View>
  );
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    card: {
      backgroundColor: c.authSurface + 'CC', borderRadius: 20, borderWidth: 1, borderColor: c.authBorder,
      padding: 16, marginBottom: 16,
    },
    headerRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
    headerTitle: { fontSize: 12, fontWeight: '700', color: c.text, textTransform: 'uppercase', letterSpacing: 0.6 },
    emptyText: { fontSize: 12.5, color: c.authTextSecondary },
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    item: {
      width: '31%', backgroundColor: c.authBg, borderRadius: 14, borderWidth: 1, borderColor: c.authBorder,
      padding: 10, alignItems: 'center',
    },
    itemIcon: { width: 34, height: 34, borderRadius: 17, backgroundColor: c.turquoise + '18', alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
    itemName: { fontSize: 11.5, fontWeight: '700', color: c.text, textAlign: 'center' },
    itemTipo: { fontSize: 9.5, color: c.authTextSecondary, marginTop: 2, textAlign: 'center' },
  });
}
