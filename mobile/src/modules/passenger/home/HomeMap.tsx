import React, { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import MapView, {
  Marker, MarkerAnimated, AnimatedRegion, Callout, Region, MapType, PROVIDER_GOOGLE,
} from 'react-native-maps';
import * as Location from 'expo-location';
import { Car } from 'lucide-react-native';
import { useTheme } from '@shared/theme';
import { DARK_MAP_STYLE } from '@shared/theme/mapStyle';
import { posicaoMudou, LIMIAR_POSICAO_METROS } from './userLocation';

export interface NearbyDriver {
  id: string;
  lat: number;
  lng: number;
  distanciaKm: number;
}

// Mesmo ícone de "gota" usado no input "Para onde vamos?" (HomeScreen.tsx)
// — pedido explícito do usuário: o passageiro se vê no mapa com o mesmo
// símbolo que usa pra marcar destino, não o ponto azul nativo. Com um anel
// pulsante atrás (efeito "radar", igual Uber/99/inDriver na posição do
// próprio usuário) pra ficar fácil de achar num mapa cheio de coisa.
function PassengerLocationPin({ color }: { color: string }) {
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    // useNativeDriver: false de propósito — um Marker do react-native-maps é
    // capturado como snapshot/bitmap (principalmente no Android), então uma
    // animação rodando só no lado nativo nunca aciona um novo snapshot: o
    // ícone customizado quebra e cai pro pin vermelho padrão do mapa. Com
    // driver JS, cada frame passa pelo React de novo e o Marker (com
    // tracksViewChanges) recaptura certinho.
    const loop = Animated.loop(
      Animated.timing(pulse, { toValue: 1, duration: 1800, easing: Easing.out(Easing.ease), useNativeDriver: false }),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  const scale = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.4, 2] });
  const opacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.5, 0] });

  // Caixa com folga generosa em volta do pino (44×48) — o anel pulsante
  // cresce até 2× um círculo de 16px (raio 16px) sem nunca se aproximar das
  // bordas; sem essa folga, o Marker (capturado como snapshot no Android)
  // cortava o pulso e às vezes o próprio pino no pico da animação. Tudo
  // posicionado por coordenada absoluta (não flex) pra o `anchor` do Marker
  // poder apontar com precisão pra ponta do pino, não pro centro da caixa.
  const CENTER_X = 22;
  const CENTER_Y = 24; // centro do círculo do pino
  const TIP_Y = CENTER_Y + 12; // ponta do pino, onde a coordenada real fica

  return (
    <View style={{ width: 44, height: 48 }}>
      <Animated.View
        style={{
          position: 'absolute', left: CENTER_X - 8, top: CENTER_Y - 8, width: 16, height: 16, borderRadius: 8,
          backgroundColor: color, opacity, transform: [{ scale }],
        }}
      />
      <View style={{
        position: 'absolute', left: CENTER_X - 7, top: CENTER_Y - 7, width: 14, height: 14, borderRadius: 7,
        borderWidth: 2, borderColor: color, alignItems: 'center', justifyContent: 'center',
      }}>
        <View style={{ width: 5, height: 5, borderRadius: 2.5, backgroundColor: color }} />
      </View>
      <View style={{
        position: 'absolute', left: CENTER_X - 5, top: CENTER_Y + 7 - 2, width: 0, height: 0,
        borderLeftWidth: 5, borderRightWidth: 5, borderTopWidth: 7,
        borderLeftColor: 'transparent', borderRightColor: 'transparent', borderTopColor: color,
      }} />
    </View>
  );
}
// Anchor do Marker do passageiro — fração (x,y) dentro da caixa 44×48 onde
// fica a ponta real do pino (22, 36). Exportado só pra manter os dois
// números (tamanho da caixa e anchor) andando juntos num único lugar.
const PASSENGER_PIN_ANCHOR = { x: 22 / 44, y: 36 / 48 };

// Ícone profissional de veículo — mesma família visual do marker do
// motorista (driver/home/HomeMap.tsx DriverMarker): círculo com anel
// translúcido + ícone de carro, nunca uma bolinha genérica.
function NearbyDriverMarker({ color }: { color: string }) {
  return (
    <View style={carStyles.outer}>
      <View style={[carStyles.mid, { backgroundColor: color + '35' }]}>
        <View style={[carStyles.inner, { backgroundColor: color }]}>
          <Car size={14} color="#fff" strokeWidth={2.5} />
        </View>
      </View>
    </View>
  );
}

