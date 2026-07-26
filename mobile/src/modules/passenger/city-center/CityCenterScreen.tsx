import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useTheme, ThemeColors } from '@shared/theme';
import { Routes } from '@navigation/routes';
import DevNavBar from '@shared/components/DevNavBar/DevNavBar';

type Zone = { id: string; name: string; icon: string; demand: 'alta' | 'média' | 'baixa'; eta: string };
type PeakInfo = { period: string; level: 'alto' | 'médio' | 'baixo'; tip: string };
type Hotspot = { id: string; name: string; category: string; icon: string; distance: string };

const ZONES: Zone[] = [
  { id: 'centro',     name: 'Centro Histórico',    icon: '🏛️', demand: 'alta',  eta: '3 min' },
  { id: 'shopping',   name: 'Shopping Center',      icon: '🛍️', demand: 'média', eta: '6 min' },
  { id: 'aeroporto',  name: 'Aeroporto',            icon: '✈️', demand: 'alta',  eta: '18 min' },
  { id: 'rodoviaria', name: 'Rodoviária',           icon: '🚌', demand: 'média', eta: '11 min' },
  { id: 'hospital',   name: 'Hospital Central',     icon: '🏥', demand: 'baixa', eta: '8 min' },
  { id: 'univ',       name: 'Universidade Federal', icon: '🎓', demand: 'baixa', eta: '14 min' },
];

const PEAK_TIMES: PeakInfo[] = [
  { period: 'Agora (14h–16h)',  level: 'baixo', tip: 'Bom momento para viajar — poucos carros disponíveis e ruas livres.' },
  { period: 'Tarde (17h–19h)',  level: 'alto',  tip: 'Horário de pico. Solicite com antecedência ou aguarde 20 min.' },
  { period: 'Noite (19h–22h)', level: 'médio', tip: 'Movimento moderado. Disponibilidade normal de motoristas.' },
];

const HOTSPOTS: Hotspot[] = [
  { id: '1', name: 'Praça Central',    category: 'Lazer',      icon: '🌳', distance: '0,8 km' },
  { id: '2', name: 'Terminal Urbano',  category: 'Transporte', icon: '🚏', distance: '1,2 km' },
  { id: '3', name: 'Feirão da Cidade', category: 'Comércio',   icon: '🏪', distance: '1,5 km' },
  { id: '4', name: 'Parque Municipal', category: 'Lazer',      icon: '🌿', distance: '2,1 km' },
];

