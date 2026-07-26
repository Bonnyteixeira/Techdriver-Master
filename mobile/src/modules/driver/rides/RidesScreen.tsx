import React, { useState, useEffect, useRef } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, Animated,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useTheme, useThemedStyles, ThemeColors } from '@shared/theme';
import { Routes } from '@navigation/routes';
import DevNavBar from '@shared/components/DevNavBar/DevNavBar';
import MapRoadGrid from '@shared/components/MapRoadGrid';

const COUNTDOWN_SECS = 20;

const MOCK_REQUEST = {
  passengerName: 'Ana Souza',
  passengerInitial: 'A',
  passengerRating: 4.9,
  origin: 'Univap – Universidade do Vale do Paraíba',
  originArea: 'Urbanova',
  destination: 'Shopping Vale Sul',
  destinationArea: 'Centro',
  distanceKm: '4,2 km',
  durationMin: '12 min',
  fare: 'R$ 22,50',
  category: 'TechConfort',
};

// ─── Map ─────────────────────────────────────────────────────────────────────
function MapBackground() {
  const { colors } = useTheme();
  const map = createMapStyles(colors);
  return (
    <MapRoadGrid>
      {/* Origin pin */}
      <View style={map.originPin}>
        <View style={map.originPinCircle}><View style={map.originPinDot} /></View>
        <View style={map.originPinTail} />
      </View>
      {/* Destination pin */}
      <View style={map.destPin}>
        <View style={map.destPinCircle}><View style={map.destPinDot} /></View>
        <View style={map.destPinTail} />
      </View>
      {/* Route */}
      <View style={map.routeLine} />
      {/* Driver dot */}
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

// ─── Countdown ring ───────────────────────────────────────────────────────────
function CountdownRing({ seconds, total }: { seconds: number; total: number }) {
  const { colors } = useTheme();
  const cd = createCdStyles(colors);
  const progress = seconds / total;
  const color = seconds <= 5 ? colors.error : seconds <= 10 ? colors.warning : colors.turquoise;
  return (
    <View style={cd.wrap}>
      <View style={[cd.ring, { borderColor: color + '30' }]}>
        <View style={[cd.fill, { borderColor: color }]} />
        <View style={cd.center}>
          <Text style={[cd.number, { color }]}>{seconds}</Text>
          <Text style={cd.label}>seg</Text>
        </View>
      </View>
    </View>
  );
}

function createCdStyles(colors: ThemeColors) {
  return StyleSheet.create({
  wrap: { alignItems: 'center', marginBottom: 0 },
  ring: { width: 64, height: 64, borderRadius: 32, borderWidth: 4, alignItems: 'center', justifyContent: 'center' },
  fill: { position: 'absolute', width: 64, height: 64, borderRadius: 32, borderWidth: 4 },
  center: { alignItems: 'center' },
  number: { fontSize: 20, fontWeight: '800', lineHeight: 24 },
  label: { fontSize: 9, color: colors.authTextSecondary, fontWeight: '600' },
  });
}

// ─── Screen ──────────────────────────────────────────────────────────────────
export default function RidesScreen() {
  const navigation = useNavigation<any>();
  const s = useThemedStyles(createStyles);
  const [countdown, setCountdown] = useState(COUNTDOWN_SECS);
  const [declined, setDeclined] = useState(false);

  useEffect(() => {
    if (declined) return;
    if (countdown <= 0) { setDeclined(true); return; }
    const t = setTimeout(() => setCountdown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [countdown, declined]);

  const handleAccept = () => navigation.replace(Routes.DRIVER_RIDE_ACTIVE);
  const handleDecline = () => setDeclined(true);
  const handleReset = () => { setDeclined(false); setCountdown(COUNTDOWN_SECS); };

  if (declined || countdown <= 0) {
    return (
      <View style={{ flex: 1 }}>
        <MapBackground />
        <View style={s.sheet}>
          <View style={s.sheetHandle} />
          <View style={s.noRequestWrap}>
            <View style={s.noRequestIcon}>
              <Text style={s.noRequestIconText}>—</Text>
            </View>
            <Text style={s.noRequestTitle}>
              {countdown <= 0 ? 'Tempo esgotado' : 'Corrida recusada'}
            </Text>
            <Text style={s.noRequestBody}>
              Aguardando nova solicitação de corrida...
            </Text>
          </View>
          <TouchableOpacity style={s.resetBtn} onPress={handleReset} activeOpacity={0.8}>
            <Text style={s.resetBtnText}>Simular nova solicitação</Text>
          </TouchableOpacity>
        </View>
        <DevNavBar
          label="Solicitações"
          onPrev={() => navigation.goBack()}
          onNext={handleReset}
        />
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <MapBackground />

      {/* Back button */}
      <SafeAreaView style={s.floatSafe} pointerEvents="box-none">
        <TouchableOpacity style={s.floatBack} onPress={() => navigation.goBack()}>
          <Text style={s.floatBackText}>‹</Text>
        </TouchableOpacity>
        <View style={s.newRequestBadge}>
          <View style={s.newRequestDot} />
          <Text style={s.newRequestText}>Nova solicitação</Text>
        </View>
      </SafeAreaView>

      {/* Request sheet */}
      <View style={s.sheet}>
        <View style={s.sheetHandle} />

        {/* Header row: passenger + countdown */}
        <View style={s.headerRow}>
          <View style={s.passengerAvatar}>
            <Text style={s.passengerAvatarText}>{MOCK_REQUEST.passengerInitial}</Text>
          </View>
          <View style={{ flex: 1, marginLeft: 12 }}>
            <Text style={s.passengerName}>{MOCK_REQUEST.passengerName}</Text>
            <View style={s.ratingRow}>
              <Text style={s.ratingStar}>★</Text>
              <Text style={s.ratingText}>{MOCK_REQUEST.passengerRating}</Text>
              <Text style={s.categoryBadgeText}> · {MOCK_REQUEST.category}</Text>
            </View>
          </View>
          <CountdownRing seconds={countdown} total={COUNTDOWN_SECS} />
        </View>

        {/* Route */}
        <View style={s.routeCard}>
          <View style={s.routeRow}>
            <View style={s.dotBlue} />
            <View style={{ flex: 1, marginLeft: 10 }}>
              <Text style={s.routeAddr} numberOfLines={1}>{MOCK_REQUEST.origin}</Text>
              <Text style={s.routeArea}>{MOCK_REQUEST.originArea}</Text>
            </View>
          </View>
          <View style={s.routeConnector} />
          <View style={s.routeRow}>
            <View style={s.dotTurq} />
            <View style={{ flex: 1, marginLeft: 10 }}>
              <Text style={s.routeAddr} numberOfLines={1}>{MOCK_REQUEST.destination}</Text>
              <Text style={s.routeArea}>{MOCK_REQUEST.destinationArea}</Text>
            </View>
          </View>
        </View>

        {/* Stats row */}
        <View style={s.statsRow}>
          <View style={s.statItem}>
            <Text style={s.statValue}>{MOCK_REQUEST.distanceKm}</Text>
            <Text style={s.statLabel}>Distância</Text>
          </View>
          <View style={s.statSep} />
          <View style={s.statItem}>
            <Text style={s.statValue}>{MOCK_REQUEST.durationMin}</Text>
            <Text style={s.statLabel}>Tempo est.</Text>
          </View>
          <View style={s.statSep} />
          <View style={s.statItem}>
            <Text style={[s.statValue, s.statFare]}>{MOCK_REQUEST.fare}</Text>
            <Text style={s.statLabel}>Valor</Text>
          </View>
        </View>

        {/* Actions */}
        <View style={s.actionRow}>
          <TouchableOpacity style={s.declineBtn} onPress={handleDecline} activeOpacity={0.8}>
            <Text style={s.declineBtnText}>Recusar</Text>
          </TouchableOpacity>
          <TouchableOpacity style={s.acceptBtn} onPress={handleAccept} activeOpacity={0.85}>
            <Text style={s.acceptBtnText}>Aceitar corrida</Text>
          </TouchableOpacity>
        </View>
      </View>

      <DevNavBar
        label="Solicitação recebida"
        onPrev={() => navigation.goBack()}
        onNext={handleAccept}
      />
    </View>
  );
}

// ─── Styles ──────────────────────────────────────────────────────────────────
function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
  floatSafe: { position: 'absolute', top: 0, left: 0, right: 0, flexDirection: 'row', alignItems: 'flex-start', paddingHorizontal: 16 },
  floatBack: {
    marginTop: 16, width: 40, height: 40, borderRadius: 20,
    backgroundColor: colors.authSurface,
    borderWidth: 1, borderColor: colors.authBorder,
    alignItems: 'center', justifyContent: 'center',
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.5, shadowRadius: 8, elevation: 6,
  },
  floatBackText: { fontSize: 26, color: colors.text, lineHeight: 30 },
  newRequestBadge: {
    flexDirection: 'row', alignItems: 'center',
    marginTop: 22, marginLeft: 10,
    backgroundColor: colors.turquoise + '20',
    borderRadius: 20, paddingHorizontal: 12, paddingVertical: 6,
    borderWidth: 1, borderColor: colors.turquoise + '40',
  },
  newRequestDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.turquoise, marginRight: 6 },
  newRequestText: { fontSize: 13, fontWeight: '600', color: colors.turquoise },

  sheet: {
    position: 'absolute',
    bottom: 0, left: 0, right: 0,
    backgroundColor: colors.authSurface,
    borderTopLeftRadius: 24, borderTopRightRadius: 24,
    borderWidth: 1, borderColor: colors.authBorder,
    paddingHorizontal: 20, paddingBottom: 80,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.45, shadowRadius: 16, elevation: 14,
  },
  sheetHandle: {
    width: 36, height: 4, borderRadius: 2,
    backgroundColor: colors.authBorder,
    alignSelf: 'center', marginTop: 10, marginBottom: 16,
  },

  headerRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 16 },
  passengerAvatar: {
    width: 48, height: 48, borderRadius: 24,
    backgroundColor: colors.avatarPurple,
    alignItems: 'center', justifyContent: 'center',
    flexShrink: 0,
  },
  passengerAvatarText: { fontSize: 20, fontWeight: '700', color: colors.text },
  passengerName: { fontSize: 16, fontWeight: '700', color: colors.text, marginBottom: 3 },
  ratingRow: { flexDirection: 'row', alignItems: 'center' },
  ratingStar: { fontSize: 13, color: colors.starGold },
  ratingText: { fontSize: 13, fontWeight: '600', color: colors.text, marginLeft: 3 },
  categoryBadgeText: { fontSize: 12, color: colors.authTextSecondary },

  routeCard: {
    backgroundColor: colors.authBg, borderRadius: 12,
    borderWidth: 1, borderColor: colors.authBorder,
    padding: 14, marginBottom: 12,
  },
  routeRow: { flexDirection: 'row', alignItems: 'flex-start' },
  routeAddr: { fontSize: 13, color: colors.text, fontWeight: '500' },
  routeArea: { fontSize: 11, color: colors.authPlaceholder, marginTop: 2 },
  dotBlue: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.pinOrigin, flexShrink: 0, marginTop: 2 },
  dotTurq: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.turquoise, flexShrink: 0, marginTop: 2 },
  routeConnector: { width: 1.5, height: 14, backgroundColor: colors.authBorder, marginLeft: 4, marginVertical: 4 },

  statsRow: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: colors.authBg, borderRadius: 12,
    borderWidth: 1, borderColor: colors.authBorder,
    padding: 14, marginBottom: 16,
  },
  statItem: { flex: 1, alignItems: 'center' },
  statValue: { fontSize: 16, fontWeight: '700', color: colors.text, marginBottom: 3 },
  statFare: { color: colors.turquoise },
  statLabel: { fontSize: 11, color: colors.authPlaceholder },
  statSep: { width: 1, height: 32, backgroundColor: colors.authBorder },

  actionRow: { flexDirection: 'row', gap: 12 },
  declineBtn: {
    flex: 1, paddingVertical: 15,
    borderRadius: 14, alignItems: 'center',
    borderWidth: 1.5, borderColor: colors.error + '50',
    backgroundColor: colors.error + '10',
  },
  declineBtnText: { fontSize: 15, fontWeight: '700', color: colors.error },
  acceptBtn: {
    flex: 2, paddingVertical: 15,
    borderRadius: 14, alignItems: 'center',
    backgroundColor: colors.turquoise,
    shadowColor: colors.turquoise, shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35, shadowRadius: 12, elevation: 8,
  },
  acceptBtnText: { fontSize: 15, fontWeight: '700', color: colors.black },

  noRequestWrap: { alignItems: 'center', paddingVertical: 24 },
  noRequestIcon: {
    width: 56, height: 56, borderRadius: 28,
    backgroundColor: colors.authBg, borderWidth: 1.5, borderColor: colors.authBorder,
    alignItems: 'center', justifyContent: 'center', marginBottom: 16,
  },
  noRequestIconText: { fontSize: 22, color: colors.authTextSecondary, fontWeight: '700' },
  noRequestTitle: { fontSize: 18, fontWeight: '700', color: colors.text, marginBottom: 8 },
  noRequestBody: { fontSize: 13, color: colors.authTextSecondary, textAlign: 'center' },
  resetBtn: {
    borderWidth: 1.5, borderColor: colors.authBorder,
    borderRadius: 14, paddingVertical: 14, alignItems: 'center',
  },
  resetBtnText: { fontSize: 14, color: colors.authTextSecondary, fontWeight: '600' },
  });
}
