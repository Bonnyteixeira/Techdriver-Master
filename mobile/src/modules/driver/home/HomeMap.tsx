import React, { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import MapView, { Marker, Heatmap, Polygon, Circle, PROVIDER_GOOGLE, Region } from 'react-native-maps';
import { Car, Fuel } from 'lucide-react-native';
import { useTheme } from '@shared/theme';
import { DARK_MAP_STYLE } from '@shared/theme/mapStyle';
import { driverLocationService, DriverCoords } from '../services/driverLocation.service';
import { GeofenceOverlay, GasStation } from './homeIntelligence.service';

// São Paulo — último recurso: só aparece se nem o GPS (getCurrentPositionSafe/
// useDriverLocationTracking, ver HomeScreen.tsx) nem o geocode da cidade da
// franquia (`initialCenter`, abaixo) responderem ainda. Delta baixo (~0,008)
// já abre no "segundo zoom" (nível de rua), não no zoom largo de cidade
// inteira que tinha antes.
const ZOOM_DELTA = 0.008;
const FALLBACK_REGION: Region = {
  latitude: -23.5505,
  longitude: -46.6333,
  latitudeDelta: ZOOM_DELTA,
  longitudeDelta: ZOOM_DELTA,
};

export interface HeatmapPoint {
  latitude: number;
  longitude: number;
  weight?: number;
}

export interface HomeMapHandle {
  // Centraliza no GPS atual com o mesmo zoom de rua — usado pelo botão
  // "Minha localização" da coluna lateral (HomeScreen.tsx).
  recenter: () => void;
}

interface HomeMapProps {
  // Posição ao vivo enquanto Online — null quando Offline ou sem fix ainda
  // (ver useDriverLocationTracking em HomeScreen.tsx, que só liga o GPS
  // contínuo com o motorista Online). Offline, o mapa usa a última posição
  // conhecida (uma leitura pontual abaixo) em vez de ficar sem nada.
  liveCoords?: DriverCoords | null;
  mapType?: 'standard' | 'satellite';
  showsTraffic?: boolean;
  heatmapPoints?: HeatmapPoint[] | null;
  // "Região da Franquia" — cercas geográficas reais (GET /geofences, mesma
  // fonte do Painel Master), só desenhadas quando o FAB correspondente está
  // ligado (ver HomeScreen.tsx).
  geofences?: GeofenceOverlay[] | null;
  // Postos de combustível próximos (GET /tracking/gas-stations, Places API) —
  // só buscados/desenhados quando o FAB correspondente está ligado.
  gasStations?: GasStation[] | null;
  // Centro conhecido da cidade da franquia (geocodificado) — só usado ANTES
  // do primeiro fix real de GPS, pra não abrir mais em São Paulo hardcoded
  // quando dá pra saber a cidade certa. Uma vez que hasRealFix vira true, é
  // ignorado (o GPS real sempre tem prioridade).
  initialCenter?: { latitude: number; longitude: number } | null;
  // Modo Navegação — câmera vira "heading-up" (gira com o sentido do
  // trajeto, igual Google Maps/Waze em navegação), com tilt 3D e zoom de
  // rua. Desligado = norte sempre pra cima (mapa tradicional).
  navigationMode?: boolean;
}

const NAV_PITCH = 55;
const NAV_ZOOM = 18;

const HomeMap = forwardRef<HomeMapHandle, HomeMapProps>(function HomeMap(
  { liveCoords, mapType = 'standard', showsTraffic = false, heatmapPoints, geofences, gasStations, initialCenter, navigationMode = false },
  ref,
) {
  const { theme, colors } = useTheme();
  const isDarkStyle = theme === 'dark' || theme === 'gold';
  const [region, setRegion] = useState<Region>(FALLBACK_REGION);
  const [hasRealFix, setHasRealFix] = useState(false);
  const mapRef = useRef<MapView>(null);

  useEffect(() => {
    if (liveCoords || hasRealFix) return;
    driverLocationService.getCurrentPositionSafe().then((coords) => {
      if (!coords) return;
      setRegion({ latitude: coords.latitude, longitude: coords.longitude, latitudeDelta: ZOOM_DELTA, longitudeDelta: ZOOM_DELTA });
      setHasRealFix(true);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Centralização provisória pela cidade da franquia (geocodificada em
  // HomeScreen.tsx) — só entra em jogo se o GPS real ainda não respondeu;
  // não marca hasRealFix (isso é reservado pro GPS de verdade, que sempre
  // assume assim que chegar, via o efeito abaixo).
  useEffect(() => {
    if (!initialCenter || liveCoords || hasRealFix) return;
    // setTimeout(0): evita disparar o setState síncrono dentro do corpo do
    // efeito (react-hooks/set-state-in-effect) sem mudar o comportamento —
    // é uma centralização provisória de qualquer forma, um tick depois é
    // imperceptível.
    const id = setTimeout(() => {
      setRegion({ latitude: initialCenter.latitude, longitude: initialCenter.longitude, latitudeDelta: ZOOM_DELTA, longitudeDelta: ZOOM_DELTA });
    }, 0);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialCenter]);

  useEffect(() => {
    if (!liveCoords) return;
    setRegion((prev) => ({ ...prev, latitude: liveCoords.latitude, longitude: liveCoords.longitude }));
    setHasRealFix(true);
  }, [liveCoords]);

  // Modo Navegação ligado: câmera gira pra acompanhar o sentido do trajeto
  // (heading-up) com tilt 3D — o carrinho (marker `flat`) fica sempre
  // apontado pra cima na tela, igual Google Maps/Waze navegando, porque a
  // rotação do marker e da câmera se cancelam quando são iguais.
  useEffect(() => {
    if (!navigationMode || !liveCoords) return;
    mapRef.current?.animateCamera({
      center: { latitude: liveCoords.latitude, longitude: liveCoords.longitude },
      heading: liveCoords.heading ?? 0,
      pitch: NAV_PITCH,
      zoom: NAV_ZOOM,
    }, { duration: 500 });
  }, [navigationMode, liveCoords]);

  // Desligou o Modo Navegação: volta pro norte-pra-cima tradicional, sem
  // tilt.
  useEffect(() => {
    if (navigationMode) return;
    mapRef.current?.animateCamera({ heading: 0, pitch: 0 }, { duration: 400 });
  }, [navigationMode]);

  useImperativeHandle(ref, () => ({
    recenter: () => {
      const target = liveCoords ?? region;
      const nextRegion: Region = { latitude: target.latitude, longitude: target.longitude, latitudeDelta: ZOOM_DELTA, longitudeDelta: ZOOM_DELTA };
      mapRef.current?.animateToRegion(nextRegion, 450);
      setRegion(nextRegion);
    },
  }), [liveCoords, region]);

  const markerCoords = liveCoords ?? (hasRealFix ? { latitude: region.latitude, longitude: region.longitude } : null);

  return (
    <View style={styles.container}>
      <MapView
        ref={mapRef}
        provider={PROVIDER_GOOGLE}
        style={StyleSheet.absoluteFill}
        region={region}
        onRegionChangeComplete={setRegion}
        customMapStyle={isDarkStyle ? DARK_MAP_STYLE : []}
        mapType={mapType}
        showsTraffic={showsTraffic}
        showsUserLocation={false}
        showsMyLocationButton={false}
        toolbarEnabled={false}
      >
        {heatmapPoints && heatmapPoints.length > 0 && (
          <Heatmap
            points={heatmapPoints}
            radius={40}
            opacity={0.75}
            gradient={{
              colorMapSize: 256,
              colors: [colors.turquoise, colors.warning, colors.error],
              startPoints: [0.2, 0.6, 1],
            }}
          />
        )}

        {geofences?.map((g) => (
          g.tipoDesenho === 'CIRCULO' && g.circuloCentro ? (
            <Circle
              key={g.id}
              center={{ latitude: g.circuloCentro.lat, longitude: g.circuloCentro.lng }}
              radius={g.circuloRaioMetros}
              strokeColor={g.cor}
              fillColor={g.cor + '22'}
              strokeWidth={2}
            />
          ) : g.poligono.length > 0 ? (
            <Polygon
              key={g.id}
              coordinates={g.poligono.map((p) => ({ latitude: p.lat, longitude: p.lng }))}
              strokeColor={g.cor}
              fillColor={g.cor + '22'}
              strokeWidth={2}
            />
          ) : null
        ))}

        {gasStations?.map((g) => (
          <Marker key={g.id} coordinate={{ latitude: g.lat, longitude: g.lng }} anchor={{ x: 0.5, y: 0.5 }} title={g.name} description={g.address ?? undefined}>
            <GasStationMarker />
          </Marker>
        ))}

        {markerCoords && (
          <Marker coordinate={markerCoords} anchor={{ x: 0.5, y: 0.5 }} flat rotation={liveCoords?.heading ?? 0}>
            <DriverMarker color={colors.turquoise} />
          </Marker>
        )}
      </MapView>
    </View>
  );
});

export default HomeMap;

// Carrinho real (não mais um pontinho) — gira com o heading do GPS
// (Marker `flat` + `rotation`) pra indicar o sentido em que o motorista
// está apontado, mesmo padrão visual de Uber/99/inDriver.
function DriverMarker({ color }: { color: string }) {
  return (
    <View style={markerStyles.outer}>
      <View style={[markerStyles.mid, { backgroundColor: color + '35' }]}>
        <View style={[markerStyles.inner, { backgroundColor: color }]}>
          <Car size={16} color="#fff" strokeWidth={2.5} />
        </View>
      </View>
    </View>
  );
}

// Marker de posto de combustível (Places API) — pin laranja, mesma família
// visual do marker do motorista (círculo com anel translúcido).
function GasStationMarker() {
  return (
    <View style={markerStyles.gasOuter}>
      <View style={markerStyles.gasInner}>
        <Fuel size={14} color="#fff" strokeWidth={2.5} />
      </View>
    </View>
  );
}

const markerStyles = StyleSheet.create({
  outer: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  mid: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  inner: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#fff' },
  gasOuter: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center' },
  gasInner: {
    width: 26, height: 26, borderRadius: 13,
    backgroundColor: '#F5871F',
    alignItems: 'center', justifyContent: 'center',
    borderWidth: 2, borderColor: '#fff',
  },
});

const styles = StyleSheet.create({
  container: { flex: 1 },
});
