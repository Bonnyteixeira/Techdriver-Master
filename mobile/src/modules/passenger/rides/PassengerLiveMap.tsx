import React, { useEffect, useMemo, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import MapView, { Marker, Polyline, PROVIDER_GOOGLE } from 'react-native-maps';
import { Car } from 'lucide-react-native';
import { useTheme } from '@shared/theme';
import { DARK_MAP_STYLE } from '@shared/theme/mapStyle';
import type { PosicaoMotoristaDto } from '../services/ride-request.service';

// P0-18 / TELA-22 — mapa real em tela cheia do passageiro: embarque, paradas,
// destino e o carro do motorista na posição que chega por `driver.location`.
// Substitui o fundo decorativo (MapRoadGrid) que não mostrava onde o motorista
// estava. Enquanto o motorista vem buscar, o enquadramento é carro + embarque;
// depois do embarque, carro + destino.

interface Ponto { lat: number; lng: number }

export default function PassengerLiveMap({
  origem, destino, paradas, motorista, emViagem, bottomInset,
}: {
  origem: Ponto | null;
  destino: Ponto | null;
  paradas: Ponto[];
  motorista: PosicaoMotoristaDto | null;
  emViagem: boolean;
  // Altura do sheet sobre o mapa — o enquadramento não esconde nada atrás dele.
  bottomInset: number;
}) {
  const { colors, theme } = useTheme();
  const isDarkStyle = theme === 'dark' || theme === 'gold';
  const mapRef = useRef<MapView>(null);

  const alvo = emViagem ? destino : origem;
  const enquadrar = useMemo(() => {
    const pts = [alvo, motorista ? { lat: motorista.lat, lng: motorista.lng } : null].filter((p): p is Ponto => !!p);
    return pts.length ? pts : [origem, destino].filter((p): p is Ponto => !!p);
  }, [alvo, motorista, origem, destino]);

  // Reenquadra só quando a fase muda ou o carro entra no mapa — não a cada
  // ping (o passageiro pode estar mexendo no mapa).
  const chaveEnquadramento = `${emViagem}-${!!motorista}`;
  useEffect(() => {
    if (!enquadrar.length) return;
    // Achado no teste no aparelho: com um ponto só (posição do motorista
    // ainda não chegou), fitToCoordinates ia ao zoom MÁXIMO — o passageiro via
    // prédios em 3D e nunca o carro. Um ponto só = zoom de bairro.
    if (enquadrar.length === 1) {
      mapRef.current?.animateToRegion({
        latitude: enquadrar[0].lat, longitude: enquadrar[0].lng, latitudeDelta: 0.012, longitudeDelta: 0.012,
      }, 400);
      return;
    }
    mapRef.current?.fitToCoordinates(
      enquadrar.map((p) => ({ latitude: p.lat, longitude: p.lng })),
      { edgePadding: { top: 120, right: 60, bottom: bottomInset + 40, left: 60 }, animated: true },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chaveEnquadramento, bottomInset]);

  const inicial = enquadrar[0] ?? { lat: -23.5505, lng: -46.6333 };

  return (
    <MapView
      ref={mapRef}
      provider={PROVIDER_GOOGLE}
      style={StyleSheet.absoluteFill}
      initialRegion={{ latitude: inicial.lat, longitude: inicial.lng, latitudeDelta: 0.02, longitudeDelta: 0.02 }}
      customMapStyle={isDarkStyle ? DARK_MAP_STYLE : []}
      showsUserLocation
      showsMyLocationButton={false}
      toolbarEnabled={false}
      accessibilityLabel="Mapa da corrida"
    >
      {!!origem && !emViagem && (
        <Marker coordinate={{ latitude: origem.lat, longitude: origem.lng }} title="Embarque" pinColor={colors.info ?? '#0082FF'} tracksViewChanges={false} />
      )}
      {paradas.map((p, i) => (
        <Marker key={`parada-${i}`} coordinate={{ latitude: p.lat, longitude: p.lng }} title={`Parada ${i + 1}`} pinColor="orange" tracksViewChanges={false} />
      ))}
      {!!destino && (
        <Marker coordinate={{ latitude: destino.lat, longitude: destino.lng }} title="Destino" pinColor={colors.turquoise} tracksViewChanges={false} />
      )}
      {!!motorista && !!alvo && (
        <Polyline
          coordinates={[{ latitude: motorista.lat, longitude: motorista.lng }, { latitude: alvo.lat, longitude: alvo.lng }]}
          strokeColor={colors.turquoise} strokeWidth={3} lineDashPattern={[8, 6]}
        />
      )}
      {!!motorista && (
        <Marker
          coordinate={{ latitude: motorista.lat, longitude: motorista.lng }}
          anchor={{ x: 0.5, y: 0.5 }} flat rotation={motorista.heading ?? 0}
          title="Seu motorista" tracksViewChanges={false}
        >
          <View style={styles.outer}>
            <View style={[styles.mid, { backgroundColor: colors.turquoise + '35' }]}>
              <View style={[styles.inner, { backgroundColor: colors.turquoise }]}>
                <Car size={14} color="#fff" strokeWidth={2.5} />
              </View>
            </View>
          </View>
        </Marker>
      )}
    </MapView>
  );
}

const styles = StyleSheet.create({
  outer: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  mid: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  inner: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#fff' },
});
