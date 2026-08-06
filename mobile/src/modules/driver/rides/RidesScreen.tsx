import React, { useCallback, useRef, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useTheme, useThemedStyles, ThemeColors } from '@shared/theme';
import { Routes } from '@navigation/routes';
import MapRoadGrid from '@shared/components/MapRoadGrid';
import RideOfferScreen from '../components/RideOfferScreen';
import { MOCK_RIDE_OFFERS } from './mockRideOffers';

// ─── Map (chrome decorativo — sem dados de negócio, só ilustração de fundo) ──
function MapBackground() {
  const { colors } = useTheme();
  const map = createMapStyles(colors);
  return (
    <MapRoadGrid>
      <View style={map.originPin}>
        <View style={map.originPinCircle}><View style={map.originPinDot} /></View>
        <View style={map.originPinTail} />
      </View>
      <View style={map.destPin}>
        <View style={map.destPinCircle}><View style={map.destPinDot} /></View>
        <View style={map.destPinTail} />
      </View>
      <View style={map.routeLine} />
      <View style={map.driverDot}>
        <Text style={map.driverArrow}>▲</Text>
      </View>
      <View style={[map.carDot, { top: '22%', left: '18%' }]} />
      <View style={[map.carDot, { top: '65%', left: '72%' }]} />
    </MapRoadGrid>
  );
}

function createMapStyles(colors: ThemeColors) {
  return StyleSheet.create({
    originPin: { position: 'absolute', top: '35%', left: '30%', alignItems: 'center' },
    originPinCircle: { width: 24, height: 24, borderRadius: 12, backgroundColor: colors.pinOrigin, alignItems: 'center', justifyContent: 'center' },
    originPinDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.mapBg },
    originPinTail: { width: 0, height: 0, borderLeftWidth: 5, borderRightWidth: 5, borderTopWidth: 8, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderTopColor: colors.pinOrigin },
    destPin: { position: 'absolute', top: '20%', left: '60%', alignItems: 'center' },
    destPinCircle: { width: 26, height: 26, borderRadius: 13, backgroundColor: colors.turquoise, alignItems: 'center', justifyContent: 'center', shadowColor: colors.turquoise, shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.6, shadowRadius: 8, elevation: 6 },
    destPinDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: colors.mapBg },
    destPinTail: { width: 0, height: 0, borderLeftWidth: 5, borderRightWidth: 5, borderTopWidth: 9, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderTopColor: colors.turquoise },
    routeLine: { position: 'absolute', top: '30%', left: '32%', width: '30%', height: 2, backgroundColor: colors.turquoise, opacity: 0.45, transform: [{ rotate: '-15deg' }] },
    driverDot: { position: 'absolute', top: '42%', left: '20%', width: 28, height: 28, borderRadius: 14, backgroundColor: colors.turquoise, alignItems: 'center', justifyContent: 'center', shadowColor: colors.turquoise, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.7, shadowRadius: 8, elevation: 8 },
    driverArrow: { fontSize: 12, color: colors.mapBg },
    carDot: { position: 'absolute', width: 8, height: 8, borderRadius: 4, backgroundColor: 'rgba(0,212,232,0.4)' },
  });
}

