import React from 'react';
import { StyleSheet, View } from 'react-native';
import MapView, { Marker, PROVIDER_GOOGLE } from 'react-native-maps';
import { useTheme, ThemeColors } from '@shared/theme';
import { DARK_MAP_STYLE } from '@shared/theme/mapStyle';

// Mock — sem GPS/tracking real ainda (ver core/security e MOBILE_APP_
// SPECIFICATION.md §41). Região e marcadores fixos só pra validar a
// integração real do Google Maps; troca pela posição real assim que
// expo-location + o backend de tracking estiverem plugados aqui.
const MOCK_REGION = {
  latitude: -23.5505,
  longitude: -46.6333,
  latitudeDelta: 0.02,
  longitudeDelta: 0.02,
};

const MOCK_NEARBY_RIDES = [
  { id: '1', latitude: -23.5487, longitude: -46.6355 },
  { id: '2', latitude: -23.5522, longitude: -46.6301 },
  { id: '3', latitude: -23.5498, longitude: -46.6288 },
];

export default function HomeMap() {
  const { theme, colors } = useTheme();
  const isDarkStyle = theme === 'dark' || theme === 'gold';

  return (
    <View style={styles.container}>
      <MapView
        provider={PROVIDER_GOOGLE}
        style={StyleSheet.absoluteFill}
        initialRegion={MOCK_REGION}
        customMapStyle={isDarkStyle ? DARK_MAP_STYLE : []}
        showsUserLocation={false}
        showsMyLocationButton={false}
        toolbarEnabled={false}
      >
        <Marker coordinate={MOCK_REGION} anchor={{ x: 0.5, y: 0.5 }}>
          <DriverMarker color={colors.turquoise} />
        </Marker>

        {MOCK_NEARBY_RIDES.map((ride) => (
          <Marker key={ride.id} coordinate={ride} anchor={{ x: 0.5, y: 0.5 }}>
            <View style={carDotStyles(colors).dot} />
          </Marker>
        ))}
      </MapView>
    </View>
  );
}

function DriverMarker({ color }: { color: string }) {
  return (
    <View style={markerStyles.outer}>
      <View style={[markerStyles.mid, { backgroundColor: color + '35' }]}>
        <View style={[markerStyles.inner, { backgroundColor: color }]} />
      </View>
    </View>
  );
}

const markerStyles = StyleSheet.create({
  outer: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  mid: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  inner: { width: 14, height: 14, borderRadius: 7, borderWidth: 2, borderColor: '#fff' },
});

function carDotStyles(c: ThemeColors) {
  return StyleSheet.create({
    dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: c.turquoise, borderWidth: 1.5, borderColor: '#fff' },
  });
}

const styles = StyleSheet.create({
  container: { flex: 1 },
});
