import React from 'react';
import { View, StyleSheet } from 'react-native';
import MapView, { Marker, PROVIDER_GOOGLE } from 'react-native-maps';
import { useTheme } from '@shared/theme';
import { DARK_MAP_STYLE } from '@shared/theme/mapStyle';

interface Props {
  lat: number;
  lng: number;
}

// Mini-mapa da Tela de Detalhes do Favorito — não-interativo, um único pino
// (não é rota — favorito é um lugar, não um trajeto entre dois pontos).
// Mesmo estilo escuro já usado no mapa ao vivo e nos mini-mapas do
// Histórico (HomeMap/RouteMiniMap).
export default function FavoritePinMap({ lat, lng }: Props) {
  const { theme, colors } = useTheme();
  const isDarkStyle = theme === 'dark' || theme === 'gold';

  return (
    <View style={styles.wrap}>
      <MapView
        provider={PROVIDER_GOOGLE}
        style={StyleSheet.absoluteFill}
        initialRegion={{ latitude: lat, longitude: lng, latitudeDelta: 0.01, longitudeDelta: 0.01 }}
        customMapStyle={isDarkStyle ? DARK_MAP_STYLE : []}
        scrollEnabled={false}
        zoomEnabled={false}
        rotateEnabled={false}
        pitchEnabled={false}
        toolbarEnabled={false}
        pointerEvents="none"
      >
        <Marker coordinate={{ latitude: lat, longitude: lng }} anchor={{ x: 0.5, y: 0.5 }}>
          <View style={[styles.pin, { backgroundColor: colors.turquoise }]} />
        </Marker>
      </MapView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { height: 160, borderRadius: 16, overflow: 'hidden' },
  pin: { width: 14, height: 14, borderRadius: 7, borderWidth: 2, borderColor: '#fff' },
});
