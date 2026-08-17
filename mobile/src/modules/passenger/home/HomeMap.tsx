import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import MapView, { Region, PROVIDER_GOOGLE } from 'react-native-maps';
import * as Location from 'expo-location';
import { useTheme } from '@shared/theme';
import { DARK_MAP_STYLE } from '@shared/theme/mapStyle';

// São Paulo — só usado até a localização real do passageiro resolver (ou se
// a permissão for negada); mesmo espírito do HomeMap do motorista, mas aqui
// vira o ponto de partida real assim que o GPS responder, não fica fixo.
const FALLBACK_REGION: Region = {
  latitude: -23.5505,
  longitude: -46.6333,
  latitudeDelta: 0.02,
  longitudeDelta: 0.02,
};

export default function HomeMap() {
  const { theme } = useTheme();
  const isDarkStyle = theme === 'dark' || theme === 'gold';
  const [region, setRegion] = useState<Region>(FALLBACK_REGION);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const current = await Location.getForegroundPermissionsAsync();
        let granted = current.status === Location.PermissionStatus.GRANTED;
        if (!granted) {
          const requested = await Location.requestForegroundPermissionsAsync();
          granted = requested.status === Location.PermissionStatus.GRANTED;
        }
        if (!granted || cancelled) return;

        const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        if (cancelled) return;
        setRegion({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          latitudeDelta: 0.012,
          longitudeDelta: 0.012,
        });
      } catch {
        // Sem permissão/GPS indisponível — mapa continua no fallback, tela
        // segue funcional (mesmo espírito do resto do app: falha isolada de
        // GPS nunca derruba a tela).
      }
    })();

    return () => { cancelled = true; };
  }, []);

  return (
    <View style={styles.container}>
      <MapView
        provider={PROVIDER_GOOGLE}
        style={StyleSheet.absoluteFill}
        region={region}
        onRegionChangeComplete={setRegion}
        customMapStyle={isDarkStyle ? DARK_MAP_STYLE : []}
        showsUserLocation
        showsMyLocationButton={false}
        toolbarEnabled={false}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
});
