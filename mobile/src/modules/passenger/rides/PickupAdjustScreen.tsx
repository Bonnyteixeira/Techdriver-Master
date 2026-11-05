import React, { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import MapView, { PROVIDER_GOOGLE, Region } from 'react-native-maps';
import { useTheme, ThemeColors, ThemeMode } from '@shared/theme';
import { ScreenHeader, LOGO_SAFE_TOP } from '@shared/components';
import { DARK_MAP_STYLE } from '@shared/theme/mapStyle';
import { Routes } from '@navigation/routes';
import { rideRequestService } from '../services/ride-request.service';
import { Ponto, precisaGeocodificar, dentroDoRaioDeAjuste, rotuloDoPonto, RAIO_MAX_AJUSTE_METROS } from './pickupAdjust';

const GEOCODE_DEBOUNCE_MS = 400;

// TELA-12 — PASSENGER_PICKUP_ADJUST: o passageiro arrasta o mapa sob um pin
// fixo para acertar o ponto exato de embarque (a posição do GPS costuma cair
// no meio da quadra). O endereço vem do reverse geocode do servidor; a
// confirmação devolve o ponto para a tela de pedir corrida, que recota com
// ele (cobertura e preço continuam sendo conferidos no servidor).
export default function PickupAdjustScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { colors, theme } = useTheme();
  const s = createStyles(colors, theme);
  const inicial: { address: string; lat: number; lng: number } = route.params.ponto;

  const [centro, setCentro] = useState<Ponto>({ lat: inicial.lat, lng: inicial.lng });
  const [endereco, setEndereco] = useState<string | null>(inicial.address);
  const [buscando, setBuscando] = useState(false);
  const ultimoGeocode = useRef<Ponto | null>({ lat: inicial.lat, lng: inicial.lng });
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seq = useRef(0);

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const foraDoRaio = !dentroDoRaioDeAjuste(inicial, centro);

  const aoMover = (r: Region) => {
    const novo = { lat: r.latitude, lng: r.longitude };
    setCentro(novo);
    if (!precisaGeocodificar(ultimoGeocode.current, novo)) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      const minha = ++seq.current;
      setBuscando(true);
      const rev = await rideRequestService.reverseGeocode(novo.lat, novo.lng).catch(() => null);
      if (minha !== seq.current) return; // resposta de um arraste anterior
      ultimoGeocode.current = novo;
      setEndereco(rev?.formattedAddress ?? null);
      setBuscando(false);
    }, GEOCODE_DEBOUNCE_MS);
  };

  const confirmar = () => {
    navigation.navigate({
      name: Routes.PASSENGER_RIDE_REQUEST,
      params: { pickupAjustado: { address: rotuloDoPonto(endereco, centro), lat: centro.lat, lng: centro.lng } },
      merge: true,
    });
  };

  const isDark = theme === 'dark' || theme === 'gold';

  return (
    <View style={s.container}>
      <MapView
        provider={PROVIDER_GOOGLE}
        style={StyleSheet.absoluteFill}
        customMapStyle={isDark ? DARK_MAP_STYLE : []}
        initialRegion={{ latitude: inicial.lat, longitude: inicial.lng, latitudeDelta: 0.004, longitudeDelta: 0.004 }}
        onRegionChangeComplete={aoMover}
        showsUserLocation
        rotateEnabled={false}
        pitchEnabled={false}
      />
      {/* Pin fixo no centro — quem se move é o mapa. */}
      <View pointerEvents="none" style={s.pinWrap}>
        <View style={[s.pinHead, { backgroundColor: colors.pinOrigin }]} />
        <View style={[s.pinStem, { backgroundColor: colors.pinOrigin }]} />
      </View>

      <SafeAreaView style={s.topo} pointerEvents="box-none">
        <ScreenHeader title="Ponto de embarque" subtitle="Arraste o mapa até o local exato" onBack={() => navigation.goBack()} />
      </SafeAreaView>

      <View style={s.rodape}>
        <Text style={s.label}>Embarque em</Text>
        {buscando
          ? <ActivityIndicator color={colors.turquoise} style={{ alignSelf: 'flex-start', marginVertical: 4 }} />
          : <Text style={s.endereco} numberOfLines={2}>{rotuloDoPonto(endereco, centro)}</Text>}
        {foraDoRaio && (
          <Text style={s.aviso}>
            Muito longe do ponto inicial (mais de {RAIO_MAX_AJUSTE_METROS / 1000} km). Para embarcar em outro lugar, busque o endereço.
          </Text>
        )}
        <TouchableOpacity
          style={[s.botao, (buscando || foraDoRaio) && { opacity: 0.4 }]}
          onPress={confirmar}
          disabled={buscando || foraDoRaio}
          activeOpacity={0.85}
        >
          <Text style={s.botaoTexto}>Confirmar embarque</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

function createStyles(c: ThemeColors, theme: ThemeMode) {
  const textColor = theme === 'gold' ? c.authText : c.text;
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: c.authBg },
    topo: { position: 'absolute', top: 0, left: 0, right: 0, paddingHorizontal: 20, paddingTop: LOGO_SAFE_TOP + 12 },
    pinWrap: { position: 'absolute', top: '50%', left: '50%', marginLeft: -11, marginTop: -40, alignItems: 'center' },
    pinHead: { width: 22, height: 22, borderRadius: 11, borderWidth: 3, borderColor: '#fff' },
    pinStem: { width: 3, height: 18 },
    rodape: {
      position: 'absolute', left: 0, right: 0, bottom: 0, padding: 20, paddingBottom: 28,
      backgroundColor: c.authBg, borderTopLeftRadius: 20, borderTopRightRadius: 20, borderTopWidth: 1, borderColor: c.authBorder,
    },
    label: { fontSize: 11, color: c.authTextSecondary, textTransform: 'uppercase', letterSpacing: 0.4, marginBottom: 3 },
    endereco: { fontSize: 15, color: textColor, fontWeight: '600' },
    aviso: { fontSize: 12.5, color: c.warning, marginTop: 8 },
    botao: { marginTop: 16, backgroundColor: c.turquoise, borderRadius: 14, paddingVertical: 16, alignItems: 'center' },
    botaoTexto: { fontSize: 16, fontWeight: '700', color: c.black },
  });
}
