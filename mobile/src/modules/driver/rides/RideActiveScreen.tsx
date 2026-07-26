import React, { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useTheme, useThemedStyles, ThemeColors } from '@shared/theme';
import { Routes } from '@navigation/routes';
import DevNavBar from '@shared/components/DevNavBar/DevNavBar';
import MapRoadGrid from '@shared/components/MapRoadGrid';

type Phase = 'to_pickup' | 'arrived' | 'in_progress' | 'completed';

const MOCK_RIDE = {
  passengerName: 'Ana Souza',
  passengerInitial: 'A',
  passengerRating: 4.9,
  origin: 'Univap – Universidade do Vale do Paraíba',
  destination: 'Shopping Vale Sul',
  fare: 'R$ 22,50',
  distanceKm: '4,2 km',
  category: 'TechConfort',
};

const PHASE_CONFIG: Record<Phase, { title: string; subtitle: string; etaLabel: string; eta: string }> = {
  to_pickup:   { title: 'A caminho do passageiro',  subtitle: 'Dirija até o local de embarque',      etaLabel: 'Chegada em', eta: '4 min'  },
  arrived:     { title: 'Você chegou!',              subtitle: 'Aguardando o passageiro embarcar',    etaLabel: 'Aguarde',    eta: '—'      },
  in_progress: { title: 'Em corrida',                subtitle: 'Navegue até o destino',              etaLabel: 'Destino em', eta: '12 min' },
  completed:   { title: 'Corrida concluída!',        subtitle: 'Parabéns pela corrida',              etaLabel: 'Valor',      eta: MOCK_RIDE.fare },
};

// ─── Map ─────────────────────────────────────────────────────────────────────
const DRIVER_POS: Record<Phase, Pick<ViewStyle, 'top' | 'left'>> = {
  to_pickup:   { top: '48%', left: '22%' },
  arrived:     { top: '37%', left: '30%' },
  in_progress: { top: '28%', left: '48%' },
  completed:   { top: '22%', left: '60%' },
};

function MapBackground({ phase }: { phase: Phase }) {
  const { colors } = useTheme();
  const map = createMapStyles(colors);
  const pos = DRIVER_POS[phase];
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
      {/* Driver */}
      <View style={[map.driverDot, { top: pos.top, left: pos.left }]}>
        <Text style={map.driverArrow}>▲</Text>
      </View>
      <View style={[map.carDot, { top: '22%', left: '16%' }]} />
      <View style={[map.carDot, { top: '65%', left: '72%' }]} />
    </MapRoadGrid>
  );
}

function createMapStyles(colors: ThemeColors) {
  return StyleSheet.create({
  originPin: { position: 'absolute', top: '35%', left: '30%', alignItems: 'center' },
  originPinCircle: { width: 22, height: 22, borderRadius: 11, backgroundColor: colors.pinOrigin, alignItems: 'center', justifyContent: 'center' },
  originPinDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.mapBg },
  originPinTail: { width: 0, height: 0, borderLeftWidth: 5, borderRightWidth: 5, borderTopWidth: 8, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderTopColor: colors.pinOrigin },
  destPin: { position: 'absolute', top: '20%', left: '60%', alignItems: 'center' },
  destPinCircle: { width: 26, height: 26, borderRadius: 13, backgroundColor: colors.turquoise, alignItems: 'center', justifyContent: 'center', shadowColor: colors.turquoise, shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.6, shadowRadius: 8, elevation: 6 },
  destPinDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: colors.mapBg },
  destPinTail: { width: 0, height: 0, borderLeftWidth: 5, borderRightWidth: 5, borderTopWidth: 9, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderTopColor: colors.turquoise },
  routeLine: { position: 'absolute', top: '30%', left: '32%', width: '30%', height: 2, backgroundColor: colors.turquoise, opacity: 0.4, transform: [{ rotate: '-15deg' }] },
  driverDot: { position: 'absolute', width: 30, height: 30, borderRadius: 15, backgroundColor: colors.turquoise, alignItems: 'center', justifyContent: 'center', shadowColor: colors.turquoise, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.7, shadowRadius: 8, elevation: 8 },
  driverArrow: { fontSize: 13, color: colors.mapBg },
  carDot: { position: 'absolute', width: 8, height: 8, borderRadius: 4, backgroundColor: 'rgba(0,212,232,0.4)' },
  });
}