// ─── Tela ────────────────────────────────────────────────────────────────────
// Antes desta correção, esta tela tinha seu próprio card de oferta MOCADO
// (MOCK_REQUEST fixo — "Ana Souza", "R$ 22,50", botão "Simular nova
// solicitação") — uma segunda implementação paralela do mesmo conceito do
// RideOfferScreen real (Split 2), nunca substituída quando ele foi criado.
//
// A oferta REAL não é mais escutada/renderizada aqui — isso agora vive só em
// DriverRideOfferOverlay (montado uma vez em AppNavigator). Duas telas
// escutando a mesma oferta ficavam montadas simultaneamente na pilha e
// criavam duas instâncias de useAudioPlayer pro mesmo som (ver esse arquivo).
// Esta tela cuida só da simulação local (__DEV__): "Simular nova solicitação"
// percorre alguns cenários em sequência (MOCK_RIDE_OFFERS) pra revisar o
// card fim a fim sem precisar de uma corrida real (ver feedback_foco_producao:
// remover quando não precisar mais testar assim).
export default function RidesScreen() {
  const navigation = useNavigation<any>();
  const s = useThemedStyles(createStyles);

  // `simIndex` = card visível agora (null = nenhum, silêncio). `nextSim` =
  // qual cenário mostrar da PRÓXIMA vez que "Simular" for tocado — gira pela
  // lista a cada toque, mas NÃO encadeia sozinho: resolver um cenário sempre
  // volta pro silêncio (mesmo comportamento de uma oferta real resolvida),
  // sem esse som de um cenário emendando direto no som do próximo.
  const [simIndex, setSimIndex] = useState<number | null>(null);
  const nextSimRef = useRef(0);
  const activeOffer = simIndex !== null ? MOCK_RIDE_OFFERS[simIndex] : null;

  const startSimulation = () => {
    setSimIndex(nextSimRef.current);
    nextSimRef.current = (nextSimRef.current + 1) % MOCK_RIDE_OFFERS.length;
  };

  const handleResolved = useCallback((result: 'accepted' | 'declined' | 'expired') => {
    setSimIndex(null);
    if (result === 'accepted') navigation.navigate(Routes.DRIVER_RIDE_ACTIVE);
  }, [navigation]);

  return (
    <View style={{ flex: 1 }}>
      <MapBackground />

      {!activeOffer && (
        <View style={s.sheet}>
          <View style={s.sheetHandle} />
          <View style={s.noRequestWrap}>
            <View style={s.noRequestIcon}>
              <Text style={s.noRequestIconText}>—</Text>
            </View>
            <Text style={s.noRequestTitle}>Nenhuma solicitação no momento</Text>
            <Text style={s.noRequestBody}>
              Você será avisado assim que uma nova corrida for oferecida.
            </Text>
          </View>
          {__DEV__ && (
            <TouchableOpacity style={s.simBtn} onPress={startSimulation} activeOpacity={0.8}>
              <Text style={s.simBtnText}>Simular nova solicitação (dev)</Text>
            </TouchableOpacity>
          )}
          <SafeAreaView edges={['bottom']} />
        </View>
      )}

      {activeOffer && (
        <RideOfferScreen offer={activeOffer} onResolved={handleResolved} simulated />
      )}
    </View>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    sheet: {
      position: 'absolute',
      bottom: 0, left: 0, right: 0,
      backgroundColor: colors.authSurface,
      borderTopLeftRadius: 24, borderTopRightRadius: 24,
      borderWidth: 1, borderColor: colors.authBorder,
      paddingHorizontal: 20, paddingBottom: 24,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: -4 },
      shadowOpacity: 0.45, shadowRadius: 16, elevation: 14,
    },
    sheetHandle: {
      width: 36, height: 4, borderRadius: 2,
      backgroundColor: colors.authBorder,
      alignSelf: 'center', marginTop: 10, marginBottom: 16,
    },
    noRequestWrap: { alignItems: 'center', paddingVertical: 24 },
    noRequestIcon: {
      width: 56, height: 56, borderRadius: 28,
      backgroundColor: colors.authBg, borderWidth: 1.5, borderColor: colors.authBorder,
      alignItems: 'center', justifyContent: 'center', marginBottom: 16,
    },
    noRequestIconText: { fontSize: 22, color: colors.authTextSecondary, fontWeight: '700' },
    noRequestTitle: { fontSize: 18, fontWeight: '700', color: colors.text, marginBottom: 8 },
    noRequestBody: { fontSize: 13, color: colors.authTextSecondary, textAlign: 'center' },
    simBtn: {
      borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.warning,
      borderRadius: 14, paddingVertical: 14, alignItems: 'center', marginTop: 8,
    },
    simBtnText: { fontSize: 13, color: colors.warning, fontWeight: '700' },
  });
}
