import React from 'react';
import { View, Text, StyleSheet, ScrollView, Image } from 'react-native';
import { spacing, radius, typography, rideFlowColors, ThemeColors } from '@shared/theme';
import { ServiceIcon } from '@shared/components';
import { RideAcceptedDto } from '../types/rideAccepted.types';

function formatBRL(value: number): string {
  return `R$ ${value.toFixed(2).replace('.', ',')}`;
}

// Estado 04 — Cheguei ao Local. Confirmação breve exibida logo após o
// motorista tocar em "CHEGUEI" (RideLifecycleContainer recolhe este card
// sozinho depois de alguns segundos e mostra o WaitingPassengerCard, que é
// quem de fato persiste na tela). Nada aqui é decorativo: nome/nota/foto/
// endereço/serviços vêm do mesmo RideAcceptedDto real já usado no Card 02.
// Paleta fixa cinza/preto/azul (`rideFlowColors`), igual aos demais cards
// do fluxo. Ações rápidas (Ligar/Chat/Mensagem) ficam no WaitingPassengerCard
// — este card dura só alguns segundos, sem tempo real de o motorista usá-las.
export default function ArrivedCard({ ride }: { ride: RideAcceptedDto }) {
  const colors = rideFlowColors;
  const s = createStyles(colors);

  return (
    <View style={s.card}>
      <View style={s.badge}>
        <Text style={s.badgeIcon}>📍</Text>
      </View>
      <Text style={s.title}>Você chegou!</Text>

      <View style={s.passengerRow}>
        {ride.passageiro.fotoUrl ? (
          <Image source={{ uri: ride.passageiro.fotoUrl }} style={s.avatar} />
        ) : (
          <View style={s.avatarFallback}>
            <Text style={s.avatarFallbackText}>{ride.passageiro.name.charAt(0).toUpperCase()}</Text>
          </View>
        )}
        <View style={{ flex: 1 }}>
          <Text style={s.passengerName} numberOfLines={1}>{ride.passageiro.name}</Text>
          <Text style={s.subtitle}>Aguardando embarque</Text>
        </View>
        <Text style={s.passengerRating}>★ {ride.passageiro.rating.toFixed(1)}</Text>
      </View>

      <View style={s.addrRow}>
        <View style={[s.dot, { backgroundColor: colors.primary }]} />
        <Text style={s.addrText} numberOfLines={2}>{ride.origemEndereco}</Text>
      </View>

      {ride.servicos.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.servicesRow} contentContainerStyle={{ gap: spacing.sm }}>
          {ride.servicos.map((serv) => (
            <View key={serv.id} style={s.serviceChip}>
              <ServiceIcon name={serv.icone} size={14} color={colors.primary} />
              <Text style={s.serviceChipText}>{serv.nome}</Text>
              <Text style={s.serviceChipValue}>+{formatBRL(serv.valorAdicional)}</Text>
            </View>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    card: {
      backgroundColor: c.authSurface, borderRadius: radius.xxl,
      borderWidth: 1, borderColor: c.authBorder, alignItems: 'center',
      paddingVertical: spacing.xl, paddingHorizontal: spacing.lg,
      shadowColor: '#000', shadowOffset: { width: 0, height: 12 }, shadowOpacity: 0.3, shadowRadius: 20, elevation: 16,
    },
    badge: {
      width: 56, height: 56, borderRadius: 28, backgroundColor: c.success + '22',
      alignItems: 'center', justifyContent: 'center', marginBottom: spacing.sm,
    },
    badgeIcon: { fontSize: 26 },
    title: { fontSize: typography.fontSize.xl, fontWeight: typography.fontWeight.extraBold, color: c.text, marginBottom: spacing.md },
    subtitle: { fontSize: typography.fontSize.xs, color: c.textSecondary },
    passengerRow: {
      flexDirection: 'row', alignItems: 'center', gap: spacing.sm, width: '100%', marginBottom: spacing.sm,
    },
    avatar: { width: 40, height: 40, borderRadius: 20, borderWidth: 1.5, borderColor: c.primary },
    avatarFallback: {
      width: 40, height: 40, borderRadius: 20, backgroundColor: c.primary,
      alignItems: 'center', justifyContent: 'center',
    },
    avatarFallbackText: { fontSize: typography.fontSize.md, fontWeight: typography.fontWeight.extraBold, color: c.textInverse },
    passengerName: { fontSize: typography.fontSize.sm, fontWeight: typography.fontWeight.bold, color: c.text },
    passengerRating: { fontSize: typography.fontSize.xs, color: c.starGoldText, fontWeight: typography.fontWeight.semiBold },
    addrRow: {
      flexDirection: 'row', alignItems: 'flex-start', gap: spacing.xs,
      backgroundColor: c.card, borderRadius: radius.md, borderWidth: 1, borderColor: c.cardBorder,
      paddingHorizontal: spacing.sm, paddingVertical: spacing.sm, width: '100%',
    },
    dot: { width: 8, height: 8, borderRadius: 4, marginTop: 4 },
    addrText: { flex: 1, fontSize: typography.fontSize.sm, color: c.text },
    servicesRow: { marginTop: spacing.sm, width: '100%' },
    serviceChip: {
      flexDirection: 'row', alignItems: 'center', gap: 6,
      backgroundColor: c.card, borderRadius: radius.full, borderWidth: 1, borderColor: c.cardBorder,
      paddingHorizontal: spacing.sm, paddingVertical: 6,
    },
    serviceChipText: { fontSize: 11.5, color: c.text, fontWeight: typography.fontWeight.medium },
    serviceChipValue: { fontSize: 11.5, color: c.primary, fontWeight: typography.fontWeight.bold },
  });
}