// ─── Screen ──────────────────────────────────────────────────────────────────
export default function RideActiveScreen() {
  const navigation = useNavigation<any>();
  const { colors } = useTheme();
  const s = useThemedStyles(createStyles);
  const [phase, setPhase] = useState<Phase>('to_pickup');

  const cfg = PHASE_CONFIG[phase];

  const advancePhase = () => {
    if (phase === 'to_pickup') setPhase('arrived');
    else if (phase === 'arrived') setPhase('in_progress');
    else if (phase === 'in_progress') setPhase('completed');
    else navigation.replace(Routes.DRIVER_RIDE_COMPLETED);
  };

  const phaseColor = phase === 'completed' ? colors.success : colors.turquoise;

  const renderSheet = () => {
    if (phase === 'completed') {
      return (
        <>
          <View style={s.sheetHandle} />
          <View style={s.completedWrap}>
            <View style={[s.completedBadge, { backgroundColor: colors.success }]}>
              <Text style={s.completedCheck}>✓</Text>
            </View>
            <Text style={s.completedTitle}>Corrida concluída!</Text>
            <Text style={s.completedFare}>{MOCK_RIDE.fare}</Text>
            <Text style={s.completedDist}>{MOCK_RIDE.distanceKm} · {MOCK_RIDE.category}</Text>
          </View>
          <TouchableOpacity style={s.finishBtn} onPress={() => navigation.replace(Routes.DRIVER_RIDE_COMPLETED)} activeOpacity={0.85}>
            <Text style={s.finishBtnText}>Ver resumo da corrida  →</Text>
          </TouchableOpacity>
        </>
      );
    }

    return (
      <>
        <View style={s.sheetHandle} />
        {/* Phase status */}
        <View style={s.phaseHeader}>
          <View style={[s.phaseDot, { backgroundColor: phaseColor }]} />
          <View style={{ flex: 1 }}>
            <Text style={s.phaseTitle}>{cfg.title}</Text>
            <Text style={s.phaseSubtitle}>{cfg.subtitle}</Text>
          </View>
          <View style={[s.etaBadge, { borderColor: phaseColor + '40', backgroundColor: phaseColor + '15' }]}>
            <Text style={s.etaLabel}>{cfg.etaLabel}</Text>
            <Text style={[s.etaValue, { color: phaseColor }]}>{cfg.eta}</Text>
          </View>
        </View>

        {/* Passenger card */}
        <View style={s.passengerCard}>
          <View style={s.passengerAvatar}>
            <Text style={s.passengerAvatarText}>{MOCK_RIDE.passengerInitial}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={s.passengerName}>{MOCK_RIDE.passengerName}</Text>
            <View style={s.passengerRatingRow}>
              <Text style={s.ratingStar}>★</Text>
              <Text style={s.ratingText}>{MOCK_RIDE.passengerRating}</Text>
            </View>
          </View>
          <TouchableOpacity style={s.msgBtn} activeOpacity={0.8}>
            <View style={s.msgDot} />
            <View style={s.msgDot} />
            <View style={s.msgDot} />
          </TouchableOpacity>
        </View>

        {/* Destination */}
        <View style={s.destCard}>
          <View style={s.destDot} />
          <View style={{ flex: 1, marginLeft: 10 }}>
            <Text style={s.destLabel}>Destino</Text>
            <Text style={s.destAddr} numberOfLines={1}>{MOCK_RIDE.destination}</Text>
          </View>
          <Text style={s.fareText}>{MOCK_RIDE.fare}</Text>
        </View>

        {/* Action button */}
        {phase === 'to_pickup' && (
          <TouchableOpacity style={s.actionBtn} onPress={advancePhase} activeOpacity={0.85}>
            <Text style={s.actionBtnText}>Cheguei ao passageiro</Text>
          </TouchableOpacity>
        )}
        {phase === 'arrived' && (
          <TouchableOpacity style={s.actionBtn} onPress={advancePhase} activeOpacity={0.85}>
            <Text style={s.actionBtnText}>Iniciar corrida</Text>
          </TouchableOpacity>
        )}
        {phase === 'in_progress' && (
          <TouchableOpacity style={[s.actionBtn, { backgroundColor: colors.success }]} onPress={advancePhase} activeOpacity={0.85}>
            <Text style={s.actionBtnText}>Encerrar corrida</Text>
          </TouchableOpacity>
        )}

        {/* SOS */}
        <TouchableOpacity style={s.sosRow} activeOpacity={0.8}>
          <View style={s.sosDot} />
          <Text style={s.sosText}>SOS — Emergência</Text>
        </TouchableOpacity>
      </>
    );
  };

  return (
    <View style={{ flex: 1 }}>
      <MapBackground phase={phase} />

      {/* Phase indicator floating top */}
      <SafeAreaView style={s.floatSafe} pointerEvents="box-none">
        <View style={[s.floatPill, { borderColor: phaseColor + '40', backgroundColor: phaseColor + '18' }]}>
          <View style={[s.floatPillDot, { backgroundColor: phaseColor }]} />
          <Text style={[s.floatPillText, { color: phaseColor }]}>{cfg.title}</Text>
        </View>
      </SafeAreaView>

      {/* Bottom sheet */}
      <View style={s.sheet}>{renderSheet()}</View>

      <DevNavBar
        label={`Corrida Ativa · ${phase}`}
        onPrev={() => navigation.goBack()}
        onNext={advancePhase}
      />
    </View>
  );
}

