import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NavigationState, PartialState } from '@react-navigation/native';
import { navigationRef, navegarNoApp } from '@navigation/navigationRef';
import { Routes } from '@navigation/routes';
import { useAppStore } from '@store/app.store';

type AnyNavState = NavigationState | PartialState<NavigationState>;

// Acha o estado do navigator ATIVO de verdade, descendo pela árvore aninhada
// (Root Stack → Onboarding/Auth/Driver/Passenger Stack → tela). `routes[i]`
// só tem `.state` quando aquela rota é, ela mesma, outro Navigator montado —
// paramos assim que a rota ativa for uma tela de verdade (sem sub-estado).
function findActiveState(state: AnyNavState | undefined): AnyNavState | undefined {
  if (!state) return undefined;
  const route = state.routes?.[state.index ?? 0];
  if (route && 'state' in route && route.state) {
    return findActiveState(route.state as AnyNavState);
  }
  return state;
}

// Só pra testes — nunca renderiza fora de __DEV__. Montado uma única vez,
// FORA de qualquer Navigator (ver AppNavigator.tsx), por isso usa a
// navigationRef imperativa em vez de useNavigation()/useNavigationState().
// Cobre toda tela existente e futura DENTRO de um mesmo Navigator
// automaticamente (uma tela nova só precisa ser adicionada ao
// Stack.Navigator normalmente). Mas o app troca de Navigator inteiro
// (Onboarding → Auth → Driver/Passenger) por CONDIÇÃO DE ESTADO em
// AppNavigator.tsx, não por uma lista — então, ao chegar no fim/começo de um
// Navigator, este componente também dispara a mesma transição de estado que
// a tela real dispararia (ex.: escolher um perfil, logar), pra atravessar
// pro próximo/anterior Navigator sem precisar completar um cadastro de
// verdade.
export default function GlobalDevNavBar() {
  const [, forceRender] = useState(0);
  const busyRef = useRef(false);

  const onboardingDone = useAppStore((s) => s.onboardingDone);
  const devHomeRole = useAppStore((s) => s.devHomeRole);
  const pendingRole = useAppStore((s) => s.pendingRole);
  const setOnboardingDone = useAppStore((s) => s.setOnboardingDone);
  const setPendingRole = useAppStore((s) => s.setPendingRole);
  const setDevHomeRole = useAppStore((s) => s.setDevHomeRole);

  useEffect(() => {
    if (!__DEV__) return;
    const unsub = navigationRef.addListener('state', () => {
      busyRef.current = false;
      forceRender((n) => n + 1);
    });
    return unsub;
  }, []);

  if (!__DEV__ || !navigationRef.isReady()) return null;

  const rootState = navigationRef.getRootState();
  const rootRouteName = rootState?.routes?.[rootState.index ?? 0]?.name;
  const active = findActiveState(rootState);
  if (!active || !active.routeNames) return null;

  const { routeNames } = active;
  // Posição da tela ATUAL na lista de telas declaradas — não `active.index`,
  // que é a posição no HISTÓRICO da pilha. Com rota inicial ≠ primeira
  // declarada (ex.: Auth começando na Selfie do cadastro), usar o índice do
  // histórico fazia o ▶ pular pra telas sem relação (MFA, troca de senha) e
  // abrir telas que exigem params sem eles (crash na confirmação do telefone).
  const currentName = active.routes?.[active.index ?? 0]?.name;
  const pos = currentName ? routeNames.indexOf(currentName) : -1;
  const canGoBackHere = navigationRef.canGoBack();
  const nextNameHere = pos >= 0 && pos < routeNames.length - 1 ? routeNames[pos + 1] : undefined;

  // Fronteiras entre Navigators (ver resolveScreen() em AppNavigator.tsx) —
  // sem isso, "próximo" no fim do Onboarding ou do Auth não tinha pra onde ir.
  const canCrossPrev = !canGoBackHere && rootRouteName !== Routes.ONBOARDING;
  const canCrossNext = !nextNameHere && rootRouteName !== Routes.DRIVER_ROOT && rootRouteName !== Routes.PASSENGER_ROOT;

  const canPrev = canGoBackHere || canCrossPrev;
  const canNext = !!nextNameHere || canCrossNext;

  const goPrev = () => {
    if (busyRef.current) return;
    if (canGoBackHere) {
      busyRef.current = true;
      navigationRef.goBack();
      return;
    }
    if (rootRouteName === Routes.AUTH) { setOnboardingDone(false); return; }
    if (rootRouteName === Routes.DRIVER_ROOT || rootRouteName === Routes.PASSENGER_ROOT) { setDevHomeRole(null); return; }
  };

  const goNext = () => {
    if (busyRef.current) return;
    if (nextNameHere) {
      busyRef.current = true;
      navegarNoApp(nextNameHere);
      return;
    }
    if (rootRouteName === Routes.ONBOARDING) {
      setPendingRole(pendingRole ?? 'driver');
      setOnboardingDone(true);
      return;
    }
    if (rootRouteName === Routes.AUTH) {
      setDevHomeRole(pendingRole === 'passenger' ? 'passenger' : 'driver');
      return;
    }
  };

  return (
    <SafeAreaView edges={['top']} style={styles.wrap} pointerEvents="box-none">
      <View style={styles.pill}>
        <TouchableOpacity
          style={[styles.btn, !canPrev && styles.btnDisabled]}
          onPress={goPrev}
          disabled={!canPrev}
          activeOpacity={0.7}
          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
        >
          <Text style={styles.btnText}>◀</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.btn, !canNext && styles.btnDisabled]}
          onPress={goNext}
          disabled={!canNext}
          activeOpacity={0.7}
          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
        >
          <Text style={styles.btnText}>▶</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', top: 0, right: 0 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FF6A00',
    borderRadius: 16,
    paddingHorizontal: 4,
    paddingVertical: 4,
    margin: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 6,
  },
  btn: {
    width: 26, height: 26, borderRadius: 13,
    alignItems: 'center', justifyContent: 'center',
  },
  btnDisabled: { opacity: 0.35 },
  btnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
});
