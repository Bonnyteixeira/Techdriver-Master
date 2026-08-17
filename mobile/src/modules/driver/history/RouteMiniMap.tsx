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

// Preview do trajeto no card expandido do Histórico — não-interativo (sem
// scroll/zoom/rotação), mesmo estilo escuro do mapa ao vivo (HomeMap.tsx).
// Não é turn-by-turn: o backend não grava o caminho percorrido, só
// origem/destino reais — a linha entre os pinos é reta de propósito, nunca
// apresentada como rota real (BR-HIST-008, sem dado inventado).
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
        {/* liteMode (Android) removido — junto com Marker de View customizada,
            fazia a Polyline sumir do snapshot estático em alguns aparelhos.
            Linha sólida (sem lineDashPattern, que também tem suporte
            inconsistente no Google Maps do Android) garante que apareça. */}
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
  wrap: { height: 110, borderRadius: 14, overflow: 'hidden' },
  pin: { width: 12, height: 12, borderRadius: 6, borderWidth: 2, borderColor: '#fff' },
});