// ─── Styles ──────────────────────────────────────────────────────────────────
function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
  floatSafe: { position: 'absolute', top: 0, left: 0, right: 0, alignItems: 'center' },
  floatPill: {
    flexDirection: 'row', alignItems: 'center',
    marginTop: 16, paddingHorizontal: 16, paddingVertical: 8,
    borderRadius: 20, borderWidth: 1,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.4, shadowRadius: 8, elevation: 6,
  },
  floatPillDot: { width: 7, height: 7, borderRadius: 4, marginRight: 7 },
  floatPillText: { fontSize: 13, fontWeight: '600' },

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
    alignSelf: 'center', marginTop: 10, marginBottom: 14,
  },

  phaseHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 14 },
  phaseDot: { width: 10, height: 10, borderRadius: 5, marginRight: 10, flexShrink: 0, marginTop: 2 },
  phaseTitle: { fontSize: 16, fontWeight: '700', color: colors.text },
  phaseSubtitle: { fontSize: 12, color: colors.authTextSecondary, marginTop: 2 },
  etaBadge: {
    alignItems: 'center', borderRadius: 10,
    paddingHorizontal: 10, paddingVertical: 6,
    borderWidth: 1, marginLeft: 8, flexShrink: 0,
  },
  etaLabel: { fontSize: 10, color: colors.authPlaceholder, marginBottom: 2 },
  etaValue: { fontSize: 14, fontWeight: '700' },

  passengerCard: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: colors.authBg, borderRadius: 12,
    borderWidth: 1, borderColor: colors.authBorder,
    padding: 12, marginBottom: 10,
  },
  passengerAvatar: {
    width: 42, height: 42, borderRadius: 21,
    backgroundColor: colors.avatarPurple,
    alignItems: 'center', justifyContent: 'center',
    marginRight: 12,
  },
  passengerAvatarText: { fontSize: 18, fontWeight: '700', color: colors.text },
  passengerName: { fontSize: 14, fontWeight: '700', color: colors.text },
  passengerRatingRow: { flexDirection: 'row', alignItems: 'center', marginTop: 2 },
  ratingStar: { fontSize: 12, color: colors.starGold },
  ratingText: { fontSize: 12, fontWeight: '600', color: colors.text, marginLeft: 3 },
  msgBtn: {
    flexDirection: 'row', gap: 3, alignItems: 'center',
    padding: 10,
  },
  msgDot: { width: 4, height: 4, borderRadius: 2, backgroundColor: colors.authTextSecondary },

  destCard: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: colors.authBg, borderRadius: 12,
    borderWidth: 1, borderColor: colors.authBorder,
    padding: 12, marginBottom: 14,
  },
  destDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.turquoise, flexShrink: 0 },
  destLabel: { fontSize: 10, color: colors.authPlaceholder, marginBottom: 2 },
  destAddr: { fontSize: 13, color: colors.text, fontWeight: '500' },
  fareText: { fontSize: 15, fontWeight: '700', color: colors.turquoise, marginLeft: 8, flexShrink: 0 },

  actionBtn: {
    backgroundColor: colors.turquoise, borderRadius: 14,
    paddingVertical: 15, alignItems: 'center',
    marginBottom: 10,
    shadowColor: colors.turquoise, shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35, shadowRadius: 12, elevation: 8,
  },
  actionBtnText: { fontSize: 15, fontWeight: '700', color: colors.black },

  sosRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.error + '12', borderRadius: 12,
    paddingVertical: 10, borderWidth: 1, borderColor: colors.error + '30',
  },
  sosDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.error, marginRight: 8 },
  sosText: { fontSize: 13, fontWeight: '700', color: colors.error },

  // Completed
  completedWrap: { alignItems: 'center', paddingTop: 8, paddingBottom: 20 },
  completedBadge: {
    width: 64, height: 64, borderRadius: 32,
    alignItems: 'center', justifyContent: 'center',
    marginBottom: 16,
    shadowColor: colors.success, shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.45, shadowRadius: 12, elevation: 8,
  },
  completedCheck: { fontSize: 30, color: colors.text, fontWeight: '900' },
  completedTitle: { fontSize: 22, fontWeight: '700', color: colors.text, marginBottom: 6 },
  completedFare: { fontSize: 32, fontWeight: '800', color: colors.success, marginBottom: 4 },
  completedDist: { fontSize: 13, color: colors.authTextSecondary },
  ratingPromptRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    backgroundColor: colors.authBg, borderRadius: 12,
    borderWidth: 1, borderColor: colors.authBorder,
    paddingHorizontal: 16, paddingVertical: 12,
    marginBottom: 14,
  },
  ratingPromptText: { fontSize: 14, color: colors.authTextSecondary },
  starsRow: { flexDirection: 'row', gap: 4 },
  starIcon: { fontSize: 22, color: colors.authBorder },
  starIconFilled: { color: colors.starGold },
  finishBtn: {
    backgroundColor: colors.turquoise, borderRadius: 14,
    paddingVertical: 15, alignItems: 'center',
    shadowColor: colors.turquoise, shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35, shadowRadius: 12, elevation: 8,
  },
  finishBtnText: { fontSize: 16, fontWeight: '700', color: colors.black },
  });
}