export default function CityCenterScreen() {
  const navigation = useNavigation<any>();
  const { colors } = useTheme();
  const s = createStyles(colors);
  const [selectedZone, setSelectedZone] = useState<string | null>(null);

  const DEMAND_COLOR = { alta: colors.error, média: colors.warning, baixa: colors.success } as const;
  const PEAK_COLOR   = { alto: colors.error, médio: colors.warning, baixo: colors.success } as const;

  return (
    <SafeAreaView style={s.container}>
      <View style={s.header}>
        <TouchableOpacity style={s.backBtn} onPress={() => navigation.goBack()} activeOpacity={0.7}>
          <Text style={s.backArrow}>‹</Text>
        </TouchableOpacity>
        <Text style={s.title}>Central da cidade</Text>
        <View style={s.backBtn} />
      </View>

      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>

        <View style={s.infoBanner}>
          <Text style={s.infoBannerIcon}>🏙️</Text>
          <View style={s.infoBannerText}>
            <Text style={s.infoBannerTitle}>São José dos Campos</Text>
            <Text style={s.infoBannerSub}>Destinos, demanda e dicas de circulação</Text>
          </View>
        </View>

        <View style={s.section}>
          <Text style={s.sectionTitle}>Zonas da cidade</Text>
          <View style={s.zonesCard}>
            {ZONES.map((zone, i) => {
              const dc = DEMAND_COLOR[zone.demand];
              const isSelected = selectedZone === zone.id;
              return (
                <TouchableOpacity
                  key={zone.id}
                  style={[s.zoneRow, i < ZONES.length - 1 && s.zoneBorder, isSelected && s.zoneRowSelected]}
                  onPress={() => setSelectedZone(isSelected ? null : zone.id)}
                  activeOpacity={0.75}
                >
                  <Text style={s.zoneIcon}>{zone.icon}</Text>
                  <View style={s.zoneInfo}>
                    <Text style={s.zoneName}>{zone.name}</Text>
                    <Text style={s.zoneEta}>Tempo estimado: {zone.eta}</Text>
                  </View>
                  <View style={[s.demandBadge, { backgroundColor: dc + '18', borderColor: dc + '40' }]}>
                    <View style={[s.demandDot, { backgroundColor: dc }]} />
                    <Text style={[s.demandText, { color: dc }]}>Demanda {zone.demand}</Text>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
          {selectedZone && (
            <TouchableOpacity
              style={s.requestBtn}
              onPress={() => navigation.navigate(Routes.PASSENGER_RIDE_REQUEST)}
              activeOpacity={0.85}
            >
              <Text style={s.requestBtnText}>
                Solicitar corrida para {ZONES.find((z) => z.id === selectedZone)?.name}
              </Text>
            </TouchableOpacity>
          )}
        </View>

        <View style={s.section}>
          <Text style={s.sectionTitle}>Previsão de tráfego</Text>
          <View style={s.peakCard}>
            {PEAK_TIMES.map((p, i) => {
              const pc = PEAK_COLOR[p.level];
              return (
                <View key={i} style={[s.peakRow, i < PEAK_TIMES.length - 1 && s.peakBorder]}>
                  <View style={[s.peakBar, { backgroundColor: pc }]} />
                  <View style={s.peakContent}>
                    <View style={s.peakHeader}>
                      <Text style={s.peakPeriod}>{p.period}</Text>
                      <Text style={[s.peakLevel, { color: pc }]}>
                        {p.level.charAt(0).toUpperCase() + p.level.slice(1)}
                      </Text>
                    </View>
                    <Text style={s.peakTip}>{p.tip}</Text>
                  </View>
                </View>
              );
            })}
          </View>
        </View>

        <View style={[s.section, { marginBottom: 40 }]}>
          <Text style={s.sectionTitle}>Pontos de interesse</Text>
          <View style={s.hotspotsCard}>
            {HOTSPOTS.map((h, i) => (
              <TouchableOpacity
                key={h.id}
                style={[s.hotspotRow, i < HOTSPOTS.length - 1 && s.hotspotBorder]}
                onPress={() => navigation.navigate(Routes.PASSENGER_RIDE_REQUEST)}
                activeOpacity={0.75}
              >
                <View style={s.hotspotIconWrap}>
                  <Text style={s.hotspotIcon}>{h.icon}</Text>
                </View>
                <View style={s.hotspotInfo}>
                  <Text style={s.hotspotName}>{h.name}</Text>
                  <Text style={s.hotspotCat}>{h.category} · {h.distance}</Text>
                </View>
                <Text style={s.hotspotChevron}>›</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

      </ScrollView>

      <DevNavBar
        label="Central Cidade"
        onPrev={() => navigation.navigate(Routes.PASSENGER_HOME)}
        onNext={() => navigation.navigate(Routes.PASSENGER_HOME)}
      />
    </SafeAreaView>
  );
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: c.authBg },
    header: {
      flexDirection: 'row', alignItems: 'center',
      paddingHorizontal: 16, paddingVertical: 14,
      borderBottomWidth: 1, borderBottomColor: c.authBorder,
    },
    backBtn: { width: 40, alignItems: 'center' },
    backArrow: { fontSize: 28, color: c.turquoise, lineHeight: 32, fontWeight: '300' },
    title: { flex: 1, textAlign: 'center', fontSize: 17, fontWeight: '700', color: c.text },

    scroll: { paddingBottom: 16 },

    infoBanner: {
      flexDirection: 'row', alignItems: 'center',
      marginHorizontal: 20, marginTop: 20,
      backgroundColor: c.authSurface,
      borderRadius: 16, borderWidth: 1, borderColor: c.authBorder, padding: 16,
    },
    infoBannerIcon: { fontSize: 32, marginRight: 14 },
    infoBannerText: { flex: 1 },
    infoBannerTitle: { fontSize: 16, fontWeight: '700', color: c.text, marginBottom: 3 },
    infoBannerSub: { fontSize: 12, color: c.authTextSecondary },

    section: { paddingHorizontal: 20, paddingTop: 24 },
    sectionTitle: {
      fontSize: 11, fontWeight: '700', color: c.authTextSecondary,
      textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 12,
    },

    zonesCard: {
      backgroundColor: c.authSurface,
      borderRadius: 16, borderWidth: 1, borderColor: c.authBorder, overflow: 'hidden',
    },
    zoneRow: { flexDirection: 'row', alignItems: 'center', padding: 14 },
    zoneRowSelected: { backgroundColor: c.turquoise + '08' },
    zoneBorder: { borderBottomWidth: 1, borderBottomColor: c.authBorder },
    zoneIcon: { fontSize: 22, marginRight: 12 },
    zoneInfo: { flex: 1 },
    zoneName: { fontSize: 14, fontWeight: '600', color: c.text, marginBottom: 2 },
    zoneEta: { fontSize: 11, color: c.authTextSecondary },
    demandBadge: {
      flexDirection: 'row', alignItems: 'center',
      borderWidth: 1, borderRadius: 8,
      paddingHorizontal: 7, paddingVertical: 4, gap: 5,
    },
    demandDot: { width: 6, height: 6, borderRadius: 3 },
    demandText: { fontSize: 10, fontWeight: '700' },

    requestBtn: {
      marginTop: 12,
      backgroundColor: c.turquoise, borderRadius: 14,
      paddingVertical: 14, alignItems: 'center',
      shadowColor: c.turquoise, shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.3, shadowRadius: 10, elevation: 6,
    },
    requestBtnText: { fontSize: 14, fontWeight: '700', color: c.black },

    peakCard: {
      backgroundColor: c.authSurface,
      borderRadius: 16, borderWidth: 1, borderColor: c.authBorder, overflow: 'hidden',
    },
    peakRow: { flexDirection: 'row', alignItems: 'stretch' },
    peakBorder: { borderBottomWidth: 1, borderBottomColor: c.authBorder },
    peakBar: { width: 3, flexShrink: 0 },
    peakContent: { flex: 1, padding: 14 },
    peakHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
    peakPeriod: { fontSize: 13, fontWeight: '600', color: c.text },
    peakLevel: { fontSize: 12, fontWeight: '700' },
    peakTip: { fontSize: 12, color: c.authTextSecondary, lineHeight: 18 },

    hotspotsCard: {
      backgroundColor: c.authSurface,
      borderRadius: 16, borderWidth: 1, borderColor: c.authBorder, overflow: 'hidden',
    },
    hotspotRow: { flexDirection: 'row', alignItems: 'center', padding: 14 },
    hotspotBorder: { borderBottomWidth: 1, borderBottomColor: c.authBorder },
    hotspotIconWrap: {
      width: 40, height: 40, borderRadius: 12,
      backgroundColor: c.turquoise + '18',
      alignItems: 'center', justifyContent: 'center', marginRight: 12,
    },
    hotspotIcon: { fontSize: 20 },
    hotspotInfo: { flex: 1 },
    hotspotName: { fontSize: 14, fontWeight: '600', color: c.text, marginBottom: 2 },
    hotspotCat: { fontSize: 12, color: c.authTextSecondary },
    hotspotChevron: { fontSize: 22, color: c.authTextSecondary, fontWeight: '300' },
  });
}
