import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import { spacing, radius, typography, rideFlowColors, ThemeColors } from '@shared/theme';
import { RideAcceptedParadaDto } from '../types/rideAccepted.types';

// Dinâmica de paradas — sub-estado de EM_ANDAMENTO (ver
// RideLifecycleContainer.tsx phaseFromRide). Card único com duas etapas:
// antes de `chegadaAt` mostra "Cheguei na parada"; depois, troca pra
// "Continuar viagem" (concluir), liberando a próxima parada ou o destino
// final. Mesma paleta fixa dos irmãos (ArrivedCard/EnRouteCard) — não migrei
// tema aqui, não foi pedido pra este card específico.
export default function ParadaCard({
  parada, index, total, pertoDaParada, confirmando, onChegar, onConcluir,
}: {
  parada: RideAcceptedParadaDto;
  index: number;
  total: number;
  pertoDaParada: boolean;
  confirmando: boolean;
  onChegar: () => void;
  onConcluir: () => void;
}) {
  const colors = rideFlowColors;
  const s = createStyles(colors);
  const chegou = !!parada.chegadaAt;

  return (
    <View style={s.card}>
      <View style={s.headerRow}>
        <View style={s.badge}><Text style={s.badgeText}>{index + 1}</Text></View>
        <View style={{ flex: 1 }}>
          <Text style={s.title}>Parada {index + 1} de {total}</Text>
          <Text style={s.subtitle}>{chegou ? 'Aguardando você continuar' : pertoDaParada ? 'Você está perto da parada' : 'A caminho da parada'}</Text>
        </View>
      </View>

      <View style={s.addrRow}>
        <View style={[s.dot, { backgroundColor: colors.warning }]} />
        <Text style={s.addrText} numberOfLines={2}>{parada.endereco}</Text>
      </View>

      <TouchableOpacity
        style={s.primaryBtn}
        onPress={chegou ? onConcluir : onChegar}
        disabled={confirmando}
        activeOpacity={0.85}
      >
        {confirmando
          ? <ActivityIndicator color={colors.textInverse} />
          : <Text style={s.primaryBtnText}>{chegou ? 'Continuar viagem' : 'Cheguei na parada'}</Text>}
      </TouchableOpacity>
    </View>
  );
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    card: {
      backgroundColor: c.authSurface, borderRadius: radius.xxl,
      borderWidth: 1, borderColor: c.authBorder, padding: spacing.lg,
      shadowColor: '#000', shadowOffset: { width: 0, height: 12 }, shadowOpacity: 0.3, shadowRadius: 20, elevation: 16,
    },
    headerRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.sm },
    badge: {
      width: 36, height: 36, borderRadius: 18, backgroundColor: c.warning + '22',
      alignItems: 'center', justifyContent: 'center',
    },
    badgeText: { fontSize: typography.fontSize.sm, fontWeight: typography.fontWeight.extraBold, color: c.warning },
    title: { fontSize: typography.fontSize.md, fontWeight: typography.fontWeight.extraBold, color: c.text },
    subtitle: { fontSize: typography.fontSize.xs, color: c.textSecondary, marginTop: 1 },
    addrRow: {
      flexDirection: 'row', alignItems: 'flex-start', gap: spacing.xs,
      backgroundColor: c.card, borderRadius: radius.md, borderWidth: 1, borderColor: c.cardBorder,
      paddingHorizontal: spacing.sm, paddingVertical: spacing.sm, marginBottom: spacing.md,
    },
    dot: { width: 8, height: 8, borderRadius: 4, marginTop: 4 },
    addrText: { flex: 1, fontSize: typography.fontSize.sm, color: c.text },
    primaryBtn: {
      backgroundColor: c.primary, borderRadius: radius.md, paddingVertical: spacing.sm + 4,
      alignItems: 'center',
    },
    primaryBtnText: { fontSize: typography.fontSize.sm, fontWeight: typography.fontWeight.extraBold, color: c.textInverse },
  });
}
