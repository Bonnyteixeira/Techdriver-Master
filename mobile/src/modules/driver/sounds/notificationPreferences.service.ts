import { api } from '@core/api/axios';
import { Endpoints } from '@core/api/endpoints';
import { VibrationMode } from './vibration';
import { RepeatMode } from './repeat';

export interface NotificationPreferencesPayload {
  notificationSoundId: string;
  notificationVolume: number;
  vibrationMode: VibrationMode;
  newRideSoundId: string;
  notificationRepeatMode: RepeatMode;
}

// Espelha theme.service.ts / language.service.ts — mesmo padrão de
// self-service PATCH, aqui pra Central de Som de Notificação (BR-SOUND-004).
export const notificationPreferencesService = {
  async updateMyPreferences(payload: NotificationPreferencesPayload): Promise<void> {
    await api.patch(Endpoints.USER_NOTIFICATION_PREFERENCES, payload);
  },
};
