import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator, ScrollView } from 'react-native';
import { CheckCircle2, Route, Clock, Wallet, ChevronRight } from 'lucide-react-native';
import { spacing, radius, typography, shadows, useTheme, ThemeColors, ThemeMode } from '@shared/theme';
import { ScreenBackground, LOGO_SAFE_TOP, ServiceIcon as RealServiceIcon } from '@shared/components';
import Input from '@shared/components/Input';
import { CorridaRaw } from '../services/rideLifecycle.service';
import { RideAcceptedDto } from '../types/rideAccepted.types';
import { alternarTag, filtrarTagsDaNota, tagsParaNota } from '@modules/shared/ratings/ratingTags';

// Estado 10 — Recibo + Avaliação do Passageiro, fullscreen (antes era um card
// pequeno centralizado, ver histórico de RatingCard.tsx). `corrida` é a
// resposta real de PATCH /corridas/:id/finalizar (valores já recalculados e
// PERSISTIDOS pelo backend); `ride` é o RideAcceptedDto já carregado durante
// a corrida (passageiro/categoria/serviços/paradas) — nenhum dos dois é
// inventado, só nunca tinham sido combinados numa tela só antes.
//
// `corrida.valorTotal` é o que o PASSAGEIRO pagou; `corrida.valorMotorista`
// é o que o motorista de fato recebe (total menos a comissão da plataforma)
// — a versão antiga do card mostrava `valorTotal` como se fosse o ganho do
// motorista, o que superestimava o valor real.
function formatBRL(value: number | null | undefined): string {
  return `R$ ${(value ?? 0).toFixed(2).replace('.', ',')}`;
}

const PAGAMENTO_LABEL: Record<string, string> = {
  PIX: 'Pix',
  CARTAO_CREDITO: 'Cartão de Crédito',
  CARTAO_DEBITO: 'Cartão de Débito',
  CARTEIRA_DIGITAL: 'TechPay',
  DINHEIRO: 'Dinheiro',
};

