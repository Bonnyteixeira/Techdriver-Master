import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView } from 'react-native';
import { spacing, radius, typography, rideFlowColors, ThemeColors } from '@shared/theme';
import { ServiceIcon } from '@shared/components';
import { RideAcceptedDto } from '../types/rideAccepted.types';

function formatBRL(value: number | null | undefined): string {
  return `R$ ${(value ?? 0).toFixed(2).replace('.', ',')}`;
}

// Estado 07 — Corrida em Andamento. Tela prioriza o mapa (ver
// RideLifecycleContainer) — este é só o card compacto inferior. Distância/
// tempo são a mesma estimativa (haversine) já calculada pelo backend na
// aceitação, rotulada como estimativa — não há roteamento real (Google
// Directions) decrementando ao vivo no backend hoje, então nunca fingimos um
// "restante" que na verdade não está sendo recalculado a cada segundo.
export default function RideInProgressCard({
  ride, onFinalizarAgora,
}: {
  ride: RideAcceptedDto;
  onFinalizarAgora: () => void;
}) {
  const colors = rideFlowColors;
  const s = createStyles(colors);

  return (
    <View style={s.card}>
      <View style={s.routeRow}>
        <View style={[s.dot, { backgroundColor: colors.primary }]} />
        <Text style={s.destText} numberOfLines={1}>{ride.destinoEndereco}</Text>
        <Text style={s.valueText}>{formatBRL(ride.financeiro.total)}</Text>
      </View>

      <View style={s.metricsRow}>
        <Text style={s.metricText}>~{(ride.metricas.distanciaCorridaKm ?? 0).toFixed(1).replace('.', ',')}km até o destino</Text>
        <Text style={s.metricSep}>·</Text>
        <Text style={s.metricText}>~{ride.metricas.tempoCorridaMin ?? 0} min estimados</Text>
      </View>

      {ride.servicos.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.servicesRow} contentContainerStyle={{ gap: spacing.xs }}>
          {ride.servicos.map((serv) => (
            <View key={serv.id} style={s.serviceChip}>
              <ServiceIcon name={serv.icone} size={13} color={colors.primary} />
              <Text style={s.serviceChipText}>{serv.nome}</Text>
              <Text style={s.serviceChipValue}>+{formatBRL(serv.valorAdicional)}</Text>
            </View>
          ))}
        </ScrollView>
      )}

      <TouchableOpacity style={s.finishBtn} onPress={onFinalizarAgora} activeOpacity={0.85}>
        <Text style={s.finishBtnText}>Cheguei ao destino</Text>
      </TouchableOpacity>
    </View>
  );
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    card: {
      backgroundColor: c.authSurface, borderRadius: radius.xxl,
      borderWidth: 1, borderColor: c.authBorder, padding: spacing.md,
      shadowColor: '#000', shadowOffset: { width: 0, height: 12 }, shadowOpacity: 0.3, shadowRadius: 20, elevation: 16,
    },
    routeRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginBottom: 4 },
    dot: { width: 9, height: 9, borderRadius: 5 },
    destText: { flex: 1, fontSize: typography.fontSize.sm, fontWeight: typography.fontWeight.bold, color: c.text },
    valueText: { fontSize: typography.fontSize.sm, fontWeight: typography.fontWeight.extraBold, color: c.primary },
    metricsRow: { flexDirection: 'row', alignItems: 'center', marginLeft: 17, marginBottom: spacing.sm },
    metricText: { fontSize: typography.fontSize.xs, color: c.textSecondary },
    metricSep: { fontSize: typography.fontSize.xs, color: c.textSecondary, marginHorizontal: 4 },
    servicesRow: { marginBottom: spacing.sm },
    serviceChip: {
      flexDirection: 'row', alignItems: 'center', gap: 5,
      backgroundColor: c.card, borderRadius: radius.full, borderWidth: 1, borderColor: c.cardBorder,
      paddingHorizontal: spacing.sm, paddingVertical: 5,
    },
    serviceChipText: { fontSize: 11, color: c.text, fontWeight: typography.fontWeight.medium },
    serviceChipValue: { fontSize: 11, color: c.primary, fontWeight: typography.fontWeight.bold },
    finishBtn: {
      backgroundColor: c.primary, borderRadius: radius.md, borderWidth: 1, borderColor: c.primary,
      paddingVertical: spacing.sm, alignItems: 'center',
    },
    finishBtnText: { fontSize: 13, fontWeight: typography.fontWeight.semiBold, color: c.textInverse },
  });
}
