// Biblioteca de sons de notificação (Central de Som de Notificação) — 10
// opções reais e distintas, sintetizadas (sem asset de terceiros). Segunda
// leva (mais fortes/perceptíveis — ver mobile/scripts/generate-notification-
// sounds.js): a primeira leva de sons foi trocada por completo depois do
// motorista testar em produção e reportar que ficaram fracos demais. O
// motorista escolhe (e ouve antes de escolher) em SomNotificacaoScreen; a
// preferência geral persiste no aparelho (useDriverStore, AsyncStorage) +
// backend (users.notification_sound_id). O som de Nova Corrida (BR-SOUND-003)
// é independente — mesmo catálogo, campo separado (newRideSoundId).
//
// `id`/`file` são o identificador técnico estável — batem com os arquivos
// reais em assets/sounds/<id>.wav, com o recurso nativo Android em
// android/app/src/main/res/raw/<id>.wav (canal de notificação, ver
// usePushNotifications.ts) e com o enum validado no backend
// (NOTIFICATION_SOUND_IDS). `label`/`description` são a identidade premium
// da marca (BR-SOUND-010: crescer a lista é só acrescentar uma entrada aqui
// + o asset .wav correspondente — a tela não muda uma linha).
export interface NotificationSound {
  id: string;
  label: string;
  description: string;
  file: number; // resultado de require() — tipo do Metro pra assets
}

export const NOTIFICATION_SOUNDS: NotificationSound[] = [
  { id: 'classic_ring', label: 'Classic Ring', description: 'Toque clássico de telefone, forte e fácil de reconhecer.', file: require('../../../../assets/sounds/classic_ring.wav') },
  { id: 'digital_ring', label: 'Digital Ring', description: 'Toque eletrônico moderno, pulsos digitais bem perceptíveis.', file: require('../../../../assets/sounds/digital_ring.wav') },
  { id: 'modern_bell', label: 'Modern Bell', description: 'Campainha digital moderna, elegante e de ataque forte.', file: require('../../../../assets/sounds/modern_bell.wav') },
  { id: 'crystal', label: 'Crystal', description: 'Tom cristalino e agudo, ótima percepção em ambientes urbanos.', file: require('../../../../assets/sounds/crystal.wav') },
  { id: 'pulse_ring', label: 'Pulse Ring', description: 'Padrão de pulsos curtos, extremamente fácil de perceber.', file: require('../../../../assets/sounds/pulse_ring.wav') },
  { id: 'dynamic_tone', label: 'Dynamic Tone', description: 'Duas frequências alternadas, identidade sonora própria.', file: require('../../../../assets/sounds/dynamic_tone.wav') },
  { id: 'premium_bell', label: 'Premium Bell', description: 'Toque elegante e sofisticado, sem ser agressivo.', file: require('../../../../assets/sounds/premium_bell.wav') },
  { id: 'smart_alert', label: 'Smart Alert', description: 'Estética de notificação premium, curto e moderno.', file: require('../../../../assets/sounds/smart_alert.wav') },
  { id: 'classic_digital', label: 'Classic Digital', description: 'Mistura de toque clássico com elemento digital.', file: require('../../../../assets/sounds/classic_digital.wav') },
  { id: 'priority_ring', label: 'Priority Ring', description: 'O toque mais chamativo da galeria — ataque rápido e alta percepção.', file: require('../../../../assets/sounds/priority_ring.wav') },
];

export const DEFAULT_SOUND_ID = 'classic_ring';

// BR-SOUND-003/008 — som recomendado para Nova Corrida (badge na galeria e
// default de newRideSoundId, tanto local quanto no backend).
export const RECOMMENDED_FOR_RIDE_ID = 'priority_ring';

export function getSoundFile(id: string): number {
  return NOTIFICATION_SOUNDS.find((s) => s.id === id)?.file ?? NOTIFICATION_SOUNDS[0].file;
}

export function getSoundEntry(id: string): NotificationSound {
  return NOTIFICATION_SOUNDS.find((s) => s.id === id) ?? NOTIFICATION_SOUNDS[0];
}
