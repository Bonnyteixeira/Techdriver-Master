import { createNavigationContainerRef } from '@react-navigation/native';
import { Routes } from './routes';

// Ref imperativa da árvore de navegação inteira — necessária porque
// GlobalDevNavBar é montado FORA de qualquer Navigator (direto dentro do
// NavigationContainer, ver AppNavigator.tsx), então useNavigation()/
// useNavigationState() não têm contexto de nenhum Navigator específico pra
// resolver. Com a ref, dá pra ler o estado da árvore inteira e navegar pra
// qualquer nome de rota registrado, de qualquer lugar — via navegarNoApp().
export const navigationRef = createNavigationContainerRef();

// Raízes que hospedam um navegador aninhado com as telas da sessão.
const RAIZES_ANINHADAS: readonly string[] = [Routes.DRIVER_ROOT, Routes.PASSENGER_ROOT];

export type AcaoNavegacao = { nome: string; params?: object };

/**
 * Decide a ação de navegação a partir do nome da raiz ativa (pura, testável).
 *
 * React Navigation 7: `navigate('TelaAninhada')` disparado na RAIZ não desce
 * mais aos navegadores filhos (só com o `navigationInChildEnabled`, deprecado).
 * A raiz do app só conhece Onboarding/Auth/DriverRoot/PassengerRoot (e os
 * gates de boot), então `navigationRef.navigate(Routes.DRIVER_RIDE_ACTIVE)`
 * era descartado em silêncio: o motorista aceitava a oferta e a tela da
 * corrida não abria; a retomada e o toque no push também não levavam a lugar
 * nenhum. A API oficial é navegar até a raiz aninhada passando a tela filha.
 */
export function acaoNavegacao(raizAtiva: string | undefined, rota: string, params?: object): AcaoNavegacao {
  if (raizAtiva && RAIZES_ANINHADAS.includes(raizAtiva) && rota !== raizAtiva) {
    return { nome: raizAtiva, params: { screen: rota, ...(params ? { params } : {}) } };
  }
  return { nome: rota, params };
}

/**
 * Navega de fora de qualquer Navigator (overlay, push, retomada) para uma tela
 * da sessão ativa. Devolve false quando a árvore ainda não montou.
 */
export function navegarNoApp(rota: string, params?: object): boolean {
  if (!navigationRef.isReady()) return false;
  const estado = navigationRef.getRootState();
  const raizAtiva = estado?.routes?.[estado.index ?? 0]?.name;
  const { nome, params: p } = acaoNavegacao(raizAtiva, rota, params);
  (navigationRef.navigate as (n: string, p?: object) => void)(nome, p);
  return true;
}
