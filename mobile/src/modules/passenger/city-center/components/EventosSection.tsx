import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Linking } from 'react-native';
import { CalendarClock, Mic2, Trophy, Building2, MapPin } from 'lucide-react-native';
import { ThemeColors } from '@shared/theme';
import { UrbanEvent } from '../city-center.service';

const TIPO_ICON: Record<string, typeof Mic2> = {
  SHOW: Mic2, ESPORTIVO: Trophy, CONGRESSO: Building2, FEIRA: Building2, EXPOSICAO: Building2, FESTA_REGIONAL: Mic2,
};
const IMPACTO_LABEL: Record<string, string> = { BAIXO: 'Baixo', MEDIO: 'Médio', ALTO: 'Alto', MUITO_ALTO: 'Muito Alto' };

function formatarPeriodo(dataInicio: string, dataFim: string): string {
  const inicio = new Date(dataInicio);
  const hoje = new Date();
  const mesmoDia = inicio.toDateString() === hoje.toDateString();
  if (mesmoDia) return 'Hoje';
  return `${inicio.toLocaleDateString('pt-BR')} até ${new Date(dataFim).toLocaleDateString('pt-BR')}`;
}

interface Props {
  eventos: UrbanEvent[];
  colors: ThemeColors;
}

export default function EventosSection({ eventos, colors }: Props) {
  const s = createStyles(colors);

  const impactoColor = (impacto: string) =>
    impacto === 'BAIXO' ? colors.authTextSecondary : impacto === 'MEDIO' ? colors.warning : colors.error;

  return (
    <View style={s.card}>
      <View style={s.headerRow}><CalendarClock size={16} color={colors.turquoise} /><Text style={s.headerTitle}>Eventos da Cidade</Text></View>

      {eventos.length === 0 ? (
        <Text style={s.emptyText}>Nenhum evento programado no momento.</Text>
      ) : (
        eventos.map((ev, i) => {
          const Icon = TIPO_ICON[ev.tipo] ?? MapPin;
          const temCoords = ev.lat != null && ev.lng != null;
          return (
            <TouchableOpacity
              key={ev.id}
              activeOpacity={temCoords ? 0.7 : 1}
              disabled={!temCoords}
              onPress={() => temCoords && Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${ev.lat},${ev.lng}`).catch(() => {})}
              style={[s.row, i < eventos.length - 1 && s.rowBorder]}
            >
              <View style={s.rowIcon}><Icon size={17} color={colors.turquoise} /></View>
              <View style={{ flex: 1 }}>
                <Text style={s.rowTitle}>{ev.nome}</Text>
                <Text style={s.rowSub}>{formatarPeriodo(ev.dataInicio, ev.dataFim)}{ev.local ? ` · ${ev.local}` : ''}</Text>
              </View>
              <View style={[s.badge, { backgroundColor: impactoColor(ev.impactoEsperado) + '20', borderColor: impactoColor(ev.impactoEsperado) + '50' }]}>
                <Text style={[s.badgeText, { color: impactoColor(ev.impactoEsperado) }]}>{IMPACTO_LABEL[ev.impactoEsperado]}</Text>
              </View>
            </TouchableOpacity>
          );
        })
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
    headerRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
    headerTitle: { fontSize: 12, fontWeight: '700', color: c.text, textTransform: 'uppercase', letterSpacing: 0.6 },
    emptyText: { fontSize: 12.5, color: c.authTextSecondary, marginTop: 8 },
    row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
    rowBorder: { borderBottomWidth: 1, borderBottomColor: c.authBorder },
    rowIcon: { width: 36, height: 36, borderRadius: 12, backgroundColor: c.turquoise + '18', alignItems: 'center', justifyContent: 'center' },
    rowTitle: { fontSize: 13.5, fontWeight: '700', color: c.text },
    rowSub: { fontSize: 11.5, color: c.authTextSecondary, marginTop: 2 },
    badge: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 },
    badgeText: { fontSize: 10, fontWeight: '700' },
  });
}
