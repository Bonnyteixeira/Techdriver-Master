import React, { useState, useEffect, useRef } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, Animated, ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useTheme, ThemeColors } from '@shared/theme';
import { Routes } from '@navigation/routes';
import { usePassengerStore } from '../store/passenger.store';
import DevNavBar from '@shared/components/DevNavBar/DevNavBar';
import MapRoadGrid from '@shared/components/MapRoadGrid';

type Phase = 'searching' | 'matched' | 'driver_en_route' | 'driver_arrived';

const MOCK_DRIVER = {
  name: 'Carlos Silva',
  car: 'Honda Civic',
  color: 'Prata',
  plate: 'SJC-4E21',
  rating: 4.8,
  trips: 1247,
  initial: 'C',
};

// ─── Driver positions per phase ───────────────────────────────────────────────
const DRIVER_POS: Record<Phase, Pick<ViewStyle, 'top' | 'left'>> = {
  searching:       { top: '55%', left: '68%' },
  matched:         { top: '48%', left: '52%' },
  driver_en_route: { top: '44%', left: '38%' },
  driver_arrived:  { top: '41%', left: '30%' },
};

// ─── Map styles factory ───────────────────────────────────────────────────────
function createMapStyles(c: ThemeColors) {
  return StyleSheet.create({
    originOuter: {
      position: 'absolute', top: '40%', left: '32%',
      width: 44, height: 44, borderRadius: 22,
      backgroundColor: 'rgba(0,130,255,0.18)',
      alignItems: 'center', justifyContent: 'center',
    },
    originMid: { width: 26, height: 26, borderRadius: 13, backgroundColor: 'rgba(0,130,255,0.35)', alignItems: 'center', justifyContent: 'center' },
    originInner: { width: 12, height: 12, borderRadius: 6, backgroundColor: '#ffffff' },
    destPin: { position: 'absolute', top: '20%', left: '60%', alignItems: 'center' },
    destPinCircle: {
      width: 28, height: 28, borderRadius: 14,
      backgroundColor: c.turquoise,
      alignItems: 'center', justifyContent: 'center',
      shadowColor: c.turquoise, shadowOffset: { width: 0, height: 3 },
      shadowOpacity: 0.6, shadowRadius: 8, elevation: 6,
    },
    destPinDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: c.mapBg },
    destPinTail: {
      width: 0, height: 0,
      borderLeftWidth: 6, borderRightWidth: 6, borderTopWidth: 10,
      borderLeftColor: 'transparent', borderRightColor: 'transparent',
      borderTopColor: c.turquoise,
    },
    routeLine: {
      position: 'absolute', top: '34%', left: '35%',
      width: '28%', height: 2,
      backgroundColor: c.turquoise, opacity: 0.45,
      transform: [{ rotate: '-18deg' }],
    },
    driverDot: {
      position: 'absolute',
      width: 30, height: 30, borderRadius: 15,
      backgroundColor: c.turquoise,
      alignItems: 'center', justifyContent: 'center',
      shadowColor: c.turquoise, shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.7, shadowRadius: 8, elevation: 8,
    },
    driverArrow: { fontSize: 13, color: c.mapBg },
    carDot: { position: 'absolute', width: 8, height: 8, borderRadius: 4, backgroundColor: 'rgba(0,212,232,0.4)' },
  });
}

// ─── Map ─────────────────────────────────────────────────────────────────────
function MapBackground({ phase }: { phase: Phase }) {
  const { colors } = useTheme();
  const map = createMapStyles(colors);
  const pos = DRIVER_POS[phase];
  return (
    <MapRoadGrid>
      {/* Destination pin */}
      <View style={map.destPin}>
        <View style={map.destPinCircle}><View style={map.destPinDot} /></View>
        <View style={map.destPinTail} />
      </View>

      {/* Origin / passenger */}
      <View style={map.originOuter}>
        <View style={map.originMid}><View style={map.originInner} /></View>
      </View>

      {/* Route */}
      <View style={map.routeLine} />

      {/* Driver car */}
      <View style={[map.driverDot, { top: pos.top, left: pos.left }]}>
        <Text style={map.driverArrow}>▲</Text>
      </View>

      {/* Other cars */}
      <View style={[map.carDot, { top: '22%', left: '15%' }]} />
      <View style={[map.carDot, { top: '62%', left: '75%' }]} />
    </MapRoadGrid>
  );
}


