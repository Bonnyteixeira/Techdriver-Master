import { useCallback } from 'react';
import { BackHandler } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useAppStore } from '@store/app.store';

// "Voltar" da 1ª etapa dos cadastros (passageiro e motorista). Essa etapa é
// a rota INICIAL do AuthNavigator, então `goBack()` não tinha pra onde ir
// ("GO_BACK was not handled") e quem tocou em "Sou Passageiro/Motorista" por
// engano ficava preso no cadastro, sem caminho pro login. Sem tela anterior
// na pilha, volta pra escolha de perfil (onde fica "Já tem uma conta?
// Entrar"). Cobre também o botão voltar do Android, que ali fechava o app.
export function useVoltarDoCadastro(): () => void {
  const navigation = useNavigation<any>();
  const voltarParaEscolhaDePerfil = useAppStore((s) => s.voltarParaEscolhaDePerfil);

  const voltar = useCallback(() => {
    if (navigation.canGoBack()) navigation.goBack();
    else voltarParaEscolhaDePerfil();
  }, [navigation, voltarParaEscolhaDePerfil]);

  useFocusEffect(useCallback(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (navigation.canGoBack()) return false; // comportamento padrão
      voltarParaEscolhaDePerfil();
      return true;
    });
    return () => sub.remove();
  }, [navigation, voltarParaEscolhaDePerfil]));

  return voltar;
}
