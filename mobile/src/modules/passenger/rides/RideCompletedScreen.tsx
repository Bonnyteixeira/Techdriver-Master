import React, { useEffect, useMemo, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput, ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useTheme, ThemeColors, ThemeMode } from '@shared/theme';
import { Routes } from '@navigation/routes';
import { usePassengerStore } from '../store/passenger.store';
import { historyService } from '../history/history.service';
import { mapCorridaToCard, RideCardData } from '../history/history.types';
import { ratingsService, classificarFalhaAvaliacao } from '../services/ratings.service';
import { alternarTag, filtrarTagsDaNota, tagsParaNota } from '@modules/shared/ratings/ratingTags';

// Gate 7 (Production Readiness, achado real corrigido): esta tela rodava com
// DRIVER/RECEIPT 100% hardcoded ("Carlos Mendes", "Shopping Vale Sul" fixos)
// e `handleConfirm` nunca chamava nenhuma API — o passageiro via "Avaliação
// enviada!" mas nada era persistido. Agora busca a corrida real por
// `corridaId` (historyService.getDetalhe, mesmo GET /corridas/:id já usado
// no Histórico) e avalia de verdade via ratingsService.avaliarMotorista
// (POST /ratings, já existia no projeto — só não estava conectado aqui).
// RN-067 / TELA-36: a gorjeta voltou com modelo e repasse reais
// (backend/src/gorjetas) — link "Dar gorjeta" abaixo do recibo.

const PAYMENT_LABELS: Record<string, string> = {
  CARTEIRA_DIGITAL: 'Carteira TechDriver',
  PIX: 'Pix',
  CARTAO_CREDITO: 'Cartão de crédito',
  CARTAO_DEBITO: 'Cartão de débito',
  DINHEIRO: 'Dinheiro',
};

