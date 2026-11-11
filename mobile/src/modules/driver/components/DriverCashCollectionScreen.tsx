import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator, Alert, ScrollView } from 'react-native';
import { Banknote, CircleX, CheckCheck } from 'lucide-react-native';
import { spacing, radius, typography, useTheme, ThemeColors } from '@shared/theme';
import { ScreenBackground, LOGO_SAFE_TOP } from '@shared/components';
import Input from '@shared/components/Input';
import { CorridaRaw, lerValorDigitado, trocoPrevisto } from '../services/rideLifecycle.service';

// RN-064 / TELA-31 (DRIVER_CASH_COLLECTION) — corrida paga em DINHEIRO: logo
// depois de finalizar, o motorista registra o recebimento. O total a cobrar é
// o valor final do servidor; o troco mostrado é só prévia (o que vale é o do
// servidor). "Passageiro não pagou" pede confirmação: a comissão volta para o
// motorista e a corrida fica como dívida do passageiro. Mesma moldura do
// recibo (ScreenBackground + LOGO_SAFE_TOP), sem header opaco sobre a logo.
function formatBRL(value: number | null | undefined): string {
  return `R$ ${(value ?? 0).toFixed(2).replace('.', ',')}`;
}

export default function DriverCashCollectionScreen({
  corrida, enviando, erro, onConfirmar,
}: {
  corrida: CorridaRaw;
  enviando: boolean;
  erro?: string | null;
  onConfirmar: (payload: { recebido: boolean; valorRecebido?: number }) => void;
}) {
  const { colors } = useTheme();
  const s = useMemo(() => createStyles(colors), [colors]);
  const [valor, setValor] = useState('');
  const total = Number(corrida.valorTotal) || 0;
  const digitado = lerValorDigitado(valor);
  const valido = digitado === null || (typeof digitado === 'number' && !Number.isNaN(digitado));
  const troco = valido ? trocoPrevisto(total, digitado) : null;
  const podeConfirmar = valido && troco !== null && !enviando;

  const naoPagou = () => {
    Alert.alert(
      'Passageiro não pagou?',
      'A corrida fica registrada como não paga e a comissão não será cobrada de você. Use só se o passageiro realmente não pagou.',
      [
        { text: 'Voltar', style: 'cancel' },
        { text: 'Confirmar', style: 'destructive', onPress: () => onConfirmar({ recebido: false }) },
      ],
    );
  };

  return (
    <View style={s.backdrop} pointerEvents="box-none">
      <ScreenBackground>
        <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
          <View style={s.header}>
            <View style={s.badge}><Banknote size={28} color={colors.textInverse} /></View>
            <Text style={s.title}>Receba em dinheiro</Text>
            <Text style={s.subtitle}>Cobre do passageiro o valor final da corrida</Text>
          </View>

          <View style={s.totalBlock}>
            <Text style={s.totalLabel}>TOTAL A RECEBER</Text>
            <Text style={s.totalValue}>{formatBRL(total)}</Text>
          </View>

          <View style={s.card}>
            <Input
              label="Valor entregue pelo passageiro (opcional)"
              value={valor}
              onChangeText={setValor}
              keyboardType="decimal-pad"
              placeholder={formatBRL(total)}
              editable={!enviando}
            />
            <View style={s.row}>
              <Text style={s.rowLabel}>Troco</Text>
              <Text style={[s.rowValue, troco === null && s.rowError]}>
                {!valido ? 'Valor inválido' : troco === null ? 'Valor menor que o total' : formatBRL(troco)}
              </Text>
            </View>
          </View>

          {!!erro && <Text style={s.erro}>{erro}</Text>}

          <TouchableOpacity
            style={[s.primaryBtn, !podeConfirmar && s.btnDisabled]}
            disabled={!podeConfirmar}
            onPress={() => onConfirmar({ recebido: true, ...(typeof digitado === 'number' ? { valorRecebido: digitado } : {}) })}
            activeOpacity={0.85}
          >
            {enviando ? <ActivityIndicator color={colors.textInverse} /> : (
              <View style={s.btnContent}><CheckCheck size={17} color={colors.textInverse} /><Text style={s.primaryBtnText}>RECEBI</Text></View>
            )}
          </TouchableOpacity>
          <TouchableOpacity style={s.secondaryBtn} disabled={enviando} onPress={naoPagou} activeOpacity={0.8}>
            <View style={s.btnContent}><CircleX size={16} color={colors.error} /><Text style={s.secondaryBtnText}>Passageiro não pagou</Text></View>
          </TouchableOpacity>
        </ScrollView>
      </ScreenBackground>
    </View>
  );
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    backdrop: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 20 },
    content: { paddingHorizontal: spacing.lg, paddingTop: LOGO_SAFE_TOP + spacing.lg, paddingBottom: spacing.xl, gap: spacing.md },
    header: { alignItems: 'center', gap: 2 },
    badge: { width: 56, height: 56, borderRadius: 28, backgroundColor: c.success, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.xs },
    title: { fontSize: typography.fontSize.lg, fontWeight: typography.fontWeight.extraBold, color: c.text },
    subtitle: { fontSize: typography.fontSize.sm, color: c.textSecondary, textAlign: 'center' },
    totalBlock: {
      backgroundColor: c.primary + '18', borderRadius: radius.lg, borderWidth: 1, borderColor: c.primary + '40',
      padding: spacing.md, alignItems: 'center', gap: 2,
    },
    totalLabel: { fontSize: 11.5, fontWeight: typography.fontWeight.extraBold, color: c.primary, letterSpacing: 0.6 },
    totalValue: { fontSize: 32, fontWeight: typography.fontWeight.extraBold, color: c.primary },
    card: { backgroundColor: c.card, borderRadius: radius.lg, borderWidth: 1, borderColor: c.cardBorder, padding: spacing.md, gap: spacing.sm },
    row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    rowLabel: { fontSize: typography.fontSize.sm, color: c.textSecondary },
    rowValue: { fontSize: typography.fontSize.md, fontWeight: typography.fontWeight.bold, color: c.text },
    rowError: { color: c.error, fontSize: typography.fontSize.sm },
    erro: { fontSize: 12, color: c.error, textAlign: 'center' },
    primaryBtn: { backgroundColor: c.primary, borderRadius: radius.md, paddingVertical: spacing.sm + 4, alignItems: 'center' },
    btnDisabled: { opacity: 0.5 },
    btnContent: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    primaryBtnText: { fontSize: typography.fontSize.sm, fontWeight: typography.fontWeight.extraBold, color: c.textInverse, letterSpacing: 0.4 },
    secondaryBtn: { borderRadius: radius.md, borderWidth: 1, borderColor: c.error + '60', paddingVertical: spacing.sm + 2, alignItems: 'center' },
    secondaryBtnText: { fontSize: typography.fontSize.sm, fontWeight: typography.fontWeight.bold, color: c.error },
  });
}
