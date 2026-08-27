import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Image } from 'react-native';
import { spacing, radius, typography, rideFlowColors, ThemeColors } from '@shared/theme';
import { ServiceIcon } from '@shared/components';
import { RideAcceptedDto } from '../types/rideAccepted.types';
import { RideQuickActions } from '../rides/useRideQuickActions';

function formatBRL(value: number): string {
  return `R$ ${value.toFixed(2).replace('.', ',')}`;
}

function formatKm(km: number): string {
  return `${km.toFixed(1).replace('.', ',')}km`;
}

function Avatar({ name, photoUrl, colors }: { name: string; photoUrl: string | null; colors: ThemeColors }) {
  if (photoUrl) {
    return <Image source={{ uri: photoUrl }} style={{ width: 48, height: 48, borderRadius: 24, borderWidth: 2, borderColor: colors.primary + '55' }} />;
  }
  return (
    <View style={{ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.avatarPurple }}>
      <Text style={{ fontSize: 20, fontWeight: '800', color: colors.text }}>{name.charAt(0).toUpperCase()}</Text>
    </View>
  );
}

// Card 02 — Corrida Aceita. Paleta fixa cinza/preto/azul (`rideFlowColors`),
// igual aos demais cards do fluxo — não segue mais o tema ativo do
// motorista. Ações rápidas (Chat/Ligar/Mensagem Rápida/Navegar) vêm prontas
// via `qa` (useRideQuickActions, chamado uma única vez em
// RideAcceptedContainer) — os mesmos handlers que os botões flutuantes
// pós-recolhimento também usam.
export default function RideAcceptedCard({ ride, qa }: { ride: RideAcceptedDto; qa: RideQuickActions }) {
  const colors = rideFlowColors;
  const s = createStyles(colors);

  return (
    <View style={s.card}>
      {/* Cabeçalho */}
      <View style={s.header}>
        <View style={s.checkBadge}><Text style={s.checkBadgeText}>✓</Text></View>
        <Text style={s.headerTitle}>CORRIDA ACEITA</Text>
        {ride.categoria.name ? (
          <View style={s.categoriaBadge}><Text style={s.categoriaBadgeText}>{ride.categoria.name}</Text></View>
        ) : null}
      </View>

      {/* Passageiro */}
      <View style={s.passengerRow}>
        <Avatar name={ride.passageiro.name} photoUrl={ride.passageiro.fotoUrl} colors={colors} />
        <View style={{ flex: 1, marginLeft: spacing.sm }}>
          <Text style={s.passengerName} numberOfLines={1}>{ride.passageiro.name}</Text>
          <View style={s.passengerMetaRow}>
            <Text style={s.ratingStar}>★</Text>
            <Text style={s.passengerMeta}>{ride.passageiro.rating.toFixed(1)}</Text>
            <Text style={s.passengerMetaDot}>·</Text>
            <Text style={s.passengerMeta}>{ride.passageiro.totalRides} corridas</Text>
          </View>
        </View>
      </View>

      {/* Resumo da corrida */}
      <View style={s.summaryBlock}>
        <View style={s.summaryRow}>
          <View style={[s.routeDot, { backgroundColor: colors.primary }]} />
          <Text style={s.summaryAddr} numberOfLines={1}>{ride.origemEndereco}</Text>
        </View>
        <View style={s.summaryMetrics}>
          <Text style={s.summaryMetricText}>{formatKm(ride.metricas.distanciaEmbarqueKm)}</Text>
          <Text style={s.summaryMetricSep}>·</Text>
          <Text style={s.summaryMetricText}>{ride.metricas.tempoEmbarqueMin} min</Text>
        </View>
      </View>

      {/* Serviços Personalizados — carrossel horizontal */}
      {ride.servicos.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.servicesRow} contentContainerStyle={{ gap: spacing.sm, paddingHorizontal: spacing.lg }}>
          {ride.servicos.map((serv) => (
            <View key={serv.id} style={s.serviceChip}>
              <ServiceIcon name={serv.icone} size={16} color={colors.primary} />
              <Text style={s.serviceChipText}>{serv.nome}</Text>
              <Text style={s.serviceChipValue}>+{formatBRL(serv.valorAdicional)}</Text>
            </View>
          ))}
        </ScrollView>
      )}

      {/* Resumo financeiro */}
      <View style={s.finBlock}>
        <View style={s.finRow}>
          <Text style={s.finLabel}>Corrida</Text>
          <Text style={s.finValue}>{formatBRL(ride.financeiro.tarifaBase)}</Text>
        </View>
        {ride.financeiro.servicosPersonalizados > 0 && (
          <View style={s.finRow}>
            <Text style={s.finLabel}>Serviços</Text>
            <Text style={s.finValue}>{formatBRL(ride.financeiro.servicosPersonalizados)}</Text>
          </View>
        )}
        <View style={s.finDivider} />
        <View style={s.finRow}>
          <Text style={s.finLabelStrong}>Total</Text>
          <Text style={s.finValueStrong}>{formatBRL(ride.financeiro.total)}</Text>
        </View>
      </View>

      {/* Ações rápidas */}
      <View style={s.actionsRow}>
        <TouchableOpacity style={s.actionBtn} onPress={() => qa.setSheet('mensagens')} activeOpacity={0.8}>
          <Text style={s.actionBtnText}>💬 Chat</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[s.actionBtn, !ride.passageiro.phone && s.actionBtnDisabled]} onPress={qa.handleLigar} disabled={!ride.passageiro.phone} activeOpacity={0.8}>
          <Text style={s.actionBtnText}>📞 Ligar</Text>
        </TouchableOpacity>
        <TouchableOpacity style={s.actionBtn} onPress={() => qa.setSheet('mensagens')} activeOpacity={0.8}>
          <Text style={s.actionBtnText}>⚡ Msg. Rápida</Text>
        </TouchableOpacity>
      </View>

      {/* Navegar */}
      <TouchableOpacity style={s.navigateBtn} onPress={() => qa.setSheet('navegar')} activeOpacity={0.85}>
        <Text style={s.navigateBtnText}>Navegar até o embarque →</Text>
      </TouchableOpacity>
    </View>
  );
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    card: {
      backgroundColor: c.authSurface, borderRadius: radius.xxl,
      borderWidth: 1, borderColor: c.authBorder, overflow: 'hidden',
      paddingBottom: spacing.md, paddingTop: spacing.md,
      shadowColor: '#000', shadowOffset: { width: 0, height: 12 }, shadowOpacity: 0.3, shadowRadius: 20,
      elevation: 16,
    },
    header: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.lg, marginBottom: spacing.sm },
    checkBadge: { width: 22, height: 22, borderRadius: 11, backgroundColor: c.success, alignItems: 'center', justifyContent: 'center' },
    checkBadgeText: { color: c.white, fontWeight: '900', fontSize: 12 },
    headerTitle: { fontSize: typography.fontSize.sm, fontWeight: typography.fontWeight.extraBold, color: c.success, letterSpacing: 0.5, flex: 1 },
    categoriaBadge: { backgroundColor: c.primary + '1E', borderRadius: radius.full, paddingHorizontal: spacing.sm, paddingVertical: 3, borderWidth: 1, borderColor: c.primary + '40' },
    categoriaBadgeText: { fontSize: 11, fontWeight: typography.fontWeight.bold, color: c.primary },

    passengerRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.lg, marginBottom: spacing.sm },
    passengerName: { fontSize: typography.fontSize.md, fontWeight: typography.fontWeight.extraBold, color: c.text },
    passengerMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
    ratingStar: { fontSize: 12, color: c.starGoldText },
    passengerMeta: { fontSize: typography.fontSize.xs, color: c.textSecondary, fontWeight: typography.fontWeight.medium },
    passengerMetaDot: { fontSize: typography.fontSize.xs, color: c.textSecondary },

    summaryBlock: {
      marginHorizontal: spacing.lg, backgroundColor: c.card, borderRadius: radius.md,
      borderWidth: 1, borderColor: c.cardBorder, padding: spacing.sm, marginBottom: spacing.sm,
    },
    summaryRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginBottom: 4 },
    routeDot: { width: 8, height: 8, borderRadius: 4 },
    summaryAddr: { flex: 1, fontSize: typography.fontSize.sm, color: c.text, fontWeight: typography.fontWeight.semiBold },
    summaryMetrics: { flexDirection: 'row', alignItems: 'center', marginLeft: 16 },
    summaryMetricText: { fontSize: typography.fontSize.xs, color: c.textSecondary, fontWeight: typography.fontWeight.medium },
    summaryMetricSep: { fontSize: typography.fontSize.xs, color: c.textSecondary, marginHorizontal: 4 },

    servicesRow: { marginBottom: spacing.sm },
    serviceChip: {
      flexDirection: 'row', alignItems: 'center', gap: 6,
      backgroundColor: c.card, borderRadius: radius.full, borderWidth: 1, borderColor: c.cardBorder,
      paddingHorizontal: spacing.sm, paddingVertical: 6,
    },
    serviceChipText: { fontSize: 12, color: c.text, fontWeight: typography.fontWeight.medium },
    serviceChipValue: { fontSize: 12, color: c.primary, fontWeight: typography.fontWeight.bold },

    finBlock: {
      marginHorizontal: spacing.lg, backgroundColor: c.card, borderRadius: radius.md,
      borderWidth: 1, borderColor: c.cardBorder, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, marginBottom: spacing.sm,
    },
    finRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 3 },
    finLabel: { fontSize: 12.5, color: c.textSecondary },
    finValue: { fontSize: 12.5, color: c.text, fontWeight: typography.fontWeight.medium },
    finDivider: { height: 1, backgroundColor: c.authBorder, marginVertical: 3 },
    finLabelStrong: { fontSize: typography.fontSize.sm, color: c.text, fontWeight: typography.fontWeight.bold },
    finValueStrong: { fontSize: typography.fontSize.lg, color: c.primary, fontWeight: typography.fontWeight.extraBold },

    actionsRow: { flexDirection: 'row', gap: spacing.xs, paddingHorizontal: spacing.lg, marginBottom: spacing.sm },
    actionBtn: {
      flex: 1, alignItems: 'center', paddingVertical: spacing.xs + 2,
      backgroundColor: c.card, borderRadius: radius.md, borderWidth: 1, borderColor: c.cardBorder,
    },
    actionBtnDisabled: { opacity: 0.4 },
    actionBtnText: { fontSize: 12, fontWeight: typography.fontWeight.semiBold, color: c.text },

    navigateBtn: {
      marginHorizontal: spacing.lg, backgroundColor: c.primary, borderRadius: radius.md,
      paddingVertical: spacing.sm + 2, alignItems: 'center',
    },
    navigateBtnText: { fontSize: typography.fontSize.sm, fontWeight: typography.fontWeight.bold, color: c.textInverse },
  });
}