// Cluster ("+N") — vários motoristas próximos demais pro zoom atual pra
// mostrar separados; abrir mais o zoom os separa de novo automaticamente
// (o agrupamento é recalculado a cada mudança de região).
function ClusterMarker({ count, color }: { count: number; color: string }) {
  return (
    <View style={carStyles.outer}>
      <View style={[carStyles.mid, { backgroundColor: color + '35', width: 34, height: 34, borderRadius: 17 }]}>
        <View style={[carStyles.inner, { backgroundColor: color, width: 30, height: 30, borderRadius: 15 }]}>
          <Text style={carStyles.clusterText}>+{count}</Text>
        </View>
      </View>
    </View>
  );
}

const carStyles = StyleSheet.create({
  outer: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  mid: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  inner: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#fff' },
  clusterText: { fontSize: 11, fontWeight: '800', color: '#fff' },
});

const calloutStyles = StyleSheet.create({
  box: { minWidth: 150, paddingVertical: 8, paddingHorizontal: 12 },
  title: { fontSize: 13, fontWeight: '700', marginBottom: 4 },
  row: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 2 },
  label: { fontSize: 11, color: '#8A94A6' },
  value: { fontSize: 12, fontWeight: '700' },
});

// Velocidade média urbana usada só pra estimar tempo até o motorista mais
// próximo (Distance Matrix real por marcador giraria muita chamada de API
// a cada poll — troca honesta: estimativa em linha reta, deixada clara como
// "estimado" no callout, não uma promessa de rota exata).
const AVG_URBAN_SPEED_KMH = 25;
function estimateEtaMin(distanciaKm: number): number {
  return Math.max(1, Math.round((distanciaKm / AVG_URBAN_SPEED_KMH) * 60));
}

// São Paulo — só usado até a localização real do passageiro resolver, se a
// permissão for negada, e se não houver cidade de franquia geocodificada
// (initialCenter) — mesmo espírito do HomeMap do motorista.
const ZOOM_DELTA = 0.012;
const FALLBACK_REGION: Region = {
  latitude: -23.5505,
  longitude: -46.6333,
  latitudeDelta: ZOOM_DELTA,
  longitudeDelta: ZOOM_DELTA,
};

export interface HomeMapHandle {
  // Centraliza no GPS atual — usado pelo FAB "Minha localização" (HomeScreen.tsx).
  recenter: () => void;
  // Volta a câmera pro norte-pra-cima tradicional — FAB "Reorientar Norte".
  resetNorth: () => void;
}

interface HomeMapProps {
  nearbyDrivers: NearbyDriver[];
  mapType?: MapType;
  showsTraffic?: boolean;
  // Centro provisório da cidade da franquia (geocodificado em HomeScreen.tsx)
  // — só usado antes do primeiro fix real de GPS, pra não abrir em São Paulo
  // hardcoded quando dá pra saber a cidade certa.
  initialCenter?: { latitude: number; longitude: number } | null;
}

// Agrupamento simples por proximidade (sem lib externa) — threshold
// proporcional ao zoom atual (latitudeDelta): bem juntos zoom afastado,
// naturalmente se separam ao aproximar. O(n²) é irrelevante pra até ~30 pontos.
function clusterDrivers(drivers: NearbyDriver[], latitudeDelta: number) {
  const threshold = latitudeDelta * 0.12;
  const clusters: { latitude: number; longitude: number; drivers: NearbyDriver[] }[] = [];
  for (const d of drivers) {
    const near = clusters.find((c) => Math.abs(c.latitude - d.lat) < threshold && Math.abs(c.longitude - d.lng) < threshold);
    if (near) {
      near.drivers.push(d);
      near.latitude = near.drivers.reduce((s, x) => s + x.lat, 0) / near.drivers.length;
      near.longitude = near.drivers.reduce((s, x) => s + x.lng, 0) / near.drivers.length;
    } else {
      clusters.push({ latitude: d.lat, longitude: d.lng, drivers: [d] });
    }
  }
  return clusters;
}

