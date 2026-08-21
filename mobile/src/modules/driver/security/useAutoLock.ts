import { useEffect, useRef } from 'react';
import { AppState, AppStateStatus } from 'react-native';
import { useAuth } from '@core/auth/AuthContext';
import { secureStorage } from '@core/storage/secureStore';

// Bloqueio Automático (Central de Segurança) — mede quanto tempo o app ficou
// em background; ao voltar, se passou do limite configurado, exige
// reautenticação. Reaproveita o portão biométrico já existente
// (AuthContext.lockApp → biometricUnlocked=false → AppNavigator mostra
// BiometricGateScreen de novo) quando a biometria está ativa; sem biometria
// ativa não existe outra forma de "recapturar" a sessão sem senha, então
// cai em logout() completo (login tradicional) — mesmo texto da regra:
// "solicitar biometria ou senha".
export function useAutoLock() {
  const { biometricEnabled, biometricUnlocked, lockApp, logout } = useAuth();
  const backgroundedAt = useRef<number | null>(null);
  const appState = useRef<AppStateStatus>(AppState.currentState);

  useEffect(() => {
    const sub = AppState.addEventListener('change', async (next) => {
      const prev = appState.current;
      appState.current = next;

      if (prev === 'active' && next.match(/inactive|background/)) {
        backgroundedAt.current = Date.now();
        return;
      }

      if (prev !== 'active' && next === 'active' && backgroundedAt.current) {
        const elapsedMs = Date.now() - backgroundedAt.current;
        backgroundedAt.current = null;

        const minutes = await secureStorage.getAutoLockMinutes().catch(() => 0);
        if (minutes <= 0) return;
        if (elapsedMs < minutes * 60_000) return;

        if (biometricEnabled) {
          if (biometricUnlocked) lockApp();
        } else {
          logout();
        }
      }
    });

    return () => sub.remove();
  }, [biometricEnabled, biometricUnlocked, lockApp, logout]);
}
