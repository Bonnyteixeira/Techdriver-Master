import React, { useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, TextInput, ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useTheme, ThemeColors } from '@shared/theme';
import { Routes } from '@navigation/routes';
import { usePassengerStore } from '../store/passenger.store';
import DevNavBar from '@shared/components/DevNavBar/DevNavBar';
import MapRoadGrid from '@shared/components/MapRoadGrid';

// ─── Static data ─────────────────────────────────────────────────────────────
const SUGGESTIONS = [
  { id: '1', address: 'Aeroporto de São José dos Campos', area: 'São José dos Campos' },
  { id: '2', address: 'Shopping Vale Sul', area: 'Centro' },
  { id: '3', address: 'INPE – Pesquisas Espaciais', area: 'Jardim Satélite' },
  { id: '4', address: 'Univap – Universidade do Vale do Paraíba', area: 'Urbanova' },
  { id: '5', address: 'Hospital Regional', area: 'Parque Industrial' },
  { id: '6', address: 'Parque Vicentina Aranha', area: 'Centro' },
  { id: '7', address: 'CTA – Centro Técnico Aeroespacial', area: 'Putim' },
];

const RIDE_TYPES = [
  { id: 'eco', name: 'TechEco', desc: 'Econômico', price: 'R$ 14,90', eta: '3 min' },
  { id: 'comfort', name: 'TechConfort', desc: 'Mais espaçoso', price: 'R$ 22,50', eta: '5 min' },
  { id: 'premium', name: 'TechPremium', desc: 'Experiência superior', price: 'R$ 38,00', eta: '8 min' },
];

const PAYMENT_METHODS = [
  { id: 'wallet', label: 'Carteira', symbol: 'W' },
  { id: 'pix', label: 'Pix', symbol: 'P' },
  { id: 'card', label: 'Cartão', symbol: 'C' },
];

// ─── Map styles factory ───────────────────────────────────────────────────────
function createMapStyles(c: ThemeColors) {
  return StyleSheet.create({
    cityLabel: { position: 'absolute', bottom: '32%', left: 0, right: 0, alignItems: 'center' },
    cityText: { color: 'rgba(255,255,255,0.35)', fontSize: 15, fontWeight: '700', letterSpacing: 1.5 },
    originOuter: {
      position: 'absolute', top: '42%', left: '27%',
      width: 44, height: 44, borderRadius: 22,
      backgroundColor: 'rgba(0,130,255,0.18)',
      alignItems: 'center', justifyContent: 'center',
    },
    originMid: { width: 26, height: 26, borderRadius: 13, backgroundColor: 'rgba(0,130,255,0.35)', alignItems: 'center', justifyContent: 'center' },
    originInner: { width: 12, height: 12, borderRadius: 6, backgroundColor: '#ffffff' },
    routeLine: {
      position: 'absolute', top: '34%', left: '30%',
      width: '32%', height: 2,
      backgroundColor: c.turquoise, opacity: 0.55,
      transform: [{ rotate: '-18deg' }],
    },
    destPin: { position: 'absolute', top: '22%', left: '60%', alignItems: 'center' },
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
    carDot: { position: 'absolute', width: 8, height: 8, borderRadius: 4, backgroundColor: 'rgba(0,212,232,0.45)' },
  });
}

// ─── Map ─────────────────────────────────────────────────────────────────────
function MapBackground({ showRoute }: { showRoute?: boolean }) {
  const { colors } = useTheme();
  const map = createMapStyles(colors);
  return (
    <MapRoadGrid hideLabel>
      <View style={map.cityLabel}>
        <Text style={map.cityText}>SÃO JOSÉ DOS CAMPOS</Text>
      </View>
      {/* Origin dot */}
      <View style={map.originOuter}>
        <View style={map.originMid}>
          <View style={map.originInner} />
        </View>
      </View>
      {showRoute && (
        <>
          <View style={map.routeLine} />
          {/* Destination pin */}
          <View style={map.destPin}>
            <View style={map.destPinCircle}>
              <View style={map.destPinDot} />
            </View>
            <View style={map.destPinTail} />
          </View>
        </>
      )}
      <View style={[map.carDot, { top: '25%', left: '15%' }]} />
      <View style={[map.carDot, { top: '62%', left: '72%' }]} />
      <View style={[map.carDot, { top: '42%', left: '82%' }]} />
    </MapRoadGrid>
  );
}