const HomeMap = forwardRef<HomeMapHandle, HomeMapProps>(function HomeMap(
  { nearbyDrivers, mapType = 'standard', showsTraffic = false, initialCenter },
  ref,
) {
  const { theme, colors } = useTheme();
  const isDarkStyle = theme === 'dark' || theme === 'gold';
  const [region, setRegion] = useState<Region>(FALLBACK_REGION);
  // Posição real do GPS — separada de `region` (viewport do mapa, que muda
  // quando o passageiro arrasta/dá zoom). O marcador e o "recenter" sempre
  // usam esta, nunca o viewport atual, senão a gota "seguiria" o dedo do
  // passageiro ao invés de ficar fixa na posição real dele.
  const [myCoords, setMyCoords] = useState<{ latitude: number; longitude: number } | null>(null);
  const mapRef = useRef<MapView>(null);
  const autoFitDone = useRef(false);

  useEffect(() => {
    let cancelled = false;
    let assinatura: Location.LocationSubscription | null = null;

    (async () => {
      try {
        const current = await Location.getForegroundPermissionsAsync();
        let granted = current.status === Location.PermissionStatus.GRANTED;
        if (!granted) {
          const requested = await Location.requestForegroundPermissionsAsync();
          granted = requested.status === Location.PermissionStatus.GRANTED;
        }
        if (!granted || cancelled) return;

        // Achado no teste no aparelho: a leitura nova do GPS (Balanced) pode
        // levar vários segundos e, nesse meio-tempo, o centro geocodificado da
        // cidade da franquia ocupava o mapa (com um nome de cidade fictício o
        // Google casou outra cidade — o passageiro em Catanduva via Birigui).
        // A última posição conhecida responde na hora e já centra no lugar certo.
        const centrar = (coords: { latitude: number; longitude: number }) => {
          const alvo = { ...coords, latitudeDelta: ZOOM_DELTA, longitudeDelta: ZOOM_DELTA };
          setRegion(alvo);
          setMyCoords(coords);
          // region é controlado, mas um onRegionChangeComplete atrasado da
          // posição anterior podia sobrescrevê-lo — mover a câmera de fato.
          mapRef.current?.animateToRegion(alvo, 300);
        };
        const ultima = await Location.getLastKnownPositionAsync({ maxAge: 5 * 60_000 }).catch(() => null);
        if (cancelled) return;
        if (ultima) centrar({ latitude: ultima.coords.latitude, longitude: ultima.coords.longitude });

        const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        if (cancelled) return;
        const coords = { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
        if (!ultima || posicaoMudou({ latitude: ultima.coords.latitude, longitude: ultima.coords.longitude }, coords)) centrar(coords);

        // COMP-F1-01 — a gota do passageiro era uma foto do primeiro GPS: quem
        // andava com o app aberto via o pin parado onde abriu. Agora segue a
        // posição real (o viewport não pula — só o marcador se move). O ponto
        // azul nativo (showsUserLocation) continua desligado de propósito: a
        // gota É o marcador do passageiro, os dois juntos se sobrepõem.
        const sub = await Location.watchPositionAsync(
          { accuracy: Location.Accuracy.Balanced, distanceInterval: LIMIAR_POSICAO_METROS, timeInterval: 10_000 },
          (p) => {
            const novo = { latitude: p.coords.latitude, longitude: p.coords.longitude };
            setMyCoords((atual) => (posicaoMudou(atual, novo) ? novo : atual));
          },
        );
        if (cancelled) sub.remove(); else assinatura = sub;
      } catch {
        // Sem permissão/GPS indisponível — mapa continua no fallback, tela
        // segue funcional (mesmo espírito do resto do app: falha isolada de
        // GPS nunca derruba a tela).
      }
    })();

    return () => { cancelled = true; assinatura?.remove(); };
  }, []);

  // Centralização provisória pela cidade da franquia — só entra em jogo se
  // o GPS real ainda não respondeu; nunca sobrepõe o GPS depois de chegar.
  useEffect(() => {
    if (!initialCenter || myCoords) return;
    const id = setTimeout(() => {
      setRegion({ ...initialCenter, latitudeDelta: ZOOM_DELTA, longitudeDelta: ZOOM_DELTA });
    }, 0);
    return () => clearTimeout(id);
  }, [initialCenter, myCoords]);

  useImperativeHandle(ref, () => ({
    recenter: () => {
      const target = myCoords ?? region;
      mapRef.current?.animateToRegion({ ...target, latitudeDelta: ZOOM_DELTA, longitudeDelta: ZOOM_DELTA }, 450);
    },
    resetNorth: () => {
      mapRef.current?.animateCamera({ heading: 0 }, { duration: 300 });
    },
  }), [myCoords, region]);

  // Zoom inteligente: assim que a posição real do passageiro E a primeira
  // leva de motoristas próximos chegam, ajusta a câmera pra enquadrar os
  // dois — só uma vez por sessão (não fica "puxando" o mapa a cada poll).
  useEffect(() => {
    if (autoFitDone.current || !myCoords || nearbyDrivers.length === 0) return;
    autoFitDone.current = true;
    const points = [myCoords, ...nearbyDrivers.slice(0, 8).map((d) => ({ latitude: d.lat, longitude: d.lng }))];
    mapRef.current?.fitToCoordinates(points, { edgePadding: { top: 140, right: 60, bottom: 220, left: 60 }, animated: true });
  }, [myCoords, nearbyDrivers]);

  // Uma AnimatedRegion por motorista, reaproveitada entre renders — é o que
  // permite o carrinho DESLIZAR pra nova posição a cada atualização em vez
  // de teletransportar. useNativeDriver: false pelo mesmo motivo do pulso
  // acima (posição de Marker não é suportada pelo native driver aqui).
  const animatedRegions = useRef<Map<string, AnimatedRegion>>(new Map());
  const getOrCreateRegion = (id: string, lat: number, lng: number): AnimatedRegion => {
    let r = animatedRegions.current.get(id);
    if (!r) {
      r = new AnimatedRegion({ latitude: lat, longitude: lng, latitudeDelta: 0, longitudeDelta: 0 });
      animatedRegions.current.set(id, r);
    }
    return r;
  };

  useEffect(() => {
    const currentIds = new Set(nearbyDrivers.map((d) => d.id));
    for (const id of animatedRegions.current.keys()) {
      if (!currentIds.has(id)) animatedRegions.current.delete(id);
    }
    nearbyDrivers.forEach((d) => {
      const existing = animatedRegions.current.get(d.id);
      if (existing) {
        // `toValue`/deltas aqui só existem pra satisfazer o tipo (Region &
        // TimingAnimationConfig) — a implementação real de AnimatedRegion.timing
        // ignora `toValue` no nível raiz e usa latitude/longitude individualmente.
        existing.timing({
          latitude: d.lat, longitude: d.lng, latitudeDelta: 0, longitudeDelta: 0,
          toValue: 0, duration: 1200, useNativeDriver: false,
        }).start();
      }
    });
  }, [nearbyDrivers]);

  const clusters = useMemo(() => clusterDrivers(nearbyDrivers, region.latitudeDelta), [nearbyDrivers, region.latitudeDelta]);

  return (
    <View style={styles.container}>
      <MapView
        ref={mapRef}
        provider={PROVIDER_GOOGLE}
        style={StyleSheet.absoluteFill}
        region={region}
        onRegionChangeComplete={setRegion}
        mapType={mapType}
        showsTraffic={showsTraffic}
        customMapStyle={isDarkStyle ? DARK_MAP_STYLE : []}
        showsUserLocation={false}
        showsMyLocationButton={false}
        toolbarEnabled={false}
      >
        {clusters.map((cluster) => {
          if (cluster.drivers.length > 1) {
            return (
              <Marker
                key={`cluster-${cluster.drivers.map((d) => d.id).sort().join('-')}`}
                coordinate={{ latitude: cluster.latitude, longitude: cluster.longitude }}
                anchor={{ x: 0.5, y: 0.5 }}
                tracksViewChanges={false}
              >
                <ClusterMarker count={cluster.drivers.length} color={colors.turquoise} />
                <Callout tooltip={false}>
                  <View style={calloutStyles.box}>
                    <Text style={calloutStyles.title}>{cluster.drivers.length} motoristas nesta área</Text>
                    <View style={calloutStyles.row}>
                      <Text style={calloutStyles.label}>Mais próximo</Text>
                      <Text style={calloutStyles.value}>{Math.min(...cluster.drivers.map((d) => d.distanciaKm)).toFixed(1)} km</Text>
                    </View>
                  </View>
                </Callout>
              </Marker>
            );
          }

          const d = cluster.drivers[0];
          return (
            <MarkerAnimated
              key={d.id}
              coordinate={getOrCreateRegion(d.id, d.lat, d.lng)}
              anchor={{ x: 0.5, y: 0.5 }}
            >
              <NearbyDriverMarker color={colors.turquoise} />
              <Callout tooltip={false}>
                <View style={calloutStyles.box}>
                  <Text style={calloutStyles.title}>Motorista disponível</Text>
                  <View style={calloutStyles.row}>
                    <Text style={calloutStyles.label}>Distância</Text>
                    <Text style={calloutStyles.value}>{d.distanciaKm.toFixed(1)} km</Text>
                  </View>
                  <View style={calloutStyles.row}>
                    <Text style={calloutStyles.label}>Tempo estimado</Text>
                    <Text style={calloutStyles.value}>{estimateEtaMin(d.distanciaKm)} min</Text>
                  </View>
                </View>
              </Callout>
            </MarkerAnimated>
          );
        })}

        {myCoords && (
          // tracksViewChanges: true de propósito (diferente dos carrinhos
          // acima) — precisa recapturar o snapshot a cada frame do pulso,
          // senão a animação não aparece e o ícone customizado corre risco
          // de cair pro pin padrão do mapa.
          <Marker coordinate={myCoords} anchor={PASSENGER_PIN_ANCHOR} tracksViewChanges>
            <PassengerLocationPin color={colors.turquoise} />
          </Marker>
        )}
      </MapView>
    </View>
  );
});

export default HomeMap;

const styles = StyleSheet.create({
  container: { flex: 1 },
});