export default function RideCompletedScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const corridaId: string | undefined = route.params?.corridaId;
  const { colors, theme } = useTheme();
  const s = useMemo(() => createStyles(colors, theme), [colors, theme]);
  const { resetRide } = usePassengerStore();

  const [ride, setRide] = useState<RideCardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [erroEnvio, setErroEnvio] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      if (!corridaId) { setLoading(false); return; }
      try {
        const raw = await historyService.getDetalhe(corridaId);
        if (alive) setRide(mapCorridaToCard(raw));
      } catch {
        // Sem dado real: cai no fallback abaixo (nunca mostra ficção no lugar).
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, [corridaId]);

  const handleConfirm = async () => {
    if (!corridaId) {
      resetRide();
      navigation.replace(Routes.PASSENGER_HOME);
      return;
    }
    setSubmitting(true);
    setErroEnvio(null);
    try {
      await ratingsService.avaliarMotorista(corridaId, rating, comment.trim() || undefined, tags);
    } catch (err) {
      // P1-07: antes o catch era vazio e a tela dizia "Avaliação enviada!"
      // mesmo sem nada gravado. Agora só o 409 (já avaliada) conta como
      // sucesso; o resto mostra o erro e deixa tentar de novo ou pular.
      const falha = classificarFalhaAvaliacao(err);
      if (!falha.jaAvaliada) {
        setErroEnvio(falha.mensagem);
        setSubmitting(false);
        return;
      }
    }
    setSubmitting(false);
    setSubmitted(true);
    setTimeout(() => {
      resetRide();
      navigation.replace(Routes.PASSENGER_HOME);
    }, 1200);
  };

  if (submitted) {
    return (
      <SafeAreaView style={[s.container, { justifyContent: 'center', alignItems: 'center' }]}>
        <View style={s.submittedBadge}>
          <Text style={s.submittedCheck}>✓</Text>
        </View>
        <Text style={s.submittedTitle}>Avaliação enviada!</Text>
        <Text style={s.submittedSub}>Obrigado por usar o TechDriver</Text>
      </SafeAreaView>
    );
  }

  if (loading) {
    return (
      <SafeAreaView style={[s.container, { justifyContent: 'center', alignItems: 'center' }]}>
        <ActivityIndicator color={colors.turquoise} />
      </SafeAreaView>
    );
  }

  const driverName = ride?.motoristaNome ?? 'Motorista';
  const driverInitial = driverName.charAt(0).toUpperCase();
  const payLabel = ride?.pagamentoMetodo ? (PAYMENT_LABELS[ride.pagamentoMetodo] ?? ride.pagamentoMetodo) : '—';
  const totalFare = (ride?.valorTotal ?? 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

  return (
    <SafeAreaView style={s.container}>
      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>

        {/* Hero */}
        <View style={s.hero}>
          <View style={s.heroBadge}>
            <Text style={s.heroCheck}>✓</Text>
          </View>
          <Text style={s.heroTitle}>Corrida concluída!</Text>
          <Text style={s.heroSub}>Obrigado por viajar com o TechDriver</Text>
        </View>

        {/* Receipt card */}
        <View style={s.card}>
          <Text style={s.cardTitle}>Resumo da corrida</Text>

          <View style={s.receiptRow}>
            <View style={s.dotBlue} />
            <View style={{ flex: 1, marginLeft: 10 }}>
              <Text style={s.receiptLabel}>Origem</Text>
              <Text style={s.receiptValue}>{ride?.origemEndereco ?? '—'}</Text>
            </View>
          </View>
          <View style={s.receiptConnector} />
          <View style={s.receiptRow}>
            <View style={s.dotTurq} />
            <View style={{ flex: 1, marginLeft: 10 }}>
              <Text style={s.receiptLabel}>Destino</Text>
              <Text style={s.receiptValue}>{ride?.destinoEndereco ?? '—'}</Text>
            </View>
          </View>

          <View style={s.divider} />

          <View style={s.statsRow}>
            <View style={s.statItem}>
              <Text style={s.statValue}>{ride?.km ?? '—'}</Text>
              <Text style={s.statLabel}>Distância</Text>
            </View>
            <View style={s.statSep} />
            <View style={s.statItem}>
              <Text style={s.statValue}>{ride?.duracaoTexto ?? '—'}</Text>
              <Text style={s.statLabel}>Duração</Text>
            </View>
            <View style={s.statSep} />
            <View style={s.statItem}>
              <Text style={s.statValue}>{ride?.categoriaNome ?? '—'}</Text>
              <Text style={s.statLabel}>Categoria</Text>
            </View>
          </View>

          <View style={s.divider} />

          <View style={s.fareRow}>
            <View style={{ flex: 1 }}>
              <Text style={s.fareLabel}>Total</Text>
              <Text style={s.farePayment}>{payLabel}</Text>
            </View>
            <Text style={s.fareValue}>{totalFare}</Text>
          </View>
          {/* TELA-18 — Pix pós-pago (D3): gerado no fechamento pelo valor final; pagar aqui. */}
          {!!corridaId && ride?.pagamentoMetodo === 'PIX' && (
            <TouchableOpacity onPress={() => navigation.navigate(Routes.PASSENGER_PIX_PAYMENT, { corridaId })} activeOpacity={0.7}>
              <Text style={s.receiptLink}>Pagamento Pix (QR Code e copia e cola)</Text>
            </TouchableOpacity>
          )}
          {/* P1-08: composição do valor vem do recibo do servidor (também enviado por e-mail). */}
          {!!corridaId && (
            <TouchableOpacity onPress={() => navigation.navigate(Routes.PASSENGER_RIDE_RECEIPT, { id: corridaId })} activeOpacity={0.7}>
              <Text style={s.receiptLink}>Ver recibo detalhado</Text>
            </TouchableOpacity>
          )}
          {!!corridaId && (
            <TouchableOpacity onPress={() => navigation.navigate(Routes.PASSENGER_TIP, { corridaId })} activeOpacity={0.7}>
              <Text style={s.receiptLink}>Dar gorjeta ao motorista</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Rating card */}
        <View style={s.card}>
          <View style={s.ratingHeader}>
            <View style={s.driverAvatar}>
              <Text style={s.driverAvatarText}>{driverInitial}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.ratingTitle}>Como foi a corrida com {driverName}?</Text>
            </View>
          </View>

          <View style={s.starsRow}>
            {[1, 2, 3, 4, 5].map((n) => (
              <TouchableOpacity key={n} onPress={() => { setRating(n); setTags((t) => filtrarTagsDaNota('DRIVER', n, t)); }} activeOpacity={0.7}>
                <Text style={[s.starIcon, n <= rating && s.starIconFilled]}>★</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={s.ratingDesc}>
            {rating === 5 ? 'Excelente!' : rating === 4 ? 'Muito bom' : rating === 3 ? 'Ok' : rating === 2 ? 'Regular' : 'Ruim'}
          </Text>
          {/* F7-03: tags do catálogo do servidor (elogios em 4–5, reclamações em 1–3). */}
          <View style={s.tagsRow}>
            {tagsParaNota('DRIVER', rating).map((t) => {
              const ativa = tags.includes(t.codigo);
              return (
                <TouchableOpacity key={t.codigo} style={[s.tagChip, ativa && s.tagChipAtiva]} onPress={() => setTags((sel) => alternarTag(sel, t.codigo))} activeOpacity={0.7}>
                  <Text style={[s.tagChipText, ativa && s.tagChipTextAtiva]}>{t.rotulo}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* Comment */}
        <View style={s.card}>
          <Text style={s.cardTitle}>Comentário (opcional)</Text>
          <TextInput
            style={s.commentInput}
            placeholder="Deixe um recado para o motorista..."
            placeholderTextColor={colors.authPlaceholder}
            value={comment}
            onChangeText={setComment}
            multiline
            numberOfLines={3}
            textAlignVertical="top"
          />
        </View>

        {erroEnvio ? <Text style={s.erroEnvio}>{erroEnvio}</Text> : null}

        {/* Confirm */}
        <TouchableOpacity style={s.confirmBtn} onPress={handleConfirm} activeOpacity={0.85} disabled={submitting}>
          {submitting
            ? <ActivityIndicator color={colors.black} />
            : <Text style={s.confirmBtnText}>Confirmar avaliação</Text>}
        </TouchableOpacity>

        <TouchableOpacity
          style={s.skipBtn}
          onPress={() => { resetRide(); navigation.replace(Routes.PASSENGER_HOME); }}
          activeOpacity={0.7}
          disabled={submitting}
        >
          <Text style={s.skipBtnText}>Pular avaliação</Text>
        </TouchableOpacity>

      </ScrollView>


    </SafeAreaView>
  );
}

// ─── Styles ──────────────────────────────────────────────────────────────────
function createStyles(colors: ThemeColors, theme: ThemeMode) {
  const accentText = theme === 'gold' ? colors.authText : colors.turquoiseText;
  const accentStar = theme === 'gold' ? colors.authText : colors.starGoldText;
  const textColor = theme === 'gold' ? colors.authText : colors.text;
  return StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.authBg },
  scroll: { padding: 20, paddingBottom: 40 },

  hero: { alignItems: 'center', paddingVertical: 28 },
  heroBadge: {
    width: 72, height: 72, borderRadius: 36,
    backgroundColor: colors.success,
    alignItems: 'center', justifyContent: 'center',
    marginBottom: 16,
    shadowColor: colors.success, shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.5, shadowRadius: 16, elevation: 12,
  },
  heroCheck: { fontSize: 36, color: textColor, fontWeight: '900' },
  heroTitle: { fontSize: 24, fontWeight: '800', color: textColor, marginBottom: 6 },
  heroSub: { fontSize: 14, color: colors.authTextSecondary },

  card: {
    backgroundColor: colors.authSurface,
    borderRadius: 16, borderWidth: 1, borderColor: colors.authBorder,
    padding: 16, marginBottom: 14,
  },
  cardTitle: {
    fontSize: 11, fontWeight: '700', color: colors.authTextSecondary,
    textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 14,
  },

  receiptRow: { flexDirection: 'row', alignItems: 'flex-start' },
  receiptConnector: { width: 1.5, height: 14, backgroundColor: colors.authBorder, marginLeft: 4.75, marginVertical: 3 },
  dotBlue: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.pinOrigin, flexShrink: 0, marginTop: 3 },
  dotTurq: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.turquoise, flexShrink: 0, marginTop: 3 },
  receiptLabel: { fontSize: 10, color: colors.authPlaceholder, marginBottom: 2 },
  receiptValue: { fontSize: 13, fontWeight: '600', color: textColor },

  divider: { height: 1, backgroundColor: colors.authBorder, marginVertical: 12 },

  statsRow: { flexDirection: 'row', alignItems: 'center' },
  statItem: { flex: 1, alignItems: 'center' },
  statValue: { fontSize: 14, fontWeight: '700', color: textColor, marginBottom: 3 },
  statLabel: { fontSize: 10, color: colors.authPlaceholder },
  statSep: { width: 1, height: 28, backgroundColor: colors.authBorder },

  fareRow: { flexDirection: 'row', alignItems: 'center' },
  fareLabel: { fontSize: 14, fontWeight: '700', color: textColor },
  farePayment: { fontSize: 11, color: colors.authTextSecondary, marginTop: 2 },
  fareValue: { fontSize: 24, fontWeight: '800', color: accentText },
  receiptLink: { fontSize: 13, fontWeight: '700', color: accentText, textAlign: 'center', marginTop: 12 },

  ratingHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 16 },
  driverAvatar: {
    width: 44, height: 44, borderRadius: 22,
    backgroundColor: colors.turquoise,
    alignItems: 'center', justifyContent: 'center',
    marginRight: 12, flexShrink: 0,
  },
  driverAvatarText: { fontSize: 18, fontWeight: '700', color: colors.black },
  ratingTitle: { fontSize: 14, fontWeight: '700', color: textColor, marginBottom: 3 },
  starsRow: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginBottom: 10 },
  starIcon: { fontSize: 36, color: colors.authBorder },
  starIconFilled: { color: accentStar },
  ratingDesc: { textAlign: 'center', fontSize: 14, fontWeight: '600', color: textColor },

  tagsRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: 14 },
  tagChip: { borderRadius: 16, borderWidth: 1, borderColor: colors.authBorder, paddingHorizontal: 12, paddingVertical: 6 },
  tagChipAtiva: { backgroundColor: colors.turquoise, borderColor: colors.turquoise },
  tagChipText: { fontSize: 12, color: textColor },
  tagChipTextAtiva: { color: colors.black, fontWeight: '700' },

  commentInput: {
    backgroundColor: colors.authBg, borderRadius: 12,
    borderWidth: 1, borderColor: colors.authBorder,
    padding: 12, color: textColor, fontSize: 14,
    minHeight: 80,
  },

  confirmBtn: {
    backgroundColor: colors.turquoise, borderRadius: 14,
    paddingVertical: 16, alignItems: 'center',
    marginBottom: 12,
    shadowColor: colors.turquoise, shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35, shadowRadius: 12, elevation: 8,
  },
  confirmBtnText: { fontSize: 16, fontWeight: '700', color: colors.black },

  erroEnvio: { color: colors.error, fontSize: 13, textAlign: 'center', marginBottom: 10 },

  skipBtn: { paddingVertical: 12, alignItems: 'center' },
  skipBtnText: { fontSize: 14, color: colors.authTextSecondary },

  // Submitted state
  submittedBadge: {
    width: 80, height: 80, borderRadius: 40,
    backgroundColor: colors.success,
    alignItems: 'center', justifyContent: 'center',
    marginBottom: 20,
    shadowColor: colors.success, shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.5, shadowRadius: 16, elevation: 12,
  },
  submittedCheck: { fontSize: 40, color: textColor, fontWeight: '900' },
  submittedTitle: { fontSize: 22, fontWeight: '800', color: textColor, marginBottom: 8 },
  submittedSub: { fontSize: 14, color: colors.authTextSecondary },
  });
}
