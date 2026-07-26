import React, { useState, useEffect, useRef } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useTheme, useThemedStyles, ThemeColors } from '@shared/theme';
import { Routes } from '@navigation/routes';
import { usePassengerStore } from '../store/passenger.store';
import DevNavBar from '@shared/components/DevNavBar/DevNavBar';
import MapRoadGrid from '@shared/components/MapRoadGrid';

// ─── Static ride data ────────────────────────────────────────────────────────
const DRIVER = {
  name: 'Carlos Mendes',
  initial: 'C',
  rating: 4.8,
  car: 'Honda Civic · ABC-1234',
};

const ORIGIN = 'Shopping Vale Sul';
const ETA_MIN = 12;
const DISTANCE_KM = 4.2;

// ─── Car positions (6 steps: 0%→20%→40%→60%→80%→100%) ───────────────────────
const CAR_POS: Pick<ViewStyle, 'top' | 'left'>[] = [
  { top: '44%', left: '28%' },
  { top: '40%', left: '35%' },
  { top: '35%', left: '43%' },
  { top: '30%', left: '51%' },
  { top: '25%', left: '57%' },
  { top: '21%', left: '62%' },
];

// ─── Map ─────────────────────────────────────────────────────────────────────
function MapBackground({ posIndex }: { posIndex: number }) {
  const map = useThemedStyles(createMapStyles);
  const pos = CAR_POS[posIndex];
  return (
    <MapRoadGrid>
      {/* Origin — faded (passenger was picked up here) */}
      <View style={map.originOuter}>
        <View style={map.originMid}><View style={map.originInner} /></View>
      </View>
      {/* Route */}
      <View style={map.routeLine} />
      {/* Destination pin */}
      <View style={map.destPin}>
        <View style={map.destPinCircle}><View style={map.destPinDot} /></View>
        <View style={map.destPinTail} />
      </View>
      {/* Moving car */}
      <View style={[map.carDot, pos]}>
        <Text style={map.carArrow}>▲</Text>
      </View>
      {/* Ambient */}
      <View style={[map.ambientDot, { top: '22%', left: '15%' }]} />
      <View style={[map.ambientDot, { top: '65%', left: '74%' }]} />
    </MapRoadGrid>
  );
}

function createMapStyles(colors: ThemeColors) {
  return StyleSheet.create({
  originOuter: {
    position: 'absolute', top: '43%', left: '25%',
    width: 32, height: 32, borderRadius: 16,
    backgroundColor: 'rgba(0,130,255,0.12)',
    alignItems: 'center', justifyContent: 'center',
  },
  originMid: { width: 20, height: 20, borderRadius: 10, backgroundColor: 'rgba(0,130,255,0.25)', alignItems: 'center', justifyContent: 'center' },
  originInner: { width: 8, height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.5)' },
  routeLine: {
    position: 'absolute', top: '32%', left: '30%',
    width: '34%', height: 2,
    backgroundColor: colors.turquoise, opacity: 0.5,
    transform: [{ rotate: '-18deg' }],
  },
  destPin: { position: 'absolute', top: '19%', left: '60%', alignItems: 'center' },
  destPinCircle: {
    width: 30, height: 30, borderRadius: 15,
    backgroundColor: colors.turquoise,
    alignItems: 'center', justifyContent: 'center',
    shadowColor: colors.turquoise, shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.8, shadowRadius: 10, elevation: 10,
  },
  destPinDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.mapBg },
  destPinTail: {
    width: 0, height: 0,
    borderLeftWidth: 6, borderRightWidth: 6, borderTopWidth: 10,
    borderLeftColor: 'transparent', borderRightColor: 'transparent',
    borderTopColor: colors.turquoise,
  },
  carDot: {
    position: 'absolute',
    width: 34, height: 34, borderRadius: 17,
    backgroundColor: colors.turquoise,
    alignItems: 'center', justifyContent: 'center',
    shadowColor: colors.turquoise, shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.8, shadowRadius: 10, elevation: 12,
  },
  carArrow: { fontSize: 15, color: colors.mapBg, fontWeight: '800' },
  ambientDot: { position: 'absolute', width: 8, height: 8, borderRadius: 4, backgroundColor: 'rgba(0,212,232,0.35)' },
  });
}

