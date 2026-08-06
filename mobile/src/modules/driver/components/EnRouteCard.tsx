import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import { spacing, radius, typography, rideFlowColors, ThemeColors } from '@shared/theme';
import { RideAcceptedDto } from '../types/rideAccepted.types';

// Estado 03 — Deslocamento até embarque. Mapa fica por conta do container
// (RideLifecycleContainer); este é só o card inferior com a ação principal.
// O botão "CHEGUEI" fica sempre habilitado (o motorista decide quando
// chegou) — a detecção de zona de 100m/50m (TrackingService no backend) só
// prepara o dado (arrivalZoneEnteredAt/readyForArrivalAt), nunca substitui a
// confirmação humana.
export default function EnRouteCard({
  ride, confirmando, pertoDoEmbarque, onChegar,
}: {
  ride: RideAcceptedDto;
  confirmando: boolean;
  pertoDoEmbarque: boolean;
  onChegar: () => void;
}) {
  const colors = rideFlowColors;
  const s = createStyles(colors);

  return (
    <View style={s.card}>
      <View style={s.header}>
        <View style={[s.dot, { backgroundColor: colors.primary }]} />
        <Text style={s.title} numberOfLines={1}>{ride.origemEndereco}</Text>
      </View>
      <Text style={s.subtitle}>
        {pertoDoEmbarque ? 'Você está perto do local de embarque' : `${ride.passageiro.name.split(' ')[0]} está aguardando`}
      </Text>

      <TouchableOpacity
        style={[s.primaryBtn, pertoDoEmbarque && s.primaryBtnHighlight]}
        onPress={onChegar}
        disabled={confirmando}
        activeOpacity={0.85}
      >
        {confirmando ? <ActivityIndicator color={colors.textInverse} /> : (
          <Text style={[s.primaryBtnText, pertoDoEmbarque && s.primaryBtnTextHighlight]}>CHEGUEI</Text>
        )}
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
    header: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginBottom: 2 },
    dot: { width: 9, height: 9, borderRadius: 5 },
    title: { flex: 1, fontSize: typography.fontSize.sm, fontWeight: typography.fontWeight.bold, color: c.text },
    subtitle: { fontSize: typography.fontSize.xs, color: c.textSecondary, marginLeft: 17, marginBottom: spacing.md },
    primaryBtn: {
      backgroundColor: c.card, borderWidth: 1, borderColor: c.cardBorder, borderRadius: radius.md,
      paddingVertical: spacing.sm + 4, alignItems: 'center',
    },
    primaryBtnHighlight: { backgroundColor: c.primary, borderColor: c.primary },
    primaryBtnText: { fontSize: typography.fontSize.sm, fontWeight: typography.fontWeight.extraBold, color: c.text, letterSpacing: 0.5 },
    primaryBtnTextHighlight: { color: c.textInverse },
  });
}
