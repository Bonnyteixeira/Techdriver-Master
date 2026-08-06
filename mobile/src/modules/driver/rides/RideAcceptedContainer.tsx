import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, Animated, ActivityIndicator, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import MapView, { Marker, PROVIDER_GOOGLE } from 'react-native-maps';
import { useNavigation } from '@react-navigation/native';
import { Routes } from '@navigation/routes';
import { useTheme, spacing, ThemeColors } from '@shared/theme';
import { DARK_MAP_STYLE } from '@shared/theme/mapStyle';
import { SosButton } from '@shared/components';
import RideAcceptedCard from '../components/RideAcceptedCard';
import RideQuickActionsSheets from '../components/RideQuickActionsSheets';
import { rideAcceptedService } from '../services/rideAccepted.service';
import { RideAcceptedDto } from '../types/rideAccepted.types';
import { useDriverLocationTracking } from './useDriverLocationTracking';
import { useRideSocket, RideCancelledEvent } from './useRideSocket';
import { useRideQuickActions } from './useRideQuickActions';
import { useDriverStore } from '../store/driver.store';
import { DriverCoords } from '../services/driverLocation.service';
import { rideLifecycleService } from '../services/rideLifecycle.service';
import { disconnectSocketIfIdle } from '@core/api/socket';

// Card 02 — Corrida Aceita. Card flutuante visível por alguns segundos (tempo
// configurável por franquia — ride.tempoCardAceitoSegundos, Painel Master >
// Corridas > Configurações — nunca mais fixo em 6s), some sozinho e deixa só
// mapa + botões flutuantes até o motorista chegar (Card 03, fora de escopo
// aqui). Estados MOTORISTA_A_CAMINHO/CHEGOU/EM_ANDAMENTO seguem tratados
// pela tela mockada pré-existente (ver RideActiveScreen.tsx) — este
// container só cobre a fatia MOTORISTA_ACEITO.
const CARD_VISIBLE_MS_PADRAO = 6000;

// Backoff pra confirmar MOTORISTA_A_CAMINHO depois que o card recolhe —
// antes disso, uma falha isolada de rede (aCaminho() ou getAtual()) travava
// o motorista pra sempre só no mapa + botões flutuantes, sem NENHUM card
// seguinte (EnRouteCard em diante) e sem chance de tentar de novo.
const ADVANCE_RETRY_DELAYS_MS = [2000, 4000, 8000, 16000, 30000];

function FloatingButton({ icon, onPress, disabled, colors }: { icon: string; onPress: () => void; disabled?: boolean; colors: ThemeColors }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled}
      activeOpacity={0.8}
      style={[floatingStyles.btn, { backgroundColor: colors.card, borderColor: colors.cardBorder, opacity: disabled ? 0.4 : 1 }]}
    >
      <Text style={{ fontSize: 22 }}>{icon}</Text>
    </TouchableOpacity>
  );
}

