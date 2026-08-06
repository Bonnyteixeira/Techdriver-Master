import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useTheme, useThemedStyles, ThemeColors } from '@shared/theme';
import { ScreenBackground } from '@shared/components';

type Period = 'today' | 'week' | 'month';

const DATA: Record<Period, {
  total: string; trips: number; average: string; online: string;
  bars: { label: string; value: number }[];
  categories: { name: string; pct: number; amount: string }[];
}> = {
  today: {
    total: 'R$ 62,75', trips: 5, average: 'R$ 12,55', online: '8h 20min',
    bars: [
      { label: '6h', value: 0 }, { label: '8h', value: 12.50 }, { label: '10h', value: 18.25 },
      { label: '12h', value: 0 }, { label: '14h', value: 20.00 }, { label: '16h', value: 12.00 }, { label: '18h', value: 0 },
    ],
    categories: [
      { name: 'TechEco', pct: 40, amount: 'R$ 25,10' },
      { name: 'TechConfort', pct: 60, amount: 'R$ 37,65' },
    ],
  },
  week: {
    total: 'R$ 319,20', trips: 25, average: 'R$ 12,77', online: '34h 10min',
    bars: [
      { label: 'Seg', value: 35.50 }, { label: 'Ter', value: 48.25 }, { label: 'Qua', value: 28.00 },
      { label: 'Qui', value: 62.75 }, { label: 'Sex', value: 58.40 }, { label: 'Sáb', value: 86.30 }, { label: 'Dom', value: 0 },
    ],
    categories: [
      { name: 'TechEco', pct: 44, amount: 'R$ 140,45' },
      { name: 'TechConfort', pct: 38, amount: 'R$ 121,30' },
      { name: 'TechPremium', pct: 18, amount: 'R$ 57,45' },
    ],
  },
  month: {
    total: 'R$ 1.247,80', trips: 98, average: 'R$ 12,73', online: '128h 45min',
    bars: [
      { label: 'Sem 1', value: 285.40 }, { label: 'Sem 2', value: 312.75 },
      { label: 'Sem 3', value: 330.20 }, { label: 'Sem 4', value: 319.45 },
    ],
    categories: [
      { name: 'TechEco', pct: 46, amount: 'R$ 574,00' },
      { name: 'TechConfort', pct: 36, amount: 'R$ 449,20' },
      { name: 'TechPremium', pct: 18, amount: 'R$ 224,60' },
    ],
  },
};

const PERIOD_LABELS: Record<Period, string> = {
  today: 'Hoje', week: 'Esta semana', month: 'Este mês',
};

function BarChart({ bars }: { bars: { label: string; value: number }[] }) {
  const bc = useThemedStyles(createBcStyles);
  const maxVal = Math.max(...bars.map((b) => b.value), 1);
  const MAX_H = 90;

  return (
    <View style={bc.container}>
      {bars.map((bar, i) => {
        const h = Math.max((bar.value / maxVal) * MAX_H, bar.value > 0 ? 6 : 0);
        return (
          <View key={i} style={bc.barCol}>
            {bar.value > 0 && (
              <Text style={bc.barValue}>
                {bar.value >= 100 ? `R$${Math.round(bar.value)}` : `R$${bar.value.toFixed(0)}`}
              </Text>
            )}
            <View style={bc.barTrack}>
              <View style={[bc.barFill, { height: h }]} />
            </View>
            <Text style={bc.barLabel}>{bar.label}</Text>
          </View>
        );
      })}
    </View>
  );
}

