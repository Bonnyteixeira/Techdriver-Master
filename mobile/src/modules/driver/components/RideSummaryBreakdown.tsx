import React, { useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { spacing, radius, typography, useTheme, ThemeColors } from '@shared/theme';
import { ResumoMotorista, rotuloModelo } from '../services/rideLifecycle.service';

// TELA-32 / F6-07 — composição da corrida para o motorista, só com o que o
// servidor gravou no fechamento: as linhas somam o total da corrida, o cupom
// aparece (absorvido pela franquia, nunca pelo motorista) e a comissão mostra
// o % e o modelo de cobrança aplicados. Usado no recibo logo após finalizar e
// no resumo reaberto pelo histórico (DRIVER_RIDE_SUMMARY).
function formatBRL(value: number | null | undefined): string {
  const v = value ?? 0;
  return `${v < 0 ? '– ' : ''}R$ ${Math.abs(v).toFixed(2).replace('.', ',')}`;
}

export default function RideSummaryBreakdown({ resumo }: { resumo: ResumoMotorista }) {
  const { colors } = useTheme();
  const s = useMemo(() => createStyles(colors), [colors]);
  const dinheiro = resumo.pagamento.dinheiro;
  const naoPagou = dinheiro?.status === 'NAO_PAGO';

  return (
    <View style={s.card}>
      <Text style={s.section}>Valor da corrida</Text>
      {resumo.itens.map((i) => (
        <View key={i.codigo} style={s.row}>
          <Text style={s.label}>{i.descricao}</Text>
          <Text style={[s.value, i.valor < 0 && s.negativo]}>{formatBRL(i.valor)}</Text>
        </View>
      ))}
      <View style={s.divider} />
      <View style={s.row}><Text style={s.labelStrong}>Total da corrida</Text><Text style={s.valueStrong}>{formatBRL(resumo.total)}</Text></View>
      {resumo.cupom && <Text style={s.note}>O desconto do cupom sai da parte da franquia — não do seu ganho.</Text>}

      <View style={s.row}>
        <Text style={s.label}>Comissão da franquia · {rotuloModelo(resumo.comissao)}</Text>
        <Text style={s.valueMuted}>{formatBRL(-resumo.comissao.valor)}</Text>
      </View>
      <View style={s.divider} />
      <View style={s.row}><Text style={s.labelStrong}>Seu ganho</Text><Text style={s.valueHighlight}>{formatBRL(resumo.ganhoMotorista)}</Text></View>

      {dinheiro && (
        <View style={s.cashBox}>
          {naoPagou ? (
            <Text style={s.cashText}>Passageiro não pagou — a comissão não foi cobrada de você.</Text>
          ) : (
            <>
              <View style={s.row}><Text style={s.label}>Recebido em dinheiro</Text><Text style={s.value}>{formatBRL(dinheiro.recebidoEmMaos)}</Text></View>
              {dinheiro.troco != null && dinheiro.troco > 0 && (
                <View style={s.row}><Text style={s.label}>Troco devolvido</Text><Text style={s.value}>{formatBRL(dinheiro.troco)}</Text></View>
              )}
              <View style={s.row}><Text style={s.label}>Devido à franquia (descontado da carteira)</Text><Text style={s.valueMuted}>{formatBRL(dinheiro.devidoAFranquia)}</Text></View>
            </>
          )}
        </View>
      )}
    </View>
  );
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    card: { backgroundColor: c.card, borderRadius: radius.lg, borderWidth: 1, borderColor: c.cardBorder, padding: spacing.md, gap: 4 },
    section: { fontSize: 11, fontWeight: typography.fontWeight.bold, color: c.textSecondary, letterSpacing: 0.4, textTransform: 'uppercase', marginBottom: 2 },
    row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm, paddingVertical: 2 },
    label: { flex: 1, fontSize: 12.5, color: c.textSecondary },
    labelStrong: { flex: 1, fontSize: 13, fontWeight: typography.fontWeight.bold, color: c.text },
    value: { fontSize: 12.5, color: c.text, fontWeight: typography.fontWeight.medium },
    negativo: { color: c.success },
    valueMuted: { fontSize: 12.5, color: c.textSecondary },
    valueStrong: { fontSize: 13, color: c.text, fontWeight: typography.fontWeight.bold },
    valueHighlight: { fontSize: 15, color: c.primary, fontWeight: typography.fontWeight.extraBold },
    divider: { height: 1, backgroundColor: c.cardBorder, marginVertical: 4 },
    note: { fontSize: 11, color: c.textSecondary, fontStyle: 'italic' },
    cashBox: { marginTop: spacing.xs, padding: spacing.sm, borderRadius: radius.md, backgroundColor: c.warning + '14' },
    cashText: { fontSize: 12, color: c.text },
  });
}
