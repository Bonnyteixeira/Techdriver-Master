import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { ChevronDown, ArrowRight, Clock, Gauge, CreditCard, Hash, Tag, CalendarClock, MessageSquareWarning, Receipt } from 'lucide-react-native';
import { useTheme, ThemeColors } from '@shared/theme';
import { ServiceIcon } from '@shared/components';
import RouteMiniMap from './RouteMiniMap';
import { RideCardData } from './history.types';

const STATUS_LABEL: Record<string, string> = { FINALIZADA: 'Concluída', CANCELADA: 'Cancelada' };
const PAGAMENTO_LABEL: Record<string, string> = {
  PIX: 'Pix',
  CARTAO_CREDITO: 'Cartão de crédito',
  CARTAO_DEBITO: 'Cartão de débito',
  CARTEIRA_DIGITAL: 'Carteira digital',
  DINHEIRO: 'Dinheiro',
};

const fmtMoeda = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const fmtDataCompleta = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' }) : '—');
const fmtHora = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '—');

interface Props {
  ride: RideCardData;
  isExpanded: boolean;
  onToggle: (id: string) => void;
  // F7-08 / TELA-38 — abre a reclamação já ligada a esta corrida.
  onReportar?: (id: string) => void;
  // TELA-32 — abre o resumo financeiro da corrida finalizada.
  onVerResumo?: (id: string) => void;
}

// Extrato corporativo — NENHUM container próprio (sem Card, sem fundo, sem
// sombra, sem raio): cada corrida é uma linha de extrato direto sobre o
// fundo da tela, como um item de lançamento bancário, não uma "caixa com
// informações dentro" (rejeitado 2x pelo usuário, mesmo sem borda literal —
// o próprio retângulo com sombra já lia como caixa). Hierarquia vem só de
// tipografia/peso/cor; separação entre linhas vem só de espaçamento
// (marginBottom no HistoryScreen), nunca de contorno.
function RideCard({ ride, isExpanded, onToggle, onReportar, onVerResumo }: Props) {
  const { colors } = useTheme();
  const s = createStyles(colors);
  const cancelada = ride.status === 'CANCELADA';
  const statusColor = cancelada ? colors.error : colors.success;

  return (
    <TouchableOpacity activeOpacity={0.6} onPress={() => onToggle(ride.id)}>
      <View style={s.topRow}>
        <Text style={s.passengerLine} numberOfLines={1}>
          {ride.passageiroNome}
          {ride.ratingMotorista != null && <Text style={s.ratingInline}>   ★ {ride.ratingMotorista.toFixed(1)}</Text>}
        </Text>
        <View style={s.statusWrap}>
          <View style={[s.statusDot, { backgroundColor: statusColor }]} />
          <Text style={[s.statusText, { color: statusColor }]}>{STATUS_LABEL[ride.status] ?? ride.status}</Text>
        </View>
      </View>

      <View style={s.routeRow}>
        <Text style={s.routeText} numberOfLines={1}>{ride.origemEndereco}</Text>
        <ArrowRight size={12} color={colors.authPlaceholder} style={{ marginHorizontal: 8 }} />
        <Text style={s.routeText} numberOfLines={1}>{ride.destinoEndereco}</Text>
      </View>

      <Text style={s.infoLine} numberOfLines={1}>
        {[ride.km, ride.duracaoTexto, ride.categoriaNome, ride.horaTexto].filter(Boolean).join('   ·   ')}
      </Text>

      {ride.servicos.length > 0 && (
        <View style={s.servicesRow}>
          {ride.servicos.map((svc) => (
            <ServiceIcon key={svc.id} name={svc.icone} size={13} color={colors.avatarPurple} />
          ))}
        </View>
      )}

      <View style={s.valueRow}>
        {ride.status === 'FINALIZADA' ? (
          <Text style={s.valueText}>
            {fmtMoeda(ride.valorMotorista)}
            <Text style={s.valueSuffix}>   recebido</Text>
          </Text>
        ) : (
          <Text style={s.canceladaText}>Sem cobrança — corrida cancelada</Text>
        )}
        <ChevronDown size={14} color={colors.authPlaceholder} style={isExpanded ? s.chevronUp : undefined} />
      </View>

      {isExpanded && (
        <View style={s.expandedWrap}>
          <RouteMiniMap
            origemLat={ride.origemLat}
            origemLng={ride.origemLng}
            destinoLat={ride.destinoLat}
            destinoLng={ride.destinoLng}
          />

          {ride.status === 'FINALIZADA' && (
            <View style={s.financeRow}>
              <View style={s.financeCol}>
                <Text style={s.financeLabel}>Corrida</Text>
                <Text style={s.financeValue}>{fmtMoeda(ride.valorTotal)}</Text>
              </View>
              <View style={s.financeCol}>
                <Text style={s.financeLabel}>Taxa</Text>
                <Text style={[s.financeValue, { color: colors.error }]}>− {fmtMoeda(ride.comissaoPlataforma)}</Text>
              </View>
              <View style={s.financeCol}>
                <Text style={s.financeLabel}>Recebido</Text>
                <Text style={[s.financeValue, s.financeValueMain]}>{fmtMoeda(ride.valorMotorista)}</Text>
              </View>
            </View>
          )}

          <View style={s.detailGrid}>
            <DetailItem icon={CalendarClock} label="Data" value={fmtDataCompleta(ride.dataReferencia)} colors={colors} />
            <DetailItem icon={Clock} label="Início" value={fmtHora(ride.iniciadoAt)} colors={colors} />
            <DetailItem icon={Clock} label="Término" value={fmtHora(ride.finalizadoAt ?? ride.canceladoAt)} colors={colors} />
            <DetailItem icon={CreditCard} label="Pagamento" value={ride.pagamentoMetodo ? (PAGAMENTO_LABEL[ride.pagamentoMetodo] ?? ride.pagamentoMetodo) : '—'} colors={colors} />
            <DetailItem icon={Tag} label="Modalidade" value={ride.categoriaNome ?? '—'} colors={colors} />
            <DetailItem icon={Hash} label="Código" value={ride.id.slice(0, 8).toUpperCase()} colors={colors} />
            <DetailItem icon={Gauge} label="Distância" value={ride.km} colors={colors} />
          </View>

          {ride.servicos.length > 0 && (
            <View style={s.serviceListWrap}>
              {ride.servicos.map((svc) => (
                <View key={svc.id} style={s.serviceListItem}>
                  <ServiceIcon name={svc.icone} size={14} color={colors.avatarPurple} />
                  <Text style={s.serviceListText}>{svc.nome}</Text>
                </View>
              ))}
            </View>
          )}

          {cancelada && ride.cancelamentoDescricao && (
            <Text style={s.cancelText}><Text style={s.cancelTextTitle}>Motivo do cancelamento: </Text>{ride.cancelamentoDescricao}</Text>
          )}

          {ride.comentarioPassageiro && (
            <Text style={s.commentText}>"{ride.comentarioPassageiro}"</Text>
          )}

          {/* TELA-32 — resumo financeiro reabrível (DRIVER_RIDE_SUMMARY). */}
          {!cancelada && onVerResumo && (
            <TouchableOpacity style={s.reportBtn} onPress={() => onVerResumo(ride.id)} activeOpacity={0.7}>
              <Receipt size={14} color={colors.primary} />
              <Text style={[s.reportText, { color: colors.primary }]}>Ver resumo da corrida</Text>
            </TouchableOpacity>
          )}

          {onReportar && (
            <TouchableOpacity style={s.reportBtn} onPress={() => onReportar(ride.id)} activeOpacity={0.7}>
              <MessageSquareWarning size={14} color={colors.error} />
              <Text style={s.reportText}>Relatar problema desta corrida</Text>
            </TouchableOpacity>
          )}
        </View>
      )}
    </TouchableOpacity>
  );
}

