import React from 'react';
import { View, StyleSheet } from 'react-native';
import MapView, { Marker, Polyline, PROVIDER_GOOGLE } from 'react-native-maps';
import { useTheme } from '@shared/theme';
import { DARK_MAP_STYLE } from '@shared/theme/mapStyle';

interface Props {
  origemLat: number | null;
  origemLng: number | null;
  destinoLat: number | null;
  destinoLng: number | null;
}

// Preview do trajeto na tela de Detalhes da Corrida — não-interativo (sem
// scroll/zoom/rotação), mesmo estilo do mapa ao vivo (HomeMap.tsx) e do
// mini-mapa já usado no Histórico do Motorista (driver/history/RouteMiniMap).
// Não é turn-by-turn: o backend não grava o caminho percorrido, só
// origem/destino reais — a linha entre os pinos é reta de propósito, nunca
// apresentada como rota real (mesmo princípio honesto do lado motorista).
export default function RouteMiniMap({ origemLat, origemLng, destinoLat, destinoLng }: Props) {
  const { theme, colors } = useTheme();
  const isDarkStyle = theme === 'dark' || theme === 'gold';

  if (origemLat == null || origemLng == null || destinoLat == null || destinoLng == null) return null;

  const midLat = (origemLat + destinoLat) / 2;
  const midLng = (origemLng + destinoLng) / 2;
  const latDelta = Math.max(Math.abs(origemLat - destinoLat) * 1.8, 0.012);
  const lngDelta = Math.max(Math.abs(origemLng - destinoLng) * 1.8, 0.012);

  return (
    <View style={styles.wrap}>
      <MapView
        provider={PROVIDER_GOOGLE}
        style={StyleSheet.absoluteFill}
        initialRegion={{ latitude: midLat, longitude: midLng, latitudeDelta: latDelta, longitudeDelta: lngDelta }}
        customMapStyle={isDarkStyle ? DARK_MAP_STYLE : []}
        scrollEnabled={false}
        zoomEnabled={false}
        rotateEnabled={false}
        pitchEnabled={false}
        toolbarEnabled={false}
        pointerEvents="none"
      >
        <Polyline
          coordinates={[{ latitude: origemLat, longitude: origemLng }, { latitude: destinoLat, longitude: destinoLng }]}
          strokeColor={colors.turquoise}
          strokeWidth={3}
          zIndex={1}
        />
        <Marker coordinate={{ latitude: origemLat, longitude: origemLng }} anchor={{ x: 0.5, y: 0.5 }}>
          <View style={[styles.pin, { backgroundColor: colors.pinOrigin }]} />
        </Marker>
        <Marker coordinate={{ latitude: destinoLat, longitude: destinoLng }} anchor={{ x: 0.5, y: 0.5 }}>
          <View style={[styles.pin, { backgroundColor: colors.turquoise }]} />
        </Marker>
      </MapView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { height: 160, borderRadius: 16, overflow: 'hidden' },
  pin: { width: 12, height: 12, borderRadius: 6, borderWidth: 2, borderColor: '#fff' },
});
