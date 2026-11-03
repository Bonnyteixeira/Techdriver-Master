import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator, ScrollView, TextInput } from 'react-native';
import { spacing, radius, typography, rideFlowColors, ThemeColors } from '@shared/theme';
import { ServiceIcon } from '@shared/components';
import { RideAcceptedDto } from '../types/rideAccepted.types';
import { EntradaEmbarque, normalizarCodigo, normalizarPin, validarEntradaEmbarque } from '../rides/embarque';

function formatBRL(value: number): string {
  return `R$ ${value.toFixed(2).replace('.', ',')}`;
}

// Estado 05 — Aguardando Passageiro. `ride.tempoEsperaGratuitoMinutos` vem
// real de Painel Master > Corridas > Configurações (CORRIDAS_CONFIG por
// tenant, ver CorridasService.getTempoEsperaGratuitoMinutos) — cada franquia
// pode configurar um valor diferente, não é mais fixo em 5 minutos. Não
// fabricamos uma "taxa de espera acumulada" em R$ aqui — não existe tarifa
// por minuto de espera configurada em lugar nenhum do backend; o motorista
// informa esse valor manualmente (se aplicável) no Card de Finalização,
// igual ao pedágio.
function formatMMSS(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const mm = Math.floor(totalSec / 60).toString().padStart(2, '0');
  const ss = (totalSec % 60).toString().padStart(2, '0');
  return `${mm}:${ss}`;
}