// ─── Screen ──────────────────────────────────────────────────────────────────
export default function RideActiveScreen() {
  const navigation = useNavigation<any>();
  const { colors } = useTheme();
  const s = useThemedStyles(createStyles);
  const { destination, selectedCategory } = usePassengerStore();

  const [progress, setProgress] = useState(0);
  const [arrived, setArrived] = useState(false);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const destAddress = destination?.address ?? 'Aeroporto SJC';
  const category = selectedCategory?.name ?? 'TechConfort';
  const fareValue = selectedCategory?.estimatedFare
    ? `R$ ${selectedCategory.estimatedFare.toFixed(2).replace('.', ',')}`
    : 'R$ 22,50';

  useEffect(() => {
    intervalRef.current = setInterval(() => {
      setProgress((p) => (p >= 100 ? 100 : p + 3));
    }, 500);
    return () => { if (intervalRef.current) clearInterval(intervalRef.current); };
  }, []);

  useEffect(() => {
    if (progress >= 100) {
      if (intervalRef.current) clearInterval(intervalRef.current);
      setArrived(true);
    }
  }, [progress]);

  const handleFinish = () => navigation.replace(Routes.PASSENGER_RIDE_COMPLETED);

  const etaMin = arrived ? 0 : Math.max(0, Math.ceil(ETA_MIN * (1 - progress / 100)));
  const distLeft = (DISTANCE_KM * (1 - progress / 100)).toFixed(1);
  const posIndex = Math.min(5, Math.floor(progress / 20));

  return (
    <View style={{ flex: 1 }}>
      <MapBackground posIndex={posIndex} />

      {/* Float status pill */}
      <SafeAreaView style={s.floatSafe} pointerEvents="box-none">
        <View style={[s.pill, arrived && s.pillArrived]}>
          <View style={[s.pillDot, arrived && s.pillDotArrived]} />
          <Text style={[s.pillText, arrived && s.pillTextArrived]}>
            {arrived ? 'Você chegou ao destino!' : `Em corrida · ETA ${etaMin} min`}
          </Text>
        </View>
      </SafeAreaView>

      {/* Bottom sheet */}
      <View style={s.sheet}>
        <View style={s.sheetHandle} />

        {/* Driver row */}
        <View style={s.driverRow}>
          <View style={s.avatar}>
            <Text style={s.avatarText}>{DRIVER.initial}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={s.driverName}>{DRIVER.name}</Text>
            <View style={s.driverMeta}>
              <Text style={s.star}>★</Text>
              <Text style={s.rating}> {DRIVER.rating}</Text>
              <Text style={s.car}> · {DRIVER.car}</Text>
            </View>
          </View>
          <View style={s.catBadge}>
            <Text style={s.catText}>{category}</Text>
          </View>
        </View>

        {/* Route */}
        <View style={s.routeCard}>
          <View style={s.routeRow}>
            <View style={s.dotBlue} />
            <Text style={s.routeText} numberOfLines={1}>{ORIGIN}</Text>
          </View>
          <View style={s.connector} />
          <View style={s.routeRow}>
            <View style={s.dotTurq} />
            <Text style={s.routeText} numberOfLines={1}>{destAddress}</Text>
          </View>
        </View>

        {/* Progress */}
        <View style={s.progressSection}>
          <View style={s.progressHeader}>
            <Text style={s.progressLabel}>{arrived ? 'Chegamos! 🎉' : 'Progresso da corrida'}</Text>
            <Text style={[s.progressPct, arrived && { color: colors.success }]}>{progress}%</Text>
          </View>
          <View style={s.track}>
            <View style={{ flex: Math.max(progress, 0.5), backgroundColor: arrived ? colors.success : colors.turquoise, borderRadius: 4 }} />
            <View style={{ flex: Math.max(100 - progress, 0.5) }} />
          </View>
          {!arrived && (
            <Text style={s.progressSub}>
              Distância restante: ~{distLeft} km · {fareValue}
            </Text>
          )}
        </View>

        {/* SOS */}
        <TouchableOpacity
          style={s.sosRow}
          onPress={() => navigation.navigate(Routes.PASSENGER_SOS)}
          activeOpacity={0.8}
        >
          <View style={s.sosDot} />
          <Text style={s.sosText}>SOS — Emergência</Text>
        </TouchableOpacity>

        {/* Action */}
        {arrived ? (
          <TouchableOpacity style={s.finishActive} onPress={handleFinish} activeOpacity={0.85}>
            <Text style={s.finishActiveText}>Desembarcar  →</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity style={s.finishEarly} onPress={handleFinish} activeOpacity={0.75}>
            <Text style={s.finishEarlyText}>Encerrar corrida</Text>
          </TouchableOpacity>
        )}
      </View>

      <DevNavBar
        label={`Corrida Ativa · ${progress}%`}
        onPrev={() => navigation.goBack()}
        onNext={handleFinish}
      />
    </View>
  );
}