// ─── Car icon ─────────────────────────────────────────────────────────────────
function CarIcon({ type, selected }: { type: string; selected: boolean }) {
  const { colors } = useTheme();
  const c = selected ? colors.turquoise : 'rgba(255,255,255,0.3)';
  const scale = type === 'eco' ? 1 : type === 'comfort' ? 1.1 : 1.25;
  return (
    <View style={{ alignItems: 'center', marginBottom: 8, height: 44, justifyContent: 'flex-end' }}>
      <View style={{ width: 20 * scale, height: 9, borderRadius: 4, borderWidth: 1.5, borderColor: c, marginBottom: 2 }} />
      <View style={{ width: 30 * scale, height: 10, borderRadius: 3, borderWidth: 1.5, borderColor: c, marginBottom: 4 }} />
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ width: 8, height: 8, borderRadius: 4, borderWidth: 1.5, borderColor: c }} />
        <View style={{ width: 8, height: 8, borderRadius: 4, borderWidth: 1.5, borderColor: c }} />
      </View>
    </View>
  );
}

// ─── Screen ──────────────────────────────────────────────────────────────────
export default function RideRequestScreen() {
  const navigation = useNavigation<any>();
  const { setDestination, setSelectedCategory, setSelectedPaymentMethod } = usePassengerStore();
  const { colors } = useTheme();
  const s = createStyles(colors);

  const [phase, setPhase] = useState<'search' | 'confirm'>('search');
  const [query, setQuery] = useState('');
  const [selectedDest, setSelectedDest] = useState<(typeof SUGGESTIONS)[0] | null>(null);
  const [selectedRide, setSelectedRide] = useState('eco');
  const [selectedPayment, setSelectedPayment] = useState('wallet');

  const filtered = query.length > 0
    ? SUGGESTIONS.filter((s) => s.address.toLowerCase().includes(query.toLowerCase()))
    : SUGGESTIONS;

  const handleSelectDest = (dest: (typeof SUGGESTIONS)[0]) => {
    setSelectedDest(dest);
    setDestination({ address: dest.address, latitude: -23.1896, longitude: -45.8841 });
    setPhase('confirm');
  };

  const handleRequest = () => {
    const rt = RIDE_TYPES.find((r) => r.id === selectedRide)!;
    setSelectedCategory({
      id: rt.id,
      name: rt.name,
      description: rt.desc,
      iconUrl: '',
      estimatedFare: parseFloat(rt.price.replace('R$ ', '').replace(',', '.')),
      estimatedMinutes: parseInt(rt.eta),
    });
    setSelectedPaymentMethod(selectedPayment);
    navigation.replace(Routes.PASSENGER_RIDE_TRACKING);
  };

  // ── Confirm phase ─────────────────────────────────────────────────────────
  if (phase === 'confirm') {
    return (
      <View style={{ flex: 1 }}>
        <MapBackground showRoute />

        {/* Floating back button */}
        <SafeAreaView style={s.floatSafe} pointerEvents="box-none">
          <TouchableOpacity style={s.floatBack} onPress={() => setPhase('search')}>
            <Text style={s.floatBackText}>‹</Text>
          </TouchableOpacity>
        </SafeAreaView>

        {/* Bottom sheet */}
        <View style={s.sheet}>
          <View style={s.sheetHandle} />

          {/* Origin → Destination */}
          <View style={s.routeCard}>
            <View style={s.routeRow}>
              <View style={s.dotBlue} />
              <Text style={s.routeAddr} numberOfLines={1}>Sua localização atual</Text>
            </View>
            <View style={s.routeConnector} />
            <View style={s.routeRow}>
              <View style={s.dotTurq} />
              <Text style={s.routeAddr} numberOfLines={1}>{selectedDest?.address}</Text>
            </View>
          </View>

          {/* Ride types */}
          <Text style={s.sectionLabel}>Escolha o tipo de corrida</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={s.rideScroll}
            contentContainerStyle={s.rideScrollContent}
          >
            {RIDE_TYPES.map((rt) => {
              const sel = selectedRide === rt.id;
              return (
                <TouchableOpacity
                  key={rt.id}
                  style={[s.rideCard, sel && s.rideCardSel]}
                  onPress={() => setSelectedRide(rt.id)}
                  activeOpacity={0.8}
                >
                  <CarIcon type={rt.id} selected={sel} />
                  <Text style={[s.rideName, sel && s.rideNameSel]}>{rt.name}</Text>
                  <Text style={s.rideDesc}>{rt.desc}</Text>
                  <Text style={s.rideEta}>{rt.eta}</Text>
                  <Text style={[s.ridePrice, sel && s.ridePriceSel]}>{rt.price}</Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {/* Payment */}
          <View style={s.payRow}>
            <Text style={s.payLabel}>Pagamento</Text>
            <View style={s.payMethods}>
              {PAYMENT_METHODS.map((pm) => {
                const sel = selectedPayment === pm.id;
                return (
                  <TouchableOpacity
                    key={pm.id}
                    style={[s.payBtn, sel && s.payBtnSel]}
                    onPress={() => setSelectedPayment(pm.id)}
                  >
                    <View style={[s.paySymbol, sel && s.paySymbolSel]}>
                      <Text style={[s.paySymbolText, sel && s.paySymbolTextSel]}>{pm.symbol}</Text>
                    </View>
                    <Text style={[s.payBtnText, sel && s.payBtnTextSel]}>{pm.label}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* Confirm */}
          <TouchableOpacity style={s.confirmBtn} onPress={handleRequest} activeOpacity={0.85}>
            <Text style={s.confirmBtnText}>Solicitar Corrida  →</Text>
          </TouchableOpacity>
        </View>

        <DevNavBar
          label="Confirmar Corrida"
          onPrev={() => setPhase('search')}
          onNext={handleRequest}
        />
      </View>
    );
  }

  // ── Search phase ──────────────────────────────────────────────────────────
  return (
    <View style={{ flex: 1 }}>
      <MapBackground />
      <View style={s.overlay} pointerEvents="none" />

      <SafeAreaView style={{ flex: 1 }}>
        {/* Search card */}
        <View style={s.searchCard}>
          <TouchableOpacity style={s.searchBack} onPress={() => navigation.goBack()}>
            <Text style={s.searchBackText}>‹</Text>
          </TouchableOpacity>
          <View style={s.searchBody}>
            <View style={s.locationRow}>
              <View style={s.dotBlueSm} />
              <Text style={s.locationText}>Sua localização atual</Text>
            </View>
            <View style={s.locationSep} />
            <View style={s.locationRow}>
              <View style={s.dotTurqSm} />
              <TextInput
                style={s.searchInput}
                placeholder="Para onde vamos?"
                placeholderTextColor={colors.authPlaceholder}
                value={query}
                onChangeText={setQuery}
                autoFocus
              />
            </View>
          </View>
        </View>

        {/* Suggestions */}
        <ScrollView style={s.suggestions} keyboardShouldPersistTaps="handled">
          {query.length > 0 && filtered.length === 0 ? (
            <View style={s.noResult}>
              <Text style={s.noResultText}>Nenhum resultado para "{query}"</Text>
            </View>
          ) : (
            filtered.map((item) => (
              <TouchableOpacity
                key={item.id}
                style={s.suggItem}
                onPress={() => handleSelectDest(item)}
                activeOpacity={0.7}
              >
                <View style={s.suggIcon}>
                  <View style={s.suggIconDot} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={s.suggAddr}>{item.address}</Text>
                  <Text style={s.suggArea}>{item.area}</Text>
                </View>
              </TouchableOpacity>
            ))
          )}
        </ScrollView>
      </SafeAreaView>

      <DevNavBar
        label="Busca de Destino"
        onPrev={() => navigation.goBack()}
        onNext={() => handleSelectDest(SUGGESTIONS[0])}
      />
    </View>
  );
}

// ─── Styles factory ───────────────────────────────────────────────────────────
function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    overlay: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(8,14,26,0.6)' },

    // Search phase
    searchCard: {
      marginHorizontal: 16,
      marginTop: 8,
      backgroundColor: c.authSurface,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: c.authBorder,
      padding: 16,
      flexDirection: 'row',
      alignItems: 'center',
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.5,
      shadowRadius: 12,
      elevation: 10,
    },
    searchBack: { marginRight: 12, padding: 4 },
    searchBackText: { fontSize: 30, color: c.text, lineHeight: 34 },
    searchBody: { flex: 1 },
    locationRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 6 },
    locationSep: { height: 1, backgroundColor: c.authBorder, marginLeft: 24, marginVertical: 2 },
    locationText: { fontSize: 14, color: c.authTextSecondary, marginLeft: 10 },
    searchInput: { flex: 1, fontSize: 15, color: c.text, marginLeft: 10, paddingVertical: 0 },
    dotBlueSm: { width: 10, height: 10, borderRadius: 5, backgroundColor: c.pinOrigin },
    dotTurqSm: { width: 10, height: 10, borderRadius: 5, backgroundColor: c.turquoise },

    suggestions: { flex: 1, marginTop: 8 },
    noResult: { alignItems: 'center', padding: 32 },
    noResultText: { color: c.authTextSecondary, fontSize: 14 },
    suggItem: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 20,
      paddingVertical: 14,
      borderBottomWidth: 1,
      borderBottomColor: 'rgba(255,255,255,0.05)',
      backgroundColor: 'rgba(15,26,46,0.88)',
    },
    suggIcon: {
      width: 36, height: 36, borderRadius: 18,
      backgroundColor: c.authSurface,
      borderWidth: 1, borderColor: c.authBorder,
      alignItems: 'center', justifyContent: 'center',
      marginRight: 14, flexShrink: 0,
    },
    suggIconDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: c.turquoise },
    suggAddr: { fontSize: 14, color: c.text, fontWeight: '500', marginBottom: 2 },
    suggArea: { fontSize: 12, color: c.authPlaceholder },

    // Confirm phase
    floatSafe: { position: 'absolute', top: 0, left: 0, right: 0 },
    floatBack: {
      margin: 16, width: 40, height: 40, borderRadius: 20,
      backgroundColor: c.authSurface,
      borderWidth: 1, borderColor: c.authBorder,
      alignItems: 'center', justifyContent: 'center',
      shadowColor: '#000', shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.5, shadowRadius: 8, elevation: 6,
    },
    floatBackText: { fontSize: 26, color: c.text, lineHeight: 30 },

    sheet: {
      position: 'absolute',
      bottom: 0, left: 0, right: 0,
      backgroundColor: c.authSurface,
      borderTopLeftRadius: 24, borderTopRightRadius: 24,
      borderWidth: 1, borderColor: c.authBorder,
      paddingBottom: 80,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: -4 },
      shadowOpacity: 0.45,
      shadowRadius: 16,
      elevation: 14,
    },
    sheetHandle: {
      width: 36, height: 4, borderRadius: 2,
      backgroundColor: c.authBorder,
      alignSelf: 'center', marginTop: 10, marginBottom: 16,
    },

    routeCard: {
      marginHorizontal: 20, marginBottom: 16,
      backgroundColor: c.authBg,
      borderRadius: 12,
      borderWidth: 1, borderColor: c.authBorder,
      padding: 14,
    },
    routeRow: { flexDirection: 'row', alignItems: 'center' },
    routeAddr: { fontSize: 13, color: c.text, marginLeft: 10, flex: 1 },
    dotBlue: { width: 10, height: 10, borderRadius: 5, backgroundColor: c.pinOrigin, flexShrink: 0 },
    dotTurq: { width: 10, height: 10, borderRadius: 5, backgroundColor: c.turquoise, flexShrink: 0 },
    routeConnector: { width: 1.5, height: 14, backgroundColor: c.authBorder, marginLeft: 4, marginVertical: 4 },

    sectionLabel: {
      fontSize: 11,
      fontWeight: '700',
      color: c.authTextSecondary,
      textTransform: 'uppercase',
      letterSpacing: 0.8,
      marginHorizontal: 20,
      marginBottom: 10,
    },
    rideScroll: { marginBottom: 16 },
    rideScrollContent: { paddingHorizontal: 20, gap: 10 },
    rideCard: {
      width: 112,
      padding: 14,
      backgroundColor: c.authBg,
      borderRadius: 14,
      borderWidth: 1.5,
      borderColor: c.authBorder,
      alignItems: 'center',
    },
    rideCardSel: {
      borderColor: c.turquoise,
      backgroundColor: c.turquoise + '10',
    },
    rideName: { fontSize: 12, fontWeight: '700', color: c.text, textAlign: 'center' },
    rideNameSel: { color: c.turquoise },
    rideDesc: { fontSize: 11, color: c.authPlaceholder, marginTop: 2, textAlign: 'center' },
    rideEta: { fontSize: 11, color: c.authTextSecondary, marginTop: 1, textAlign: 'center' },
    ridePrice: { fontSize: 14, fontWeight: '700', color: c.text, marginTop: 6, textAlign: 'center' },
    ridePriceSel: { color: c.turquoise },

    payRow: {
      flexDirection: 'row',
      alignItems: 'center',
      marginHorizontal: 20,
      marginBottom: 16,
    },
    payLabel: { fontSize: 13, color: c.authTextSecondary, marginRight: 12, flexShrink: 0 },
    payMethods: { flexDirection: 'row', gap: 8 },
    payBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 12, paddingVertical: 7,
      backgroundColor: c.authBg,
      borderRadius: 20,
      borderWidth: 1, borderColor: c.authBorder,
    },
    payBtnSel: { borderColor: c.turquoise, backgroundColor: c.turquoise + '12' },
    paySymbol: {
      width: 18, height: 18, borderRadius: 9,
      backgroundColor: c.authBorder,
      alignItems: 'center', justifyContent: 'center',
      marginRight: 5,
    },
    paySymbolSel: { backgroundColor: c.turquoise },
    paySymbolText: { fontSize: 8, color: c.authTextSecondary, fontWeight: '700' },
    paySymbolTextSel: { color: c.black },
    payBtnText: { fontSize: 13, color: c.authTextSecondary },
    payBtnTextSel: { color: c.text, fontWeight: '600' },

    confirmBtn: {
      marginHorizontal: 20,
      backgroundColor: c.turquoise,
      borderRadius: 14,
      paddingVertical: 16,
      alignItems: 'center',
      shadowColor: c.turquoise,
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.35,
      shadowRadius: 12,
      elevation: 8,
    },
    confirmBtnText: { fontSize: 16, fontWeight: '700', color: c.black },
  });
}
