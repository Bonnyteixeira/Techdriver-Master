import { createNavigationContainerRef } from '@react-navigation/native';

// Ref imperativa da árvore de navegação inteira — necessária porque
// GlobalDevNavBar é montado FORA de qualquer Navigator (direto dentro do
// NavigationContainer, ver AppNavigator.tsx), então useNavigation()/
// useNavigationState() não têm contexto de nenhum Navigator específico pra
// resolver. Com a ref, dá pra ler o estado da árvore inteira e navegar pra
// qualquer nome de rota registrado, de qualquer lugar.
export const navigationRef = createNavigationContainerRef();