// ─── Styles ──────────────────────────────────────────────────────────────────
function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
  floatSafe: { position: 'absolute', top: 0, left: 0, right: 0, alignItems: 'center' },
  pill: {
    flexDirection: 'row', alignItems: 'center',
    marginTop: 16, paddingHorizontal: 16, paddingVertical: 8,
    borderRadius: 20, borderWidth: 1,
    borderColor: colors.turquoise + '40', backgroundColor: colors.turquoise + '18',
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.4, shadowRadius: 8, elevation: 6,
  },
  pillArrived: { borderColor: colors.success + '50', backgroundColor: colors.success + '20' },
  pillDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.turquoise, marginRight: 8 },
  pillDotArrived: { backgroundColor: colors.success },
  pillText: { fontSize: 13, fontWeight: '600', color: colors.turquoise },
  pillTextArrived: { color: colors.success },

  sheet: {
    position: 'absolute', bottom: 0, left: 0, right: 0,
    backgroundColor: colors.authSurface,
    borderTopLeftRadius: 24, borderTopRightRadius: 24,
    borderWidth: 1, borderColor: colors.authBorder,
    paddingHorizontal: 20, paddingBottom: 80,
    shadowColor: '#000', shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.45, shadowRadius: 16, elevation: 14,
  },
  sheetHandle: {
    width: 36, height: 4, borderRadius: 2,
    backgroundColor: colors.authBorder,
    alignSelf: 'center', marginTop: 10, marginBottom: 14,
  },

  driverRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  avatar: {
    width: 44, height: 44, borderRadius: 22,
    backgroundColor: colors.avatarPurple,
    alignItems: 'center', justifyContent: 'center',
    marginRight: 12, flexShrink: 0,
  },
  avatarText: { fontSize: 18, fontWeight: '700', color: colors.text },
  driverName: { fontSize: 15, fontWeight: '700', color: colors.text, marginBottom: 3 },
  driverMeta: { flexDirection: 'row', alignItems: 'center' },
  star: { fontSize: 12, color: colors.starGold },
  rating: { fontSize: 12, fontWeight: '600', color: colors.text },
  car: { fontSize: 12, color: colors.authTextSecondary },
  catBadge: {
    backgroundColor: colors.turquoise + '18',
    borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4,
    borderWidth: 1, borderColor: colors.turquoise + '30',
  },
  catText: { fontSize: 10, fontWeight: '700', color: colors.turquoise },

  routeCard: {
    backgroundColor: colors.authBg, borderRadius: 12,
    borderWidth: 1, borderColor: colors.authBorder,
    padding: 12, marginBottom: 12,
  },
  routeRow: { flexDirection: 'row', alignItems: 'center' },
  connector: { width: 1.5, height: 12, backgroundColor: colors.authBorder, marginLeft: 4.75, marginVertical: 3 },
  dotBlue: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.pinOrigin, marginRight: 10, flexShrink: 0 },
  dotTurq: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.turquoise, marginRight: 10, flexShrink: 0 },
  routeText: { fontSize: 13, color: colors.text, fontWeight: '500', flex: 1 },

  progressSection: { marginBottom: 12 },
  progressHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  progressLabel: { fontSize: 12, fontWeight: '700', color: colors.authTextSecondary, textTransform: 'uppercase', letterSpacing: 0.5 },
  progressPct: { fontSize: 13, fontWeight: '700', color: colors.turquoise },
  track: {
    flexDirection: 'row', height: 6,
    backgroundColor: colors.authBorder, borderRadius: 4, overflow: 'hidden',
  },
  progressSub: { fontSize: 11, color: colors.authPlaceholder, marginTop: 6 },

  sosRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.error + '12', borderRadius: 10,
    paddingVertical: 9, borderWidth: 1, borderColor: colors.error + '30',
    marginBottom: 10,
  },
  sosDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.error, marginRight: 8 },
  sosText: { fontSize: 13, fontWeight: '700', color: colors.error },

  finishActive: {
    backgroundColor: colors.success, borderRadius: 14,
    paddingVertical: 15, alignItems: 'center',
    shadowColor: colors.success, shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35, shadowRadius: 12, elevation: 8,
  },
  finishActiveText: { fontSize: 16, fontWeight: '700', color: colors.text },
  finishEarly: {
    borderWidth: 1.5, borderColor: colors.authBorder,
    borderRadius: 14, paddingVertical: 13, alignItems: 'center',
  },
  finishEarlyText: { fontSize: 14, fontWeight: '600', color: colors.authTextSecondary },
  });
}