function DetailItem({ icon: Icon, label, value, colors }: { icon: any; label: string; value: string; colors: ThemeColors }) {
  return (
    <View style={{ width: '50%', flexDirection: 'row', alignItems: 'center', marginBottom: 10 }}>
      <Icon size={12} color={colors.authTextSecondary} style={{ marginRight: 7 }} />
      <Text style={{ fontSize: 12, color: colors.authTextSecondary }}>{label}: </Text>
      <Text style={{ fontSize: 12, fontWeight: '600', color: colors.text, flex: 1 }} numberOfLines={1}>{value}</Text>
    </View>
  );
}

export default React.memo(RideCard);

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    passengerLine: { flex: 1, fontSize: 14, fontWeight: '700', color: c.text, marginRight: 10, letterSpacing: 0.1 },
    ratingInline: { fontSize: 12, fontWeight: '500', color: c.authTextSecondary },
    statusWrap: { flexDirection: 'row', alignItems: 'center' },
    statusDot: { width: 6, height: 6, borderRadius: 3, marginRight: 6 },
    statusText: { fontSize: 11, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.4 },

    routeRow: { flexDirection: 'row', alignItems: 'center', marginTop: 8 },
    routeText: { fontSize: 12.5, color: c.text, fontWeight: '500', flexShrink: 1 },

    infoLine: { fontSize: 11.5, color: c.authTextSecondary, marginTop: 6 },

    servicesRow: { flexDirection: 'row', gap: 8, marginTop: 8 },

    valueRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 12 },
    valueText: { fontSize: 17, fontWeight: '800', color: c.success, fontVariant: ['tabular-nums'] },
    valueSuffix: { fontSize: 11, fontWeight: '500', color: c.authPlaceholder },
    canceladaText: { fontSize: 12, color: c.authPlaceholder, fontStyle: 'italic' },
    chevronUp: { transform: [{ rotate: '180deg' }] },

    expandedWrap: { marginTop: 16 },

    financeRow: { flexDirection: 'row', marginTop: 14 },
    financeCol: { flex: 1, alignItems: 'center' },
    financeLabel: { fontSize: 9.5, color: c.authPlaceholder, textTransform: 'uppercase', letterSpacing: 0.4, marginBottom: 3 },
    financeValue: { fontSize: 12.5, fontWeight: '700', color: c.text },
    financeValueMain: { fontSize: 14.5, color: c.success },

    detailGrid: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 16 },

    serviceListWrap: { gap: 8, marginTop: 4 },
    serviceListItem: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    serviceListText: { fontSize: 12.5, color: c.text },

    cancelText: { fontSize: 12.5, color: c.authTextSecondary, lineHeight: 18, marginTop: 10 },
    cancelTextTitle: { fontWeight: '700', color: c.error },

    commentText: { fontSize: 12.5, color: c.authTextSecondary, fontStyle: 'italic', lineHeight: 18, marginTop: 10 },
    reportBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 14 },
    reportText: { fontSize: 12.5, fontWeight: '700', color: c.error },
  });
}