const floatingStyles = StyleSheet.create({
  btn: { width: 52, height: 52, borderRadius: 26, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});

// `initialRide` — já resolvido por quem montou este container (ver
// RideActiveScreen.tsx), evita um segundo GET /corridas/aceita-atual
// redundante logo em seguida do primeiro. `undefined` = ainda não resolvido
// (busca sozinho); `null` = resolvido e não há corrida aceita.
// `onEnRoute` — Estado 02→03: chamado quando o card recolhe sozinho, depois
// de já ter confirmado MOTORISTA_A_CAMINHO no backend. RideActiveScreen usa
// isso pra trocar este container pelo RideLifecycleContainer (Estados 03–10).
export default function RideAcceptedContainer({
  initialRide, onEnRoute,
}: { initialRide?: RideAcceptedDto | null; onEnRoute?: (ride: RideAcceptedDto) => void }) {
  const navigation = useNavigation<any>();
  const { colors, theme } = useTheme();
  const isDarkStyle = theme === 'dark' || theme === 'gold';
  const s = createStyles(colors);
  const setAcceptedRide = useDriverStore((s2) => s2.setAcceptedRide);

  const [ride, setRide] = useState<RideAcceptedDto | null>(initialRide ?? null);
  const [loading, setLoading] = useState(initialRide === undefined);
  const [collapsed, setCollapsed] = useState(false);
  const [advanceFailed, setAdvanceFailed] = useState(false);
  const [driverPos, setDriverPos] = useState<DriverCoords | null>(null);
  const mapRef = useRef<MapView>(null);
  const entrance = useRef(new Animated.Value(0)).current;
  const rideRef = useRef(ride);
  rideRef.current = ride;
  const onEnRouteRef = useRef(onEnRoute);
  onEnRouteRef.current = onEnRoute;
  const advanceRetryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const advanceCancelledRef = useRef(false);

  const qa = useRideQuickActions(ride);

  // Estado 03 — Deslocamento até embarque. Confirma MOTORISTA_A_CAMINHO no
  // backend e busca o estado atualizado. Busca `getAtual()` mesmo se
  // `aCaminho()` falhar — a falha pode ter sido só na resposta, o backend já
  // pode ter avançado de verdade. Só desiste (mostra o botão de retry manual)
  // depois de esgotar os backoffs — nunca fica muda pra sempre.
  const tentarAvancar = useCallback(async (attempt: number) => {
    const corridaId = rideRef.current?.corridaId;
    if (!corridaId || advanceCancelledRef.current) return;
    try {
      await rideLifecycleService.aCaminho(corridaId);
    } catch {
      // ignorado de propósito — tenta buscar o estado real mesmo assim
    }
    try {
      const atualizada = await rideAcceptedService.getAtual();
      if (advanceCancelledRef.current) return;
      if (atualizada) {
        setAdvanceFailed(false);
        onEnRouteRef.current?.(atualizada);
        return;
      }
    } catch {
      // rede fora do ar — cai pro retry abaixo
    }
    if (advanceCancelledRef.current) return;
    const delay = ADVANCE_RETRY_DELAYS_MS[attempt];
    if (delay == null) {
      setAdvanceFailed(true);
      return;
    }
    advanceRetryTimer.current = setTimeout(() => { void tentarAvancar(attempt + 1); }, delay);
  }, []);

  const handleRetryAdvance = () => {
    setAdvanceFailed(false);
    if (advanceRetryTimer.current) clearTimeout(advanceRetryTimer.current);
    void tentarAvancar(0);
  };

  useEffect(() => {
    advanceCancelledRef.current = false;
    return () => {
      advanceCancelledRef.current = true;
      if (advanceRetryTimer.current) clearTimeout(advanceRetryTimer.current);
    };
  }, []);

  useEffect(() => {
    if (initialRide !== undefined) {
      setAcceptedRide(initialRide);
      return undefined;
    }
    let active = true;
    (async () => {
      const data = await rideAcceptedService.getAtual().catch(() => null);
      if (!active) return;
      setRide(data);
      setAcceptedRide(data);
      setLoading(false);
    })();
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Entrada (fade+slide up) e temporizador de auto-recolhimento (fade+slide down).
  useEffect(() => {
    if (!ride) return undefined;
    entrance.setValue(0);
    Animated.timing(entrance, { toValue: 1, duration: 260, useNativeDriver: true }).start();

    const timer = setTimeout(() => {
      Animated.timing(entrance, { toValue: 0, duration: 260, useNativeDriver: true }).start(() => {
        setCollapsed(true);
        setAdvanceFailed(false);
        void tentarAvancar(0);
      });
    }, (ride.tempoCardAceitoSegundos ?? CARD_VISIBLE_MS_PADRAO / 1000) * 1000);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ride?.corridaId]);

  const handleCancelled = useCallback((_evt: RideCancelledEvent) => {
    setAcceptedRide(null);
    disconnectSocketIfIdle();
    navigation.reset({ index: 0, routes: [{ name: Routes.DRIVER_HOME }] });
  }, [navigation, setAcceptedRide]);

  useRideSocket(ride?.corridaId ?? null, handleCancelled);

  useDriverLocationTracking({
    ativo: !!ride,
    driverId: ride?.motoristaId ?? null,
    tenantId: ride?.tenantId ?? null,
    rideId: ride?.corridaId ?? null,
    onPosition: setDriverPos,
  });

  const handleCenterMap = () => {
    if (!driverPos || !mapRef.current) return;
    mapRef.current.animateToRegion({
      latitude: driverPos.latitude, longitude: driverPos.longitude, latitudeDelta: 0.01, longitudeDelta: 0.01,
    }, 300);
  };

  if (loading) {
    return (
      <View style={s.centerWrap}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (!ride) {
    return (
      <View style={s.centerWrap}>
        <Text style={{ color: colors.textSecondary, textAlign: 'center', paddingHorizontal: spacing.xl }}>
          Nenhuma corrida aceita no momento.
        </Text>
        {__DEV__ && (
          <Text style={{ color: colors.warning, textAlign: 'center', paddingHorizontal: spacing.xl, marginTop: spacing.sm, fontSize: 12 }}>
            (dev) Se você chegou aqui pelo botão "Simular nova solicitação", isso é esperado — a oferta simulada
            não existe no backend, então não há corrida real pra este card mostrar. Aceite uma oferta REAL pra testar.
          </Text>
        )}
      </View>
    );
  }

  const hasOrigemCoords = ride.origemLat != null && ride.origemLng != null;
  const region = hasOrigemCoords
    ? { latitude: Number(ride.origemLat), longitude: Number(ride.origemLng), latitudeDelta: 0.02, longitudeDelta: 0.02 }
    : undefined;

  return (
    <View style={{ flex: 1 }}>
      <MapView
        ref={mapRef}
        provider={PROVIDER_GOOGLE}
        style={StyleSheet.absoluteFill}
        initialRegion={region}
        customMapStyle={isDarkStyle ? DARK_MAP_STYLE : []}
        showsUserLocation
        showsMyLocationButton={false}
        toolbarEnabled={false}
      >
        {region && (
          <Marker coordinate={{ latitude: region.latitude, longitude: region.longitude }} title="Embarque" description={ride.origemEndereco} />
        )}
        {driverPos && (
          <Marker coordinate={{ latitude: driverPos.latitude, longitude: driverPos.longitude }} title="Você" pinColor={colors.primary} />
        )}
      </MapView>

      {!collapsed && (
        <View style={s.cardWrap} pointerEvents="box-none">
          <Animated.View
            style={{
              opacity: entrance,
              transform: [{ translateY: entrance.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) }],
            }}
          >
            <RideAcceptedCard ride={ride} qa={qa} />
          </Animated.View>
        </View>
      )}

      {collapsed && (
        <SafeAreaView style={s.floatingSafe} pointerEvents="box-none">
          <View style={s.floatingCol}>
            <FloatingButton icon="💬" onPress={() => qa.setSheet('mensagens')} colors={colors} />
            <FloatingButton icon="📞" onPress={qa.handleLigar} disabled={!ride.passageiro.phone} colors={colors} />
            <SosButton onPress={() => navigation.navigate(Routes.DRIVER_SOS)} />
            <FloatingButton icon="🎯" onPress={handleCenterMap} disabled={!driverPos} colors={colors} />
            {advanceFailed && <FloatingButton icon="🔄" onPress={handleRetryAdvance} colors={colors} />}
          </View>
        </SafeAreaView>
      )}

      <RideQuickActionsSheets qa={qa} />
    </View>
  );
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    centerWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: c.background },
    cardWrap: {
      position: 'absolute', left: 0, right: 0, bottom: 0,
      paddingHorizontal: spacing.md, paddingBottom: spacing.lg,
    },
    floatingSafe: { position: 'absolute', top: 0, right: 0, bottom: 0, alignItems: 'flex-end' },
    floatingCol: { gap: spacing.sm, marginTop: spacing.xl, marginRight: spacing.md },
  });
}
