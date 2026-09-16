import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import { Flag, Ticket, Clock, CheckCheck } from 'lucide-react-native';
import { spacing, radius, typography, rideFlowColors, ThemeColors } from '@shared/theme';
import Input from '@shared/components/Input';
import { ServiceIcon } from '@shared/components';
import { RideAcceptedDto } from '../types/rideAccepted.types';

function formatBRL(value: number | null | undefined): string {
  return `R$ ${(value ?? 0).toFixed(2).replace('.', ',')}`;
}

// Estado 08/09 — Chegada ao Destino / Finalização. Resumo com os mesmos
// valores já calculados pelo backend na aceitação (tarifaBase/serviços/
// taxas/total) — pedágio e taxa de espera são informados pelo motorista
// (nenhum dos dois tem fonte automática real hoje) e somados ao valor final
// pelo próprio backend em CorridasService.finalizar().
export default function RideFinishCard({
  ride, finalizando, finalizarError, onFinalizar,
}: {
  ride: RideAcceptedDto;
  finalizando: boolean;
  // Achado real em teste de dispositivo real (2026-09) — mesmo padrão do
  // `iniciarError` em WaitingPassengerCard: antes um 400 real aqui (ver
  // RideLifecycleContainer.handleFinalizar) era engolido em silêncio e o
  // botão "FINALIZAR CORRIDA" simplesmente parecia não responder.
  finalizarError?: string | null;
  onFinalizar: (pedagios: number, taxaEspera: number) => void;
}) {
  const colors = rideFlowColors;
  const s = createStyles(colors);
  const [pedagios, setPedagios] = useState('');
  const [taxaEspera, setTaxaEspera] = useState('');

  const pedagiosNum = pedagios ? Number(pedagios.replace(',', '.')) || 0 : 0;
  const taxaEsperaNum = taxaEspera ? Number(taxaEspera.replace(',', '.')) || 0 : 0;
  const totalEstimado = (ride.financeiro.total ?? 0) + pedagiosNum + taxaEsperaNum;

  return (
    <View style={s.card}>
      <View style={s.headerRow}>
        <View style={s.headerBadge}><Flag size={20} color={colors.textInverse} /></View>
        <View style={{ flex: 1 }}>
          <Text style={s.title}>Finalizar Corrida</Text>
          <Text style={s.subtitle}>Confirme os valores e encerre a viagem</Text>
        </View>
      </View>

      <View style={s.routeBlock}>
        <View style={s.routeItem}>
          <View style={[s.dot, { backgroundColor: colors.primary }]} />
          <Text style={s.routeText} numberOfLines={1}>{ride.origemEndereco}</Text>
        </View>
        <View style={s.routeConnector}><View style={s.dottedLine} /></View>
        <View style={s.routeItem}>
          <View style={[s.dot, { backgroundColor: colors.turquoise }]} />
          <Text style={s.routeText} numberOfLines={1}>{ride.destinoEndereco}</Text>
        </View>
      </View>

      <Text style={s.sectionLabel}>Resumo</Text>
      <View style={s.finBlock}>
        <View style={s.finRow}><Text style={s.finLabel}>Tarifa</Text><Text style={s.finValue}>{formatBRL(ride.financeiro.tarifaBase)}</Text></View>
        {ride.servicos.map((serv) => (
          <View key={serv.id} style={s.finRow}>
            <View style={s.finServiceLabel}>
              <ServiceIcon name={serv.icone} size={12} color={colors.textSecondary} />
              <Text style={s.finLabel}>{serv.nome}</Text>
            </View>
            <Text style={s.finValue}>{formatBRL(serv.valorAdicional)}</Text>
          </View>
        ))}
        {ride.financeiro.taxasAdicionais > 0 && (
          <View style={s.finRow}><Text style={s.finLabel}>Taxas</Text><Text style={s.finValue}>{formatBRL(ride.financeiro.taxasAdicionais)}</Text></View>
        )}
        {pedagiosNum > 0 && (
          <View style={s.finRow}><Text style={s.finLabel}>Pedágio</Text><Text style={s.finValue}>{formatBRL(pedagiosNum)}</Text></View>
        )}
        {taxaEsperaNum > 0 && (
          <View style={s.finRow}><Text style={s.finLabel}>Taxa de espera</Text><Text style={s.finValue}>{formatBRL(taxaEsperaNum)}</Text></View>
        )}
      </View>

      <View style={s.totalBlock}>
        <Text style={s.totalLabel}>Total estimado</Text>
        <Text style={s.totalValue}>{formatBRL(totalEstimado)}</Text>
      </View>

      <View style={s.inputsRow}>
        <View style={s.inputCol}>
          <View style={s.inputLabelRow}>
            <Ticket size={13} color={colors.textSecondary} />
            <Text style={s.inputLabel} numberOfLines={1}>Pedágio</Text>
          </View>
          <Input value={pedagios} onChangeText={setPedagios} keyboardType="decimal-pad" placeholder="0,00 (opcional)" editable={!finalizando} />
        </View>
        <View style={s.inputCol}>
          <View style={s.inputLabelRow}>
            <Clock size={13} color={colors.textSecondary} />
            <Text style={s.inputLabel} numberOfLines={1}>Taxa de espera</Text>
          </View>
          <Input value={taxaEspera} onChangeText={setTaxaEspera} keyboardType="decimal-pad" placeholder="0,00 (opcional)" editable={!finalizando} />
        </View>
      </View>

      {!!finalizarError && <Text style={s.finalizarErrorText}>{finalizarError}</Text>}

      <TouchableOpacity
        style={s.primaryBtn}
        onPress={() => onFinalizar(pedagiosNum, taxaEsperaNum)}
        disabled={finalizando}
        activeOpacity={0.85}
      >
        {finalizando
          ? <ActivityIndicator color={colors.textInverse} />
          : (
            <View style={s.primaryBtnContent}>
              <CheckCheck size={17} color={colors.textInverse} />
              <Text style={s.primaryBtnText}>FINALIZAR CORRIDA</Text>
            </View>
          )}
      </TouchableOpacity>
    </View>
  );
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    finalizarErrorText: { fontSize: 11.5, color: c.error, marginBottom: spacing.xs, textAlign: 'center' },
    card: {
      backgroundColor: c.authSurface, borderRadius: radius.xxl,
      borderWidth: 1, borderColor: c.authBorder, padding: spacing.lg,
      shadowColor: '#000', shadowOffset: { width: 0, height: 12 }, shadowOpacity: 0.3, shadowRadius: 20, elevation: 16,
    },
    headerRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.md },
    headerBadge: {
      width: 40, height: 40, borderRadius: 20, backgroundColor: c.primary,
      alignItems: 'center', justifyContent: 'center',
    },
    title: { fontSize: typography.fontSize.md, fontWeight: typography.fontWeight.extraBold, color: c.text },
    subtitle: { fontSize: typography.fontSize.xs, color: c.textSecondary, marginTop: 1 },

    routeBlock: {
      backgroundColor: c.card, borderRadius: radius.md, borderWidth: 1, borderColor: c.cardBorder,
      paddingHorizontal: spacing.sm + 2, paddingVertical: spacing.sm, marginBottom: spacing.md,
    },
    routeItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
    dot: { width: 8, height: 8, borderRadius: 4 },
    routeText: { flex: 1, fontSize: typography.fontSize.sm, color: c.text, fontWeight: typography.fontWeight.semiBold },
    routeConnector: { paddingLeft: 3 },
    dottedLine: { width: 1.5, height: 12, borderLeftWidth: 1.5, borderLeftColor: c.authBorder, borderStyle: 'dashed' },

    sectionLabel: { fontSize: 11, fontWeight: typography.fontWeight.bold, color: c.textSecondary, letterSpacing: 0.4, marginBottom: 4, textTransform: 'uppercase' },
    finBlock: {
      backgroundColor: c.card, borderRadius: radius.md, borderWidth: 1, borderColor: c.cardBorder,
      paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, marginBottom: spacing.sm,
    },
    finRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 3 },
    finServiceLabel: { flexDirection: 'row', alignItems: 'center', gap: 5 },
    finLabel: { fontSize: 12.5, color: c.textSecondary },
    finValue: { fontSize: 12.5, color: c.text, fontWeight: typography.fontWeight.medium },

    totalBlock: {
      flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
      backgroundColor: c.primary + '18', borderRadius: radius.md, borderWidth: 1, borderColor: c.primary + '40',
      paddingHorizontal: spacing.md, paddingVertical: spacing.sm, marginBottom: spacing.md,
    },
    totalLabel: { fontSize: typography.fontSize.sm, color: c.text, fontWeight: typography.fontWeight.bold },
    totalValue: { fontSize: typography.fontSize.xl, color: c.primary, fontWeight: typography.fontWeight.extraBold },

    inputsRow: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.xs },
    inputCol: { flex: 1 },
    inputLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: spacing.xs },
    // Label próprio (numberOfLines=1) em vez do label embutido do Input —
    // "Pedágio" e "Taxa de espera" têm tamanhos bem diferentes, e num layout
    // de 2 colunas apertadas o label mais longo quebrava linha enquanto o
    // curto não, empurrando os dois campos pra alturas diferentes.
    inputLabel: {
      fontSize: typography.fontSize.sm, fontWeight: typography.fontWeight.semiBold, color: c.text,
    },
    primaryBtn: {
      backgroundColor: c.primary, borderRadius: radius.md, paddingVertical: spacing.sm + 4,
      alignItems: 'center', marginTop: spacing.xs,
    },
    primaryBtnContent: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    primaryBtnText: { fontSize: typography.fontSize.sm, fontWeight: typography.fontWeight.extraBold, color: c.textInverse, letterSpacing: 0.4 },
  });
}
