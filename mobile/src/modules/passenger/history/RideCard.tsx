import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { ArrowRight, ChevronRight } from 'lucide-react-native';
import { useTheme, ThemeColors } from '@shared/theme';
import { RideCardData } from './history.types';

const STATUS_LABEL: Record<string, string> = { FINALIZADA: 'Concluída', CANCELADA: 'Cancelada' };

const fmtMoeda = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const fmtDataCurta = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }) : '—');

interface Props {
  ride: RideCardData;
  onPress: (id: string) => void;
}

// Linha de extrato (sem card pesado, sem borda, sem sombra) — mesma
// filosofia visual já usada no Histórico do Motorista, mas aqui é só o item
// da LISTA: o toque leva pra Tela de Detalhes da Corrida (não expande
// inline), decisão combinada pra este módulo por serem menus/públicos
// diferentes e o passageiro precisar de bem mais ações do que o extrato
// somente-leitura do motorista.
function RideCard({ ride, onPress }: Props) {
  const { colors } = useTheme();
  const s = createStyles(colors);
  const cancelada = ride.status === 'CANCELADA';
  const statusColor = cancelada ? colors.error : colors.success;

  return (
    <TouchableOpacity activeOpacity={0.6} onPress={() => onPress(ride.id)} style={s.row}>
      <View style={{ flex: 1 }}>
        <View style={s.topRow}>
          <Text style={s.dateText}>{fmtDataCurta(ride.dataReferencia)} · {ride.horaTexto}</Text>
          <View style={s.statusWrap}>
            <View style={[s.statusDot, { backgroundColor: statusColor }]} />
            <Text style={[s.statusText, { color: statusColor }]}>{STATUS_LABEL[ride.status] ?? ride.status}</Text>
          </View>
        </View>

        <View style={s.routeRow}>
          <Text style={s.routeText} numberOfLines={1}>{ride.origemEndereco}</Text>
          <ArrowRight size={11} color={colors.authPlaceholder} style={{ marginHorizontal: 6 }} />
          <Text style={s.routeText} numberOfLines={1}>{ride.destinoEndereco}</Text>
        </View>

        <Text style={s.infoLine} numberOfLines={1}>
          {[ride.categoriaNome, ride.km].filter(Boolean).join('   ·   ')}
        </Text>
      </View>

      <View style={s.trailing}>
        {cancelada ? (
          <Text style={s.canceladaText}>Sem cobrança</Text>
        ) : (
          <Text style={s.valueText}>{fmtMoeda(ride.valorTotal)}</Text>
        )}
        <ChevronRight size={16} color={colors.authPlaceholder} />
      </View>
    </TouchableOpacity>
  );
}

export default React.memo(RideCard);

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center' },
    topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    dateText: { fontSize: 11.5, color: c.authPlaceholder, fontWeight: '600' },
    statusWrap: { flexDirection: 'row', alignItems: 'center' },
    statusDot: { width: 6, height: 6, borderRadius: 3, marginRight: 6 },
    statusText: { fontSize: 10.5, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.4 },

    routeRow: { flexDirection: 'row', alignItems: 'center', marginTop: 8 },
    routeText: { fontSize: 13.5, color: c.text, fontWeight: '600', flexShrink: 1 },

    infoLine: { fontSize: 11.5, color: c.authTextSecondary, marginTop: 6 },

    trailing: { alignItems: 'flex-end', marginLeft: 12, gap: 4 },
    valueText: { fontSize: 15, fontWeight: '800', color: c.text, fontVariant: ['tabular-nums'] },
    canceladaText: { fontSize: 11, color: c.authPlaceholder, fontStyle: 'italic' },
  });
}
