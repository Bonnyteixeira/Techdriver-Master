import React, { useEffect, useState } from 'react';
import { Modal, View, Text, StyleSheet, TouchableOpacity, ActivityIndicator, Pressable } from 'react-native';
import { X } from 'lucide-react-native';
import { useTheme, ThemeColors } from '@shared/theme';
import { api } from '@core/api/axios';
import { Endpoints } from '@core/api/endpoints';
import { useHideStatusBarOnVisible } from '@shared/hooks/useHideStatusBarOnVisible';

const TYPE_LABEL: Record<string, string> = {
  CREDITO: 'Crédito', DEBITO: 'Débito', SAQUE: 'Saque', ESTORNO: 'Estorno',
  COMISSAO: 'Corrida', ROYALTY: 'Royalty',
};
const STATUS_LABEL: Record<string, string> = {
  PENDENTE: 'Processando', CONCLUIDO: 'Concluído', FALHA: 'Cancelado', CANCELADO: 'Cancelado',
};
const PAGAMENTO_LABEL: Record<string, string> = {
  PIX: 'Pix', CARTAO_CREDITO: 'Cartão de crédito', CARTAO_DEBITO: 'Cartão de débito',
  CARTEIRA_DIGITAL: 'Carteira digital', DINHEIRO: 'Dinheiro',
};

const fmtMoeda = (v: number) => Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const fmtDataHora = (iso: string) => new Date(iso).toLocaleString('pt-BR', { dateStyle: 'long', timeStyle: 'short' });

interface Props {
  visible: boolean;
  transaction: any | null;
  onClose: () => void;
}

// Detalhamento em bottom sheet — sem lib nova (não há @gorhom/bottom-sheet
// instalado): Modal nativo deslizando de baixo, cantos superiores
// arredondados, sem replicar o padrão "caixa com borda" rejeitado no
// Histórico (aqui é um overlay único, não uma lista de itens repetidos).
export default function TransactionDetailSheet({ visible, transaction, onClose }: Props) {
  const { colors } = useTheme();
  const s = createStyles(colors);
  const [corrida, setCorrida] = useState<any | null>(null);
  const [loadingCorrida, setLoadingCorrida] = useState(false);
  useHideStatusBarOnVisible(visible);

  // "Forma de pagamento" / "Taxa TechDriver" / bruto vs líquido só existem de
  // verdade pra transações do tipo COMISSAO (ligadas a uma corrida via
  // referenceId) — não invento essa quebra pra Saque/Crédito/Estorno, que não
  // têm essas informações.
  useEffect(() => {
    if (!visible || transaction?.type !== 'COMISSAO' || !transaction?.referenceId) {
      setCorrida(null);
      return;
    }
    setLoadingCorrida(true);
    api.get(Endpoints.CORRIDA_DETALHE(transaction.referenceId))
      .then(({ data }) => setCorrida(data.data))
      .catch(() => setCorrida(null))
      .finally(() => setLoadingCorrida(false));
  }, [visible, transaction]);

  if (!transaction) return null;
  const negative = ['DEBITO', 'SAQUE', 'ROYALTY'].includes(transaction.type);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={s.backdrop} onPress={onClose} />
      <View style={s.sheet}>
        <View style={s.handle} />
        <View style={s.headerRow}>
          <Text style={s.headerTitle}>{TYPE_LABEL[transaction.type] ?? transaction.type}</Text>
          <TouchableOpacity onPress={onClose} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
            <X size={20} color={colors.authTextSecondary} />
          </TouchableOpacity>
        </View>

        <Text style={[s.amount, { color: negative ? colors.text : colors.success }]}>
          {negative ? '−' : '+'}{fmtMoeda(transaction.amount)}
        </Text>
        <Text style={s.status}>{STATUS_LABEL[transaction.status] ?? transaction.status}</Text>

        <View style={s.divider} />

        <DetailRow label="ID da transação" value={transaction.id} colors={colors} mono />
        <DetailRow label="Data e hora" value={fmtDataHora(transaction.createdAt)} colors={colors} />
        {transaction.description && <DetailRow label="Descrição" value={transaction.description} colors={colors} />}
        <DetailRow label="Saldo após" value={fmtMoeda(transaction.balanceAfter)} colors={colors} />

        {loadingCorrida && (
          <View style={{ paddingVertical: 16, alignItems: 'center' }}>
            <ActivityIndicator color={colors.turquoise} size="small" />
          </View>
        )}

        {corrida && (
          <>
            <View style={s.divider} />
            <DetailRow label="Origem" value={corrida.origemEndereco} colors={colors} />
            <DetailRow label="Destino" value={corrida.destinoEndereco} colors={colors} />
            {corrida.pagamentoMetodo && (
              <DetailRow label="Forma de pagamento" value={PAGAMENTO_LABEL[corrida.pagamentoMetodo] ?? corrida.pagamentoMetodo} colors={colors} />
            )}
            <DetailRow label="Taxa TechDriver" value={`− ${fmtMoeda(corrida.comissaoPlataforma ?? 0)}`} colors={colors} />
            <DetailRow label="Valor bruto" value={fmtMoeda(corrida.valorTotal ?? 0)} colors={colors} />
            <DetailRow label="Valor líquido" value={fmtMoeda(corrida.valorMotorista ?? 0)} colors={colors} highlight />
          </>
        )}
      </View>
    </Modal>
  );
}

function DetailRow({ label, value, colors, mono, highlight }: { label: string; value: string; colors: ThemeColors; mono?: boolean; highlight?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 9 }}>
      <Text style={{ fontSize: 12.5, color: colors.authTextSecondary }}>{label}</Text>
      <Text
        style={{
          fontSize: highlight ? 15 : 13, fontWeight: highlight ? '800' : '600',
          color: highlight ? colors.success : colors.text,
          fontFamily: mono ? 'monospace' : undefined,
          maxWidth: '60%', textAlign: 'right',
        }}
        numberOfLines={1}
      >
        {value}
      </Text>
    </View>
  );
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)' },
    sheet: {
      position: 'absolute', left: 0, right: 0, bottom: 0,
      backgroundColor: c.card, borderTopLeftRadius: 28, borderTopRightRadius: 28,
      paddingHorizontal: 22, paddingTop: 10, paddingBottom: 36,
      shadowColor: '#000', shadowOffset: { width: 0, height: -6 }, shadowOpacity: 0.3, shadowRadius: 20, elevation: 12,
    },
    handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: c.authBorder, alignSelf: 'center', marginBottom: 18 },
    headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
    headerTitle: { fontSize: 15, fontWeight: '700', color: c.text },
    amount: { fontSize: 30, fontWeight: '800', letterSpacing: -0.5 },
    status: { fontSize: 12.5, color: c.authTextSecondary, marginTop: 4, marginBottom: 6 },
    divider: { height: 1, backgroundColor: c.authTextSecondary + '14', marginVertical: 14 },
  });
}
