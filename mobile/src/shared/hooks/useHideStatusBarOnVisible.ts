import { useEffect } from 'react';
import { setStatusBarHidden } from 'expo-status-bar';

// RN <Modal> (react-native puro, usado por vários bottom sheets/pickers do
// app) abre numa Window nativa própria no Android, que não herda o "barra de
// status oculta" da Activity principal — a barra do sistema (wifi/bateria/
// relógio) reaparecia especificamente em telas com algum desses modais
// aberto, mesmo com o hide já aplicado no resto do app (App.tsx/
// AppNavigator). Reafirma toda vez que `visible` muda (abre E fecha).
export function useHideStatusBarOnVisible(visible: boolean) {
  useEffect(() => {
    try {
      setStatusBarHidden(true, 'none');
    } catch {
      // módulo pode não estar pronto ainda — sem problema, outras camadas
      // (App.tsx no boot/resume, AppNavigator na troca de tela) reafirmam.
    }
  }, [visible]);
}