export default function RideRatingScreen({
  ride, corrida, enviando, onAvaliar, onPular,
}: {
  ride: RideAcceptedDto;
  corrida: CorridaRaw;
  enviando: boolean;
  onAvaliar: (score: number, comentario?: string, tags?: string[]) => void;
  onPular: () => void;
}) {
  const { colors, theme } = useTheme();
  const styles = useMemo(() => createStyles(colors, theme), [colors, theme]);
  const [score, setScore] = useState(0);
  const [comentario, setComentario] = useState('');
  const [tags, setTags] = useState<string[]>([]);

  const formaPagamentoLabel = corrida.pagamentoMetodo ? (PAGAMENTO_LABEL[corrida.pagamentoMetodo] ?? corrida.pagamentoMetodo) : 'Não informado';
  const servicosPersonalizados = ride.financeiro.servicosPersonalizados ?? 0;
  const taxasAdicionais = ride.financeiro.taxasAdicionais ?? 0;
  const pedagios = corrida.pedagios ?? 0;
  const taxaEspera = corrida.taxaEspera ?? 0;

  return (
    <View style={styles.backdrop} pointerEvents="box-none">
      <ScreenBackground>
        <View style={styles.safeArea}>
          <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
            {/* ── Cabeçalho de sucesso ── */}
            <View style={styles.header}>
              <View style={styles.successBadge}><CheckCircle2 size={30} color={colors.textInverse} /></View>
              <Text style={styles.title}>Corrida concluída!</Text>
              <Text style={styles.subtitle}>Confira o recibo da viagem</Text>
            </View>

            {/* ── Destaque: ganho real do motorista ── */}
            <View style={styles.earningsBlock}>
              <Text style={styles.earningsLabel}>VOCÊ RECEBEU</Text>
              <Text style={styles.earningsValue}>{formatBRL(corrida.valorMotorista)}</Text>
            </View>

            {/* ── Trajeto (origem → paradas → destino) ── */}
            <View style={styles.addressCard}>
              <View style={styles.addressRow}>
                <View style={[styles.dot, { backgroundColor: colors.turquoise }]} />
                <Text style={styles.addressText}>{corrida.origemEndereco || ride.origemEndereco}</Text>
              </View>
              {ride.paradas.length > 0 && ride.paradas.map((parada, i) => (
                <React.Fragment key={`${parada.endereco}-${i}`}>
                  <View style={styles.addressConnector}><View style={styles.dottedLine} /></View>
                  <View style={styles.addressRow}>
                    <View style={[styles.dot, { backgroundColor: colors.warning }]} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.paradaLabel}>Parada {i + 1}</Text>
                      <Text style={styles.addressText}>{parada.endereco}</Text>
                    </View>
                  </View>
                </React.Fragment>
              ))}
              <View style={styles.addressConnector}><View style={styles.dottedLine} /></View>
              <View style={styles.addressRow}>
                <View style={[styles.dot, { backgroundColor: colors.error }]} />
                <Text style={styles.addressText}>{corrida.destinoEndereco || ride.destinoEndereco}</Text>
              </View>
            </View>

            {/* ── Resumo da viagem ── */}
            <View style={styles.summaryRow}>
              <View style={styles.summaryCol}>
                <Route size={18} color={colors.textSecondary} />
                <Text style={styles.summaryLabel}>Distância</Text>
                <Text style={styles.summaryValue}>{(corrida.distanciaKm ?? 0).toFixed(1).replace('.', ',')} km</Text>
              </View>
              <View style={styles.summaryColDivider} />
              <View style={styles.summaryCol}>
                <Clock size={18} color={colors.textSecondary} />
                <Text style={styles.summaryLabel}>Duração</Text>
                <Text style={styles.summaryValue}>{corrida.duracaoMinutos ?? 0} min</Text>
              </View>
              <View style={styles.summaryColDivider} />
              <View style={styles.summaryCol}>
                <Wallet size={18} color={colors.textSecondary} />
                <Text style={styles.summaryLabel}>Categoria</Text>
                <Text style={styles.summaryValue}>{ride.categoria.name}</Text>
              </View>
            </View>

            {/* ── Serviços solicitados ── */}
            {ride.servicos.length > 0 && (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Serviços solicitados</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.servicesRow}>
                  {ride.servicos.map((serv) => (
                    <View key={serv.id} style={styles.serviceItem}>
                      <View style={styles.serviceIconCircle}><RealServiceIcon name={serv.icone} size={18} color={colors.text} /></View>
                      <Text style={styles.serviceLabel} numberOfLines={1}>{serv.nome}</Text>
                    </View>
                  ))}
                </ScrollView>
              </View>
            )}

            {/* ── Recibo financeiro completo ── */}
            <View style={styles.receiptCard}>
              <Text style={styles.sectionTitle}>Recibo</Text>
              <View style={styles.receiptRow}><Text style={styles.receiptLabel}>Tarifa</Text><Text style={styles.receiptValue}>{formatBRL(corrida.tarifaBase)}</Text></View>
              {servicosPersonalizados > 0 && (
                <View style={styles.receiptRow}><Text style={styles.receiptLabel}>Serviços</Text><Text style={styles.receiptValue}>{formatBRL(servicosPersonalizados)}</Text></View>
              )}
              {taxasAdicionais > 0 && (
                <View style={styles.receiptRow}><Text style={styles.receiptLabel}>Taxas adicionais</Text><Text style={styles.receiptValue}>{formatBRL(taxasAdicionais)}</Text></View>
              )}
              {pedagios > 0 && (
                <View style={styles.receiptRow}><Text style={styles.receiptLabel}>Pedágio</Text><Text style={styles.receiptValue}>{formatBRL(pedagios)}</Text></View>
              )}
              {taxaEspera > 0 && (
                <View style={styles.receiptRow}><Text style={styles.receiptLabel}>Taxa de espera</Text><Text style={styles.receiptValue}>{formatBRL(taxaEspera)}</Text></View>
              )}
              <View style={styles.receiptDivider} />
              <View style={styles.receiptRow}><Text style={styles.receiptLabelStrong}>Total da corrida</Text><Text style={styles.receiptValueStrong}>{formatBRL(corrida.valorTotal)}</Text></View>
              <View style={styles.receiptRow}><Text style={styles.receiptLabel}>Comissão da plataforma</Text><Text style={styles.receiptValueMuted}>– {formatBRL(corrida.comissaoPlataforma)}</Text></View>
              <View style={styles.receiptDivider} />
              <View style={styles.receiptRow}><Text style={styles.receiptLabelStrong}>Você recebeu</Text><Text style={styles.receiptValueHighlight}>{formatBRL(corrida.valorMotorista)}</Text></View>
              <View style={styles.paymentRow}>
                <Text style={styles.receiptLabel}>Forma de pagamento</Text>
                <View style={styles.paymentBadge}>
                  <Text style={styles.paymentBadgeText}>{formaPagamentoLabel}</Text>
                  <ChevronRight size={14} color={colors.textSecondary} />
                </View>
              </View>
            </View>

            {/* ── Avaliação do passageiro ── */}
            <View style={styles.ratingCard}>
              <Text style={styles.rateLabel}>Como foi com {ride.passageiro.name}?</Text>
              <View style={styles.starsRow}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <TouchableOpacity key={n} onPress={() => { setScore(n); setTags((t) => filtrarTagsDaNota('PASSENGER', n, t)); }} activeOpacity={0.7}>
                    <Text style={[styles.star, n <= score && styles.starFilled]}>★</Text>
                  </TouchableOpacity>
                ))}
              </View>
              {/* F7-03: tags do catálogo do servidor (elogios em 4–5, reclamações em 1–3). */}
              {score > 0 && (
                <View style={styles.tagsRow}>
                  {tagsParaNota('PASSENGER', score).map((t) => {
                    const ativa = tags.includes(t.codigo);
                    return (
                      <TouchableOpacity key={t.codigo} style={[styles.tagChip, ativa && styles.tagChipAtiva]} onPress={() => setTags((sel) => alternarTag(sel, t.codigo))} disabled={enviando} activeOpacity={0.7}>
                        <Text style={[styles.tagChipText, ativa && styles.tagChipTextAtiva]}>{t.rotulo}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}
              {score > 0 && (
                <Input
                  placeholder="Comentário (opcional)"
                  value={comentario}
                  onChangeText={setComentario}
                  editable={!enviando}
                  multiline
                  style={{ minHeight: 60, textAlignVertical: 'top' }}
                />
              )}
            </View>
          </ScrollView>

          <View style={styles.footer}>
            <TouchableOpacity onPress={onPular} disabled={enviando} activeOpacity={0.7} style={styles.skipBtn}>
              <Text style={styles.skipBtnText}>Avaliar depois</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.primaryBtn, score === 0 && styles.primaryBtnDisabled]}
              onPress={() => onAvaliar(score, comentario || undefined, tags)}
              disabled={score === 0 || enviando}
              activeOpacity={0.85}
            >
              {enviando ? <ActivityIndicator color={colors.textInverse} /> : <Text style={styles.primaryBtnText}>Enviar avaliação</Text>}
            </TouchableOpacity>
          </View>
        </View>
      </ScreenBackground>
    </View>
  );
}

function createStyles(c: ThemeColors, theme: ThemeMode) {
  const textColor = theme === 'gold' ? c.authText : c.text;
  const accentText = theme === 'gold' ? c.authText : c.turquoiseText;
  const accentStar = theme === 'gold' ? c.authText : c.starGoldText;
  return StyleSheet.create({
    backdrop: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 20 },
    safeArea: { flex: 1 },
    scroll: { flex: 1 },
    scrollContent: { paddingHorizontal: spacing.lg, paddingTop: LOGO_SAFE_TOP + spacing.lg, paddingBottom: spacing.lg, gap: spacing.md },

    header: { alignItems: 'center', gap: 2, marginBottom: spacing.xs },
    successBadge: {
      width: 56, height: 56, borderRadius: 28, backgroundColor: c.success,
      alignItems: 'center', justifyContent: 'center', marginBottom: spacing.xs, ...shadows.sm,
    },
    title: { fontSize: typography.fontSize.lg, fontWeight: typography.fontWeight.extraBold, color: textColor },
    subtitle: { fontSize: typography.fontSize.sm, color: c.textSecondary },

    earningsBlock: {
      backgroundColor: c.turquoise + '14', borderRadius: radius.lg, borderWidth: 1, borderColor: c.turquoise + '40',
      padding: spacing.md, alignItems: 'center', gap: 2,
    },
    earningsLabel: { fontSize: 11.5, fontWeight: typography.fontWeight.extraBold, color: c.turquoiseDark, letterSpacing: 0.6 },
    earningsValue: { fontSize: 32, fontWeight: typography.fontWeight.extraBold, color: c.turquoiseDark },

    addressCard: {
      backgroundColor: c.card, borderRadius: radius.lg, borderWidth: 1, borderColor: c.cardBorder, padding: spacing.md,
    },
    addressRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
    dot: { width: 10, height: 10, borderRadius: 5, marginTop: 5 },
    addressConnector: { paddingLeft: 5 },
    dottedLine: { width: 1.5, height: 14, borderLeftWidth: 1.5, borderLeftColor: c.cardBorder, borderStyle: 'dashed' },
    addressText: { flex: 1, fontSize: typography.fontSize.sm, fontWeight: typography.fontWeight.semiBold, color: textColor },
    paradaLabel: { fontSize: 11, color: c.warning, fontWeight: typography.fontWeight.bold, marginBottom: 1 },

    summaryRow: {
      flexDirection: 'row', backgroundColor: c.card, borderRadius: radius.lg,
      borderWidth: 1, borderColor: c.cardBorder, paddingVertical: spacing.sm,
    },
    summaryCol: { flex: 1, alignItems: 'center', gap: 4 },
    summaryColDivider: { width: 1, backgroundColor: c.cardBorder },
    summaryLabel: { fontSize: 10.5, color: c.textSecondary, textAlign: 'center' },
    summaryValue: { fontSize: typography.fontSize.sm, fontWeight: typography.fontWeight.extraBold, color: textColor },

    section: { gap: spacing.xs },
    sectionTitle: { fontSize: 11.5, fontWeight: typography.fontWeight.bold, color: c.textSecondary, marginBottom: 4 },
    servicesRow: { flexDirection: 'row', gap: spacing.md, paddingVertical: 4 },
    serviceItem: { alignItems: 'center', width: 64, gap: 6 },
    serviceIconCircle: {
      width: 44, height: 44, borderRadius: 22, backgroundColor: c.card,
      borderWidth: 1, borderColor: c.cardBorder, alignItems: 'center', justifyContent: 'center',
    },
    serviceLabel: { fontSize: 10.5, color: c.textSecondary, textAlign: 'center' },

    tagsRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.xs, marginBottom: spacing.sm },
    tagChip: { borderRadius: radius.lg, borderWidth: 1, borderColor: c.cardBorder, paddingHorizontal: spacing.sm, paddingVertical: 6 },
    tagChipAtiva: { backgroundColor: c.turquoise, borderColor: c.turquoise },
    tagChipText: { fontSize: 12, color: textColor },
    tagChipTextAtiva: { color: c.textInverse, fontWeight: typography.fontWeight.bold },

    receiptCard: {
      backgroundColor: c.card, borderRadius: radius.lg, borderWidth: 1, borderColor: c.cardBorder, padding: spacing.md,
    },
    receiptRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 4 },
    receiptLabel: { fontSize: 12.5, color: c.textSecondary },
    receiptValue: { fontSize: 12.5, color: textColor, fontWeight: typography.fontWeight.medium },
    receiptValueMuted: { fontSize: 12.5, color: c.textSecondary },
    receiptDivider: { height: 1, backgroundColor: c.cardBorder, marginVertical: 6 },
    receiptLabelStrong: { fontSize: typography.fontSize.sm, color: textColor, fontWeight: typography.fontWeight.bold },
    receiptValueStrong: { fontSize: typography.fontSize.sm, color: textColor, fontWeight: typography.fontWeight.bold },
    receiptValueHighlight: { fontSize: typography.fontSize.lg, color: accentText, fontWeight: typography.fontWeight.extraBold },
    paymentRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: spacing.sm },
    paymentBadge: {
      flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: c.background,
      borderRadius: radius.full, paddingHorizontal: spacing.sm, paddingVertical: 4,
    },
    paymentBadgeText: { fontSize: 12, fontWeight: typography.fontWeight.bold, color: textColor },

    ratingCard: {
      backgroundColor: c.card, borderRadius: radius.lg, borderWidth: 1, borderColor: c.cardBorder,
      padding: spacing.md, alignItems: 'center', gap: spacing.xs,
    },
    rateLabel: { fontSize: typography.fontSize.sm, color: textColor, fontWeight: typography.fontWeight.semiBold, textAlign: 'center' },
    starsRow: { flexDirection: 'row', gap: 8 },
    star: { fontSize: 34, color: c.cardBorder },
    starFilled: { color: accentStar },

    footer: {
      flexDirection: 'row', gap: spacing.sm, paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.md,
      borderTopWidth: 1, borderTopColor: c.cardBorder, backgroundColor: c.background,
    },
    skipBtn: {
      flexBasis: '32%', borderRadius: radius.full, borderWidth: 1.5, borderColor: c.cardBorder,
      backgroundColor: c.card, alignItems: 'center', justifyContent: 'center',
    },
    skipBtnText: { fontSize: typography.fontSize.sm, color: c.textSecondary, fontWeight: typography.fontWeight.semiBold },
    primaryBtn: {
      flex: 1, backgroundColor: c.turquoise, borderRadius: radius.full, paddingVertical: spacing.sm + 4,
      alignItems: 'center', justifyContent: 'center',
    },
    primaryBtnDisabled: { opacity: 0.4 },
    primaryBtnText: { fontSize: typography.fontSize.sm, fontWeight: typography.fontWeight.bold, color: c.textInverse },
  });
}