// ─── Driver card ─────────────────────────────────────────────────────────────
function DriverCard() {
  const { colors } = useTheme();
  const s = createStyles(colors);
  return (
    <View style={s.driverCard}>
      <View style={s.driverAvatar}>
        <Text style={s.driverAvatarText}>{MOCK_DRIVER.initial}</Text>
      </View>
      <View style={{ flex: 1 }}>
        <View style={s.driverNameRow}>
          <Text style={s.driverName}>{MOCK_DRIVER.name}</Text>
          <View style={s.ratingRow}>
            <Text style={s.ratingStar}>★</Text>
            <Text style={s.ratingText}>{MOCK_DRIVER.rating}</Text>
          </View>
        </View>
        <Text style={s.driverTrips}>{MOCK_DRIVER.trips.toLocaleString('pt-BR')} corridas</Text>
        <View style={s.carRow}>
          <Text style={s.carText}>{MOCK_DRIVER.car} · {MOCK_DRIVER.color}</Text>
          <View style={s.plateBadge}>
            <Text style={s.plateText}>{MOCK_DRIVER.plate}</Text>
          </View>
        </View>
      </View>
    </View>
  );
}

// ─── Screen ──────────────────────────────────────────────────────────────────
export default function RideTrackingScreen() {
  const navigation = useNavigation<any>();
  const { destination } = usePassengerStore();
  const { colors } = useTheme();
  const s = createStyles(colors);

  const [phase, setPhase] = useState<Phase>('searching');
  const spinAnim = useRef(new Animated.Value(0)).current;
  const spinLoop = useRef<Animated.CompositeAnimation | null>(null);

  // Auto-advance phases for demo
  useEffect(() => {
    const t1 = setTimeout(() => setPhase('matched'), 3000);
    const t2 = setTimeout(() => setPhase('driver_en_route'), 6000);
    const t3 = setTimeout(() => setPhase('driver_arrived'), 11000);
    return () => { clearTimeout(t1); clearTimeout(t2); clearTimeout(t3); };
  }, []);

  // Spinner animation during searching
  useEffect(() => {
    if (phase === 'searching') {
      spinLoop.current = Animated.loop(
        Animated.timing(spinAnim, { toValue: 1, duration: 1200, useNativeDriver: true })
      );
      spinLoop.current.start();
      return () => {
        spinLoop.current?.stop();
        spinAnim.setValue(0);
      };
    }
  }, [phase]);

  const spin = spinAnim.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });

  const advancePhase = () => {
    if (phase === 'searching') setPhase('matched');
    else if (phase === 'matched') setPhase('driver_en_route');
    else if (phase === 'driver_en_route') setPhase('driver_arrived');
    else navigation.replace(Routes.PASSENGER_RIDE_ACTIVE);
  };

  // ── Sheet content per phase ───────────────────────────────────────────────
  const renderSheet = () => {
    if (phase === 'searching') {
      return (
        <>
          <View style={s.sheetHandle} />
          <View style={s.searchingWrap}>
            <Animated.View style={[s.spinner, { transform: [{ rotate: spin }] }]} />
            <Text style={s.searchingTitle}>Procurando motorista...</Text>
            <Text style={s.searchingBody}>
              Estamos localizando o motorista mais próximo de você.
            </Text>
          </View>
          {destination && (
            <View style={s.destRow}>
              <View style={s.destDot} />
              <Text style={s.destText} numberOfLines={1}>{destination.address}</Text>
            </View>
          )}
          <TouchableOpacity style={s.cancelBtn} onPress={() => navigation.goBack()} activeOpacity={0.8}>
            <Text style={s.cancelBtnText}>Cancelar corrida</Text>
          </TouchableOpacity>
        </>
      );
    }

    if (phase === 'matched') {
      return (
        <>
          <View style={s.sheetHandle} />
          <View style={s.foundRow}>
            <View style={s.foundBadge}>
              <Text style={s.foundCheck}>✓</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.foundTitle}>Motorista encontrado!</Text>
              <Text style={s.foundEta}>Chegando em aproximadamente 4 min</Text>
            </View>
          </View>
          <DriverCard />
          <View style={s.infoBar}>
            <Text style={s.infoBarText}>A caminho do seu local de embarque</Text>
          </View>
        </>
      );
    }

    // driver_arrived
    if (phase === 'driver_arrived') {
      return (
        <>
          <View style={s.sheetHandle} />
          <View style={s.arrivedRow}>
            <View style={s.arrivedBadge}>
              <Text style={s.arrivedBadgeCheck}>✓</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.arrivedTitle}>Seu motorista chegou!</Text>
              <Text style={s.arrivedSub}>Dirija-se ao veículo e prepare-se para embarcar.</Text>
            </View>
          </View>
          <DriverCard />
          <TouchableOpacity
            style={s.boardBtn}
            onPress={() => navigation.replace(Routes.PASSENGER_RIDE_ACTIVE)}
            activeOpacity={0.85}
          >
            <Text style={s.boardBtnText}>Embarcar  →</Text>
          </TouchableOpacity>
        </>
      );
    }

    // driver_en_route
    return (
      <>
        <View style={s.sheetHandle} />
        <View style={s.enRouteHeader}>
          <Text style={s.enRouteTitle}>Motorista a caminho</Text>
          <View style={s.etaBadge}>
            <Text style={s.etaBadgeText}>2 min</Text>
          </View>
        </View>
        <DriverCard />
        <View style={s.prepRow}>
          <View style={s.prepIcon}><View style={s.prepDot} /></View>
          <Text style={s.prepText}>Dirija-se ao local de embarque e prepare-se para a corrida.</Text>
        </View>
        <TouchableOpacity style={s.sosBtn} activeOpacity={0.85}>
          <View style={s.sosDotView} />
          <Text style={s.sosBtnText}>SOS — Emergência</Text>
        </TouchableOpacity>
      </>
    );
  };

  return (
    <View style={{ flex: 1 }}>
      <MapBackground phase={phase} />

      {/* SOS floating (searching phase) */}
      {phase === 'searching' && (
        <SafeAreaView style={s.floatSafe} pointerEvents="box-none">
          <TouchableOpacity style={s.floatSOS} activeOpacity={0.85}>
            <View style={s.floatSOSDot} />
            <Text style={s.floatSOSText}>SOS</Text>
          </TouchableOpacity>
        </SafeAreaView>
      )}

      {/* Bottom sheet */}
      <View style={s.sheet}>{renderSheet()}</View>

      <DevNavBar
        label={`Rastreamento · ${phase}`}
        onPrev={() => navigation.goBack()}
        onNext={advancePhase}
      />
    </View>
  );
}