export default function EarningsScreen() {
  const navigation = useNavigation<any>();
  const { colors } = useTheme();
  const s = createStyles(colors);
  const [period, setPeriod] = useState<Period>('week');
  const d = DATA[period];

  const CAT_COLORS = [colors.turquoise, colors.avatarPurple, colors.starGold];

  return (
    <ScreenBackground>
    <SafeAreaView style={s.container}>
      <View style={s.header}>
        <TouchableOpacity style={s.backBtn} onPress={() => navigation.goBack()}>
          <Text style={s.backText}>‹</Text>
        </TouchableOpacity>
        <Text style={s.headerTitle}>Ganhos</Text>
        <View style={{ width: 32 }} />
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={s.scroll}>

        <View style={s.periodRow}>
          {(['today', 'week', 'month'] as Period[]).map((p) => (
            <TouchableOpacity
              key={p}
              style={[s.periodBtn, period === p && s.periodBtnActive]}
              onPress={() => setPeriod(p)}
              activeOpacity={0.8}
            >
              <Text style={[s.periodText, period === p && s.periodTextActive]}>
                {PERIOD_LABELS[p]}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <View style={s.totalCard}>
          <View style={s.totalCardInner}>
            <Text style={s.totalLabel}>{PERIOD_LABELS[period]}</Text>
            <Text style={s.totalValue}>{d.total}</Text>
          </View>
          <View style={s.statsGrid}>
            <View style={s.statItem}>
              <Text style={s.statValue}>{d.trips}</Text>
              <Text style={s.statLabel}>Corridas</Text>
            </View>
            <View style={s.statSep} />
            <View style={s.statItem}>
              <Text style={s.statValue}>{d.average}</Text>
              <Text style={s.statLabel}>Média</Text>
            </View>
            <View style={s.statSep} />
            <View style={s.statItem}>
              <Text style={s.statValue}>{d.online}</Text>
              <Text style={s.statLabel}>Online</Text>
            </View>
          </View>
          <View style={s.ring1} pointerEvents="none" />
          <View style={s.ring2} pointerEvents="none" />
        </View>

        <View style={s.section}>
          <Text style={s.sectionTitle}>Ganhos por período</Text>
          <View style={s.chartCard}>
            <BarChart bars={d.bars} />
          </View>
        </View>

        <View style={s.section}>
          <Text style={s.sectionTitle}>Por categoria</Text>
          <View style={s.catCard}>
            {d.categories.map((cat, i) => (
              <View key={cat.name} style={[s.catRow, i < d.categories.length - 1 && s.catBorder]}>
                <View style={[s.catDot, { backgroundColor: CAT_COLORS[i] }]} />
                <Text style={s.catName}>{cat.name}</Text>
                <View style={s.catBarWrap}>
                  <View style={[s.catBarFill, { width: `${cat.pct}%` as any, backgroundColor: CAT_COLORS[i] }]} />
                </View>
                <Text style={s.catPct}>{cat.pct}%</Text>
                <Text style={s.catAmount}>{cat.amount}</Text>
              </View>
            ))}
          </View>
        </View>

        <View style={[s.section, { marginBottom: 40 }]}>
          <Text style={s.sectionTitle}>Meta mensal</Text>
          <View style={s.goalCard}>
            <View style={s.goalHeader}>
              <Text style={s.goalTitle}>R$ 1.500,00</Text>
              <Text style={s.goalPct}>83%</Text>
            </View>
            <View style={s.goalTrack}>
              <View style={[s.goalFill, { width: '83%' }]} />
            </View>
            <Text style={s.goalSub}>Faltam R$ 252,20 para atingir sua meta.</Text>
          </View>
        </View>

      </ScrollView>
    </SafeAreaView>
    </ScreenBackground>
  );
}

function createBcStyles(c: ThemeColors) {
  return StyleSheet.create({
    container: { flexDirection: 'row', alignItems: 'flex-end', gap: 6, paddingTop: 8 },
    barCol: { flex: 1, alignItems: 'center' },
    barValue: { fontSize: 8, color: c.turquoise, fontWeight: '700', marginBottom: 3, textAlign: 'center' },
    barTrack: { width: '100%', height: 90, justifyContent: 'flex-end', backgroundColor: c.authBg, borderRadius: 6, overflow: 'hidden' },
    barFill: { width: '100%', backgroundColor: c.turquoise, borderRadius: 6, opacity: 0.85 },
    barLabel: { fontSize: 9, color: c.authPlaceholder, marginTop: 5, textAlign: 'center' },
  });
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    container: { flex: 1 },
    scroll: { paddingBottom: 16 },

    header: {
      flexDirection: 'row', alignItems: 'center',
      paddingHorizontal: 20, paddingVertical: 14,
      borderBottomWidth: 1, borderBottomColor: c.authBorder,
      backgroundColor: c.authSurface,
    },
    backBtn: { padding: 4 },
    backText: { fontSize: 28, color: c.text, lineHeight: 32 },
    headerTitle: { flex: 1, fontSize: 17, fontWeight: '700', color: c.text, textAlign: 'center' },

    periodRow: { flexDirection: 'row', padding: 20, gap: 10 },
    periodBtn: {
      flex: 1, paddingVertical: 9, borderRadius: 20,
      borderWidth: 1, borderColor: c.authBorder,
      backgroundColor: c.authSurface, alignItems: 'center',
    },
    periodBtnActive: { borderColor: c.turquoise, backgroundColor: c.turquoise + '15' },
    periodText: { fontSize: 12, color: c.authTextSecondary, fontWeight: '500' },
    periodTextActive: { color: c.turquoise, fontWeight: '700' },

    totalCard: {
      marginHorizontal: 20, marginBottom: 24,
      backgroundColor: c.authSurface,
      borderRadius: 20, borderWidth: 1, borderColor: c.success + '30',
      padding: 24, overflow: 'hidden',
    },
    totalCardInner: { zIndex: 1, marginBottom: 20 },
    totalLabel: { fontSize: 13, color: c.authTextSecondary, marginBottom: 6 },
    totalValue: { fontSize: 44, fontWeight: '800', color: c.success, letterSpacing: -1 },
    statsGrid: { flexDirection: 'row', alignItems: 'center' },
    statItem: { flex: 1, alignItems: 'center' },
    statValue: { fontSize: 14, fontWeight: '700', color: c.text, marginBottom: 3 },
    statLabel: { fontSize: 10, color: c.authPlaceholder },
    statSep: { width: 1, height: 28, backgroundColor: c.authBorder },
    ring1: {
      position: 'absolute', right: -40, top: -40,
      width: 160, height: 160, borderRadius: 80,
      borderWidth: 1.5, borderColor: c.success + '15',
    },
    ring2: {
      position: 'absolute', right: -80, top: -70,
      width: 240, height: 240, borderRadius: 120,
      borderWidth: 1, borderColor: c.success + '08',
    },

    section: { paddingHorizontal: 20, marginBottom: 20 },
    sectionTitle: {
      fontSize: 11, fontWeight: '700', color: c.authTextSecondary,
      textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 10,
    },

    chartCard: {
      backgroundColor: c.authSurface,
      borderRadius: 14, borderWidth: 1, borderColor: c.authBorder, padding: 16,
    },

    catCard: {
      backgroundColor: c.authSurface,
      borderRadius: 14, borderWidth: 1, borderColor: c.authBorder, overflow: 'hidden',
    },
    catRow: { flexDirection: 'row', alignItems: 'center', padding: 14, gap: 10 },
    catBorder: { borderBottomWidth: 1, borderBottomColor: c.authBorder },
    catDot: { width: 8, height: 8, borderRadius: 4, flexShrink: 0 },
    catName: { fontSize: 13, color: c.text, fontWeight: '500', width: 90 },
    catBarWrap: { flex: 1, height: 6, backgroundColor: c.authBg, borderRadius: 3, overflow: 'hidden' },
    catBarFill: { height: '100%', borderRadius: 3 },
    catPct: { fontSize: 12, color: c.authTextSecondary, width: 32, textAlign: 'right' },
    catAmount: { fontSize: 13, fontWeight: '700', color: c.text, width: 72, textAlign: 'right' },

    goalCard: {
      backgroundColor: c.authSurface,
      borderRadius: 14, borderWidth: 1, borderColor: c.authBorder, padding: 16,
    },
    goalHeader: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 10 },
    goalTitle: { fontSize: 20, fontWeight: '700', color: c.text },
    goalPct: { fontSize: 16, fontWeight: '700', color: c.turquoise },
    goalTrack: { height: 8, backgroundColor: c.authBg, borderRadius: 4, overflow: 'hidden', marginBottom: 10 },
    goalFill: { height: '100%', backgroundColor: c.turquoise, borderRadius: 4 },
    goalSub: { fontSize: 12, color: c.authTextSecondary },
  });
}
