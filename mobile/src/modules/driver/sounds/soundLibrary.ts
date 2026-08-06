// Biblioteca de sons de notificação (Card de Oferta de Corrida) — 10 opções
// reais e distintas, sintetizadas (sem asset de terceiros). O motorista
// escolhe em SoundGalleryScreen; a preferência persiste no aparelho
// (useDriverStore, AsyncStorage) e é lida por useNewOfferChime.
export interface NotificationSound {
  id: string;
  label: string;
  file: number; // resultado de require() — tipo do Metro pra assets
}

export const NOTIFICATION_SOUNDS: NotificationSound[] = [
  { id: 'sino-suave', label: 'Sino Suave', file: require('../../../assets/sounds/sino-suave.wav') },
  { id: 'marimba-alegre', label: 'Marimba Alegre', file: require('../../../assets/sounds/marimba-alegre.wav') },
  { id: 'ding-classico', label: 'Ding Clássico', file: require('../../../assets/sounds/ding-classico.wav') },
  { id: 'duplo-toque', label: 'Duplo Toque', file: require('../../../assets/sounds/duplo-toque.wav') },
  { id: 'xilofone', label: 'Xilofone', file: require('../../../assets/sounds/xilofone.wav') },
  { id: 'sino-grave', label: 'Sino Grave', file: require('../../../assets/sounds/sino-grave.wav') },
  { id: 'alerta-suave', label: 'Alerta Suave', file: require('../../../assets/sounds/alerta-suave.wav') },
  { id: 'cascata', label: 'Cascata', file: require('../../../assets/sounds/cascata.wav') },
  { id: 'pulso', label: 'Pulso', file: require('../../../assets/sounds/pulso.wav') },
  { id: 'toque-rapido', label: 'Toque Rápido', file: require('../../../assets/sounds/toque-rapido.wav') },
];

export const DEFAULT_SOUND_ID = NOTIFICATION_SOUNDS[0].id;

export function getSoundFile(id: string): number {
  return NOTIFICATION_SOUNDS.find((s) => s.id === id)?.file ?? NOTIFICATION_SOUNDS[0].file;
}