// ─── Styles factory ───────────────────────────────────────────────────────────
function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    floatSafe: { position: 'absolute', top: 0, left: 0, right: 0 },
    floatSOS: {
      position: 'absolute', top: 12, right: 16,
      flexDirection: 'row', alignItems: 'center',
      backgroundColor: c.error,
      borderRadius: 20, paddingHorizontal: 14, paddingVertical: 8,
      shadowColor: c.error, shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.5, shadowRadius: 8, elevation: 8,
    },
    floatSOSDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: c.text, marginRight: 6 },
    floatSOSText: { fontSize: 14, fontWeight: '700', color: c.text },

    sheet: {
      position: 'absolute',
      bottom: 0, left: 0, right: 0,
      backgroundColor: c.authSurface,
      borderTopLeftRadius: 24, borderTopRightRadius: 24,
      borderWidth: 1, borderColor: c.authBorder,
      paddingHorizontal: 20, paddingBottom: 80,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: -4 },
      shadowOpacity: 0.45, shadowRadius: 16, elevation: 14,
    },
    sheetHandle: {
      width: 36, height: 4, borderRadius: 2,
      backgroundColor: c.authBorder,
      alignSelf: 'center', marginTop: 10, marginBottom: 16,
    },

    // Searching
    searchingWrap: { alignItems: 'center', paddingTop: 8, paddingBottom: 16 },
    spinner: {
      width: 54, height: 54, borderRadius: 27,
      borderWidth: 3,
      borderColor: c.turquoise,
      borderTopColor: 'transparent',
      marginBottom: 20,
    },
    searchingTitle: { fontSize: 18, fontWeight: '700', color: c.text, marginBottom: 8, textAlign: 'center' },
    searchingBody: { fontSize: 13, color: c.authTextSecondary, textAlign: 'center', lineHeight: 20 },
    destRow: {
      flexDirection: 'row', alignItems: 'center',
      backgroundColor: c.authBg, borderRadius: 10,
      padding: 12, marginBottom: 12,
      borderWidth: 1, borderColor: c.authBorder,
    },
    destDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: c.turquoise, marginRight: 10, flexShrink: 0 },
    destText: { fontSize: 13, color: c.authTextSecondary, flex: 1 },
    cancelBtn: {
      borderWidth: 1.5, borderColor: c.authBorder,
      borderRadius: 14, paddingVertical: 14, alignItems: 'center',
    },
    cancelBtnText: { fontSize: 15, fontWeight: '600', color: c.authTextSecondary },

    // Matched
    foundRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 16 },
    foundBadge: {
      width: 42, height: 42, borderRadius: 21,
      backgroundColor: c.turquoise,
      alignItems: 'center', justifyContent: 'center',
      marginRight: 14,
      shadowColor: c.turquoise, shadowOffset: { width: 0, height: 3 },
      shadowOpacity: 0.5, shadowRadius: 8, elevation: 6,
    },
    foundCheck: { fontSize: 22, color: c.black, fontWeight: '900' },
    foundTitle: { fontSize: 16, fontWeight: '700', color: c.text },
    foundEta: { fontSize: 13, color: c.turquoise, marginTop: 2 },
    infoBar: {
      marginTop: 12, paddingVertical: 10,
      backgroundColor: c.authBg, borderRadius: 10,
      borderWidth: 1, borderColor: c.authBorder,
      alignItems: 'center',
    },
    infoBarText: { fontSize: 13, color: c.authTextSecondary },

    // En route
    enRouteHeader: { flexDirection: 'row', alignItems: 'center', marginTop: 4, marginBottom: 16 },
    enRouteTitle: { flex: 1, fontSize: 17, fontWeight: '700', color: c.text },
    etaBadge: {
      backgroundColor: c.turquoise + '20',
      borderRadius: 10, paddingHorizontal: 12, paddingVertical: 4,
      borderWidth: 1, borderColor: c.turquoise + '40',
    },
    etaBadgeText: { fontSize: 13, fontWeight: '700', color: c.turquoise },
    prepRow: { flexDirection: 'row', alignItems: 'flex-start', marginTop: 12, marginBottom: 12 },
    prepIcon: {
      width: 24, height: 24, borderRadius: 12,
      backgroundColor: c.authBg, borderWidth: 1, borderColor: c.authBorder,
      alignItems: 'center', justifyContent: 'center',
      marginRight: 10, marginTop: 1, flexShrink: 0,
    },
    prepDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: c.turquoise },
    prepText: { flex: 1, fontSize: 13, color: c.authTextSecondary, lineHeight: 20 },
    sosBtn: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
      backgroundColor: c.error + '15', borderRadius: 12,
      paddingVertical: 12,
      borderWidth: 1, borderColor: c.error + '35',
    },
    sosDotView: { width: 8, height: 8, borderRadius: 4, backgroundColor: c.error, marginRight: 8 },
    sosBtnText: { fontSize: 14, fontWeight: '700', color: c.error },

    // Driver arrived
    arrivedRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 16, gap: 14 },
    arrivedBadge: {
      width: 46, height: 46, borderRadius: 23,
      backgroundColor: c.success,
      alignItems: 'center', justifyContent: 'center',
      shadowColor: c.success, shadowOffset: { width: 0, height: 3 },
      shadowOpacity: 0.5, shadowRadius: 8, elevation: 6, flexShrink: 0,
    },
    arrivedBadgeCheck: { fontSize: 24, color: c.text, fontWeight: '900' },
    arrivedTitle: { fontSize: 16, fontWeight: '700', color: c.text, marginBottom: 3 },
    arrivedSub: { fontSize: 13, color: c.authTextSecondary, lineHeight: 18 },
    boardBtn: {
      backgroundColor: c.turquoise, borderRadius: 14,
      paddingVertical: 15, alignItems: 'center', marginTop: 12,
      shadowColor: c.turquoise, shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.35, shadowRadius: 12, elevation: 8,
    },
    boardBtnText: { fontSize: 16, fontWeight: '700', color: c.black },

    // Driver card
    driverCard: {
      flexDirection: 'row', alignItems: 'center',
      backgroundColor: c.authBg,
      borderRadius: 14, padding: 14,
      borderWidth: 1, borderColor: c.authBorder,
    },
    driverAvatar: {
      width: 48, height: 48, borderRadius: 24,
      backgroundColor: c.turquoise,
      alignItems: 'center', justifyContent: 'center',
      marginRight: 14,
      shadowColor: c.turquoise, shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.4, shadowRadius: 8, elevation: 4,
    },
    driverAvatarText: { fontSize: 20, fontWeight: '700', color: c.black },
    driverNameRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 2 },
    driverName: { flex: 1, fontSize: 15, fontWeight: '700', color: c.text },
    ratingRow: { flexDirection: 'row', alignItems: 'center' },
    ratingStar: { fontSize: 14, color: c.starGold, marginRight: 3 },
    ratingText: { fontSize: 13, fontWeight: '600', color: c.text },
    driverTrips: { fontSize: 11, color: c.authPlaceholder, marginBottom: 6 },
    carRow: { flexDirection: 'row', alignItems: 'center' },
    carText: { fontSize: 12, color: c.authTextSecondary, flex: 1 },
    plateBadge: {
      backgroundColor: c.authSurface, borderRadius: 6,
      paddingHorizontal: 8, paddingVertical: 3,
      borderWidth: 1, borderColor: c.authBorder,
    },
    plateText: { fontSize: 11, fontWeight: '700', color: c.text, letterSpacing: 0.5 },
  });
}