export default function WaitingPassengerCard({
  ride, iniciando, cancelando, iniciarError, onIniciar, onCancelarAusencia,
}: {
  ride: RideAcceptedDto;
  iniciando: boolean;
  cancelando: boolean;
  // Missão Enterprise Gold Final (achado M) — mensagem real do backend
  // quando "Iniciar Corrida" é recusado (ex.: exigirConfirmacaoPassageiro
  // pendente) — antes o motorista não tinha nenhuma pista do motivo.
  iniciarError?: string | null;
  // P0-20 — PIN/código digitados (só quando a corrida exige).
  onIniciar: (entrada: EntradaEmbarque) => void;
  onCancelarAusencia: () => void;
}) {
  const colors = rideFlowColors;
  const s = createStyles(colors);
  const [entrada, setEntrada] = useState<EntradaEmbarque>({ pin: '', codigo: '' });
  const [erroEntrada, setErroEntrada] = useState<string | null>(null);
  const exigePin = !!ride.embarque?.exigePin;
  const exigeCodigo = !!ride.embarque?.exigeCodigo;

  const handleIniciar = () => {
    const erro = validarEntradaEmbarque(ride.embarque, entrada);
    setErroEntrada(erro);
    if (!erro) onIniciar(entrada);
  };
  const startedAt = ride.waitingStartedAt ? new Date(ride.waitingStartedAt).getTime() : Date.now();
  const [elapsedMs, setElapsedMs] = useState(() => Date.now() - startedAt);

  useEffect(() => {
    const timer = setInterval(() => setElapsedMs(Date.now() - startedAt), 1000);
    return () => clearInterval(timer);
  }, [startedAt]);

  const tempoMinimoParaCancelarMs = ride.tempoEsperaGratuitoMinutos * 60 * 1000;
  const podeCancelarPorAusencia = elapsedMs >= tempoMinimoParaCancelarMs;

  return (
    <View style={s.card}>
      <Text style={s.title}>Aguardando passageiro</Text>

      <View style={s.timerBlock}>
        <Text style={s.timerLabel}>Tempo de espera</Text>
        <Text style={s.timerValue}>{formatMMSS(elapsedMs)}</Text>
      </View>

      <View style={s.passengerRow}>
        <Text style={s.passengerName} numberOfLines={1}>{ride.passageiro.name}</Text>
        <Text style={s.passengerMeta}>★ {ride.passageiro.rating.toFixed(1)}</Text>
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

      {(exigePin || exigeCodigo) && (
        <View style={s.embarqueBlock}>
          <Text style={s.embarqueLabel}>Peça ao passageiro {exigePin && exigeCodigo ? 'o PIN e o código' : exigePin ? 'o PIN' : 'o código'} de embarque</Text>
          <View style={s.embarqueRow}>
            {exigePin && (
              <TextInput
                style={s.embarqueInput} value={entrada.pin} placeholder="PIN" placeholderTextColor={colors.textSecondary}
                keyboardType="number-pad" maxLength={4} accessibilityLabel="PIN de embarque"
                onChangeText={(t) => setEntrada((e) => ({ ...e, pin: normalizarPin(t) }))}
              />
            )}
            {exigeCodigo && (
              <TextInput
                style={s.embarqueInput} value={entrada.codigo} placeholder="Código" placeholderTextColor={colors.textSecondary}
                autoCapitalize="characters" maxLength={6} accessibilityLabel="Código de embarque"
                onChangeText={(t) => setEntrada((e) => ({ ...e, codigo: normalizarCodigo(t) }))}
              />
            )}
          </View>
        </View>
      )}

      {!!(erroEntrada ?? iniciarError) && <Text style={s.iniciarErrorText}>{erroEntrada ?? iniciarError}</Text>}

      <TouchableOpacity style={s.primaryBtn} onPress={handleIniciar} disabled={iniciando || cancelando} activeOpacity={0.85}>
        {iniciando ? <ActivityIndicator color={colors.textInverse} /> : <Text style={s.primaryBtnText}>Iniciar Corrida</Text>}
      </TouchableOpacity>

      <TouchableOpacity
        style={[s.secondaryBtn, !podeCancelarPorAusencia && s.secondaryBtnDisabled]}
        onPress={onCancelarAusencia}
        disabled={!podeCancelarPorAusencia || iniciando || cancelando}
        activeOpacity={0.8}
      >
        {cancelando ? <ActivityIndicator color={colors.error} /> : (
          <Text style={s.secondaryBtnText}>
            {podeCancelarPorAusencia ? 'Cancelar por ausência' : `Cancelar por ausência em ${formatMMSS(tempoMinimoParaCancelarMs - elapsedMs)}`}
          </Text>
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
    title: { fontSize: typography.fontSize.md, fontWeight: typography.fontWeight.extraBold, color: c.text, marginBottom: spacing.sm },
    timerBlock: {
      alignItems: 'center', backgroundColor: c.card, borderRadius: radius.md,
      borderWidth: 1, borderColor: c.cardBorder, paddingVertical: spacing.md, marginBottom: spacing.sm,
    },
    timerLabel: { fontSize: typography.fontSize.xs, color: c.textSecondary, marginBottom: 2 },
    timerValue: { fontSize: 34, fontWeight: typography.fontWeight.extraBold, color: c.primary, fontVariant: ['tabular-nums'] },
    passengerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.sm, paddingHorizontal: 2 },
    passengerName: { flex: 1, marginRight: spacing.xs, fontSize: typography.fontSize.sm, fontWeight: typography.fontWeight.semiBold, color: c.text },
    passengerMeta: { fontSize: typography.fontSize.sm, color: c.starGoldText, fontWeight: typography.fontWeight.medium },
    servicesRow: { marginBottom: spacing.md },
    serviceChip: {
      flexDirection: 'row', alignItems: 'center', gap: 5,
      backgroundColor: c.card, borderRadius: radius.full, borderWidth: 1, borderColor: c.cardBorder,
      paddingHorizontal: spacing.sm, paddingVertical: 5,
    },
    serviceChipText: { fontSize: 11, color: c.text, fontWeight: typography.fontWeight.medium },
    serviceChipValue: { fontSize: 11, color: c.primary, fontWeight: typography.fontWeight.bold },
    iniciarErrorText: { fontSize: 11.5, color: c.error, marginBottom: spacing.xs, textAlign: 'center' },
    embarqueBlock: { marginBottom: spacing.sm },
    embarqueLabel: { fontSize: typography.fontSize.xs, color: c.textSecondary, marginBottom: spacing.xs, textAlign: 'center' },
    embarqueRow: { flexDirection: 'row', gap: spacing.sm, justifyContent: 'center' },
    embarqueInput: {
      minWidth: 110, borderWidth: 1, borderColor: c.cardBorder, borderRadius: radius.md, backgroundColor: c.card,
      paddingVertical: spacing.sm, paddingHorizontal: spacing.md, fontSize: 20, letterSpacing: 4,
      fontWeight: typography.fontWeight.bold, color: c.text, textAlign: 'center',
    },
    primaryBtn: {
      backgroundColor: c.primary, borderRadius: radius.md, paddingVertical: spacing.sm + 4,
      alignItems: 'center', marginBottom: spacing.xs,
    },
    primaryBtnText: { fontSize: typography.fontSize.sm, fontWeight: typography.fontWeight.bold, color: c.textInverse },
    secondaryBtn: {
      alignItems: 'center', paddingVertical: spacing.sm,
      borderRadius: radius.md, borderWidth: 1, borderColor: c.error + '40', backgroundColor: c.error + '10',
    },
    secondaryBtnDisabled: { opacity: 0.5 },
    secondaryBtnText: { fontSize: 12.5, fontWeight: typography.fontWeight.semiBold, color: c.error },
  });
}
