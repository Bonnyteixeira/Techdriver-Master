import React, { useEffect, useState } from 'react';
import { View, ActivityIndicator } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import * as SplashScreen from 'expo-splash-screen';
import { setStatusBarHidden } from 'expo-status-bar';
import { useAuth } from '@core/auth/AuthContext';
import { useAppStore } from '@store/app.store';
import AuthNavigator from './AuthNavigator';
import PassengerNavigator from './PassengerNavigator';
import DriverNavigator from './DriverNavigator';
import OnboardingNavigator from './OnboardingNavigator';
import { Routes } from './routes';
import { navigationRef } from './navigationRef';
import GlobalDevNavBar from '@shared/components/DevNavBar/GlobalDevNavBar';
import DriverRideOfferOverlay from '@modules/driver/home/DriverRideOfferOverlay';
import ActiveRideResumeGate from '@modules/shared/ride-resume/ActiveRideResumeGate';
import GpsSegundoPlanoController from '@modules/driver/home/GpsSegundoPlanoController';
import BiometricGateScreen from '@modules/auth/biometric/BiometricGateScreen';
import TermsReconsentScreen from '@modules/shared/legal-terms/TermsReconsentScreen';
import PermissionsPrimerScreen from '@modules/shared/permissions/PermissionsPrimerScreen';
import { precisaMostrarPrimer } from '@modules/shared/permissions/permissionsPrimer';
import { legalTermsService, TermoVigente } from '@modules/shared/legal-terms/legalTerms.service';

const Stack = createNativeStackNavigator();

function BootGateVazio() {
  return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator /></View>;
}

