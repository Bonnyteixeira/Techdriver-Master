import { useEffect, useRef } from 'react';
import { useAuth } from '@core/auth/AuthContext';
import { useDriverStore } from '../store/driver.store';
import { VibrationMode, VIBRATION_MODES } from './vibration';

function isVibrationMode(value: unknown): value is VibrationMode {
  return typeof value === 'string' && (VIBRATION_MODES as string[]).includes(value);
}

// BR-SOUND-006: ao logar (ou abrir o app num aparelho novo), se as
// preferências salvas no servidor divergirem do que está no AsyncStorage
// local, o servidor prevalece — mesmo padrão de useAuth().user.preferredTheme
// em ThemeProvider / preferredLanguage em LanguageContext. Chamado uma vez
// em DriverNavigator (só monta pra motorista autenticado). Roda só na
// primeira vez que `user` fica disponível nesta sessão — depois disso quem
// manda é a escolha local do motorista (SomNotificacaoScreen já grava local
// + backend a cada troca, não precisa "puxar" de novo).
export function useSyncNotificationPreferences() {
  const { user } = useAuth();
  const soundId = useDriverStore((s) => s.notificationSoundId);
  const volume = useDriverStore((s) => s.notificationVolume);
  const vibrationMode = useDriverStore((s) => s.vibrationMode);
  const setNotificationSoundId = useDriverStore((s) => s.setNotificationSoundId);
  const setNotificationVolume = useDriverStore((s) => s.setNotificationVolume);
  const setVibrationMode = useDriverStore((s) => s.setVibrationMode);
  const synced = useRef(false);

  useEffect(() => {
    if (!user || synced.current) return;
    synced.current = true;

    if (user.notificationSoundId && user.notificationSoundId !== soundId) {
      setNotificationSoundId(user.notificationSoundId);
    }
    if (typeof user.notificationVolume === 'number' && user.notificationVolume !== volume) {
      setNotificationVolume(user.notificationVolume);
    }
    if (isVibrationMode(user.vibrationMode) && user.vibrationMode !== vibrationMode) {
      setVibrationMode(user.vibrationMode);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);
}