export default function AppNavigator() {
  const { isAuthenticated, isLoading, user, biometricEnabled, biometricUnlocked } = useAuth();
  const onboardingDone = useAppStore((s) => s.onboardingDone);
  const devHomeRole = useAppStore((s) => s.devHomeRole);
  const hasHydrated = useAppStore((s) => s.hasHydrated);
  const driverOperational = useAppStore((s) => s.driverOperational);

  // RN-040 / TELA-08 — termos com versão nova ainda não aceita bloqueiam o
  // app até o reaceite. Falha de rede não prende o usuário (re-checa na
  // próxima abertura); o servidor continua sendo a fonte da versão vigente.
  const [termosPendentes, setTermosPendentes] = useState<TermoVigente[] | null>(null);
  const sessaoApp = isAuthenticated && (user?.role === 'driver' || user?.role === 'passenger') && !(biometricEnabled && !biometricUnlocked);
  useEffect(() => {
    if (!sessaoApp) { setTermosPendentes(null); return; }
    let ativo = true;
    legalTermsService.pendentes().then((p) => { if (ativo) setTermosPendentes(p); }).catch(() => { if (ativo) setTermosPendentes([]); });
    return () => { ativo = false; };
  }, [sessaoApp, user?.id]);

  // TELA-06 / COMP-F0-03 — primer de permissões antes da Home (que pede
  // localização/notificações ao montar). Uma vez por aparelho e perfil.
  const perfilApp = user?.role === 'driver' ? 'driver' : 'passenger';
  const [primerPendente, setPrimerPendente] = useState<boolean | null>(null);
  useEffect(() => {
    if (!sessaoApp) { setPrimerPendente(null); return; }
    let ativo = true;
    precisaMostrarPrimer(perfilApp).then((p) => { if (ativo) setPrimerPendente(p); }).catch(() => { if (ativo) setPrimerPendente(false); });
    return () => { ativo = false; };
  }, [sessaoApp, perfilApp]);

  useEffect(() => {
    if (!isLoading && hasHydrated) {
      SplashScreen.hideAsync().catch(() => {});
    }
  }, [isLoading, hasHydrated]);

  // Tema já tem um default seguro (dark) desde o primeiro render — mas
  // precisa aguardar auth (isLoading) E o app.store reidratar do AsyncStorage
  // (hasHydrated), senão onboardingDone lê o default (false) por um instante
  // e pisca a Onboarding pra quem já tinha concluído.
  if (isLoading || !hasHydrated) return null;

  // Mesma condição de resolveScreen() abaixo pra decidir se DriverNavigator
  // está de fato ativo — o overlay só faz sentido (e só deve chamar
  // useIncomingRideOffer/tocar som) numa sessão de motorista, e nunca antes
  // da tela biométrica ser confirmada (senão o app tocaria som/mostraria
  // oferta de corrida por cima do gate, antes da identidade ser validada).
  const biometricPending = biometricEnabled && !biometricUnlocked;
  const isDriverActive = (__DEV__ && devHomeRole === 'driver') || (onboardingDone && isAuthenticated && !biometricPending && user?.role === 'driver' && driverOperational === true);

  const resolveScreen = () => {
    // Dev bypass: skip auth entirely to navigate directly to home modules
    if (__DEV__ && devHomeRole === 'driver') {
      return <Stack.Screen name={Routes.DRIVER_ROOT} component={DriverNavigator} />;
    }
    if (__DEV__ && devHomeRole === 'passenger') {
      return <Stack.Screen name={Routes.PASSENGER_ROOT} component={PassengerNavigator} />;
    }
    if (!onboardingDone) {
      return <Stack.Screen name={Routes.ONBOARDING} component={OnboardingNavigator} />;
    }
    if (!isAuthenticated) {
      return <Stack.Screen name={Routes.AUTH} component={AuthNavigator} />;
    }
    // Sessão já autenticada (token restaurado do SecureStore), mas o usuário
    // optou por biometria neste aparelho e ainda não confirmou a identidade
    // NESTA abertura do app (`biometricUnlocked` é estado de sessão, sempre
    // volta a false ao reabrir — ver AuthContext). A tela de Login tradicional
    // nunca aparece nesse caminho.
    if (biometricEnabled && !biometricUnlocked) {
      return <Stack.Screen name={Routes.BIOMETRIC_GATE} component={BiometricGateScreen} />;
    }
    // Enquanto termos (RN-040) e primer (TELA-06) são consultados, nada da Home
    // monta — senão ela pediria permissões antes da explicação.
    if (sessaoApp && (termosPendentes === null || primerPendente === null)) {
      return <Stack.Screen name={Routes.APP_BOOT_GATE} component={BootGateVazio} />;
    }
    if (termosPendentes && termosPendentes.length > 0) {
      return (
        <Stack.Screen name={Routes.TERMS_RECONSENT}>
          {() => <TermsReconsentScreen pendentes={termosPendentes} onDone={() => setTermosPendentes([])} />}
        </Stack.Screen>
      );
    }
    if (primerPendente) {
      return (
        <Stack.Screen name={Routes.PERMISSIONS_PRIMER}>
          {() => <PermissionsPrimerScreen perfil={perfilApp} onDone={() => setPrimerPendente(false)} />}
        </Stack.Screen>
      );
    }
    if (user?.role === 'driver') {
      return <Stack.Screen name={Routes.DRIVER_ROOT} component={DriverNavigator} />;
    }
    return <Stack.Screen name={Routes.PASSENGER_ROOT} component={PassengerNavigator} />;
  };

  return (
    <NavigationContainer
      ref={navigationRef}
      // App.tsx já esconde a barra de status no boot/retomada — isto aqui é
      // a segunda camada, reafirmando a cada troca de tela. Achado real: no
      // Android moderno (edge-to-edge) uma transição de navegação sozinha já
      // basta pra o sistema "devolver" a barra em telas específicas, mesmo
      // com o hide já aplicado antes — só o listener de AppState não cobria
      // esse gatilho.
      onStateChange={() => { try { setStatusBarHidden(true, 'none'); } catch { /* módulo pode não estar pronto ainda */ } }}
    >
      <Stack.Navigator screenOptions={{ headerShown: false, statusBarHidden: true, animation: 'fade' }}>
        {resolveScreen()}
      </Stack.Navigator>
      {/* Fora do Stack.Navigator de propósito — um único overlay pra árvore
          de navegação inteira, usando navigationRef pra ver/navegar no nível
          aninhado que estiver ativo de verdade (ver GlobalDevNavBar.tsx). */}
      <GlobalDevNavBar />
      {/* Split 2 — Card de Oferta de Corrida: único ponto de montagem real
          (ver DriverRideOfferOverlay.tsx pro motivo de não viver dentro de
          HomeScreen/RidesScreen). */}
      {isDriverActive && <DriverRideOfferOverlay />}
      {/* P0-17 — GPS e alerta de oferta em segundo plano enquanto Online. */}
      {isDriverActive && <GpsSegundoPlanoController />}
      {/* P0-19 — retomada da corrida em curso; só depois dos gates de boot E
          com o onboarding concluído — senão navegava para a corrida com a
          raiz ainda no Onboarding ("NAVIGATE … was not handled", achado no
          teste no aparelho) e o passageiro não via a corrida em andamento. */}
      {onboardingDone && sessaoApp && termosPendentes?.length === 0 && primerPendente === false
        && (user?.role === 'passenger' || driverOperational === true) && <ActiveRideResumeGate key={user?.id} />}
    </NavigationContainer>
  );
}
