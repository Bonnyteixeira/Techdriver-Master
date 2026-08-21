// Biblioteca de sons de notificação (Central de Som de Notificação) — 10
// opções reais e distintas, sintetizadas (sem asset de terceiros). O
// motorista escolhe (e ouve antes de escolher) em SomNotificacaoScreen; a
// preferência persiste no aparelho (useDriverStore, AsyncStorage) + backend
// (users.notification_sound_id) e é lida por useNewOfferChime.
//
// `id`/`file` são o identificador técnico estável (batem com os arquivos
// reais em assets/sounds/ e com o enum validado no backend
// — NOTIFICATION_SOUND_IDS). `label`/`description` são a identidade premium
// da marca (BR-SOUND-010: crescer a lista é só acrescentar uma entrada aqui
// + o asset .wav correspondente — a tela não muda uma linha).
export interface NotificationSound {
  id: string;
  label: string;
  description: string;
  file: number; // resultado de require() — tipo do Metro pra assets
}

export const NOTIFICATION_SOUNDS: NotificationSound[] = [
  { id: 'sino-suave', label: 'TechDriver Pulse', description: 'Som moderno, curto e de alto impacto.', file: require('../../../assets/sounds/sino-suave.wav') },
  { id: 'marimba-alegre', label: 'Urban Alert', description: 'Tom urbano e chamativo.', file: require('../../../assets/sounds/marimba-alegre.wav') },
  { id: 'ding-classico', label: 'Driver Priority', description: 'Notificação forte, de rápida identificação.', file: require('../../../assets/sounds/ding-classico.wav') },
  { id: 'duplo-toque', label: 'Turbo Call', description: 'Som agressivo, de alta percepção.', file: require('../../../assets/sounds/duplo-toque.wav') },
  { id: 'xilofone', label: 'Smart Ride', description: 'Tecnológico e moderno.', file: require('../../../assets/sounds/xilofone.wav') },
  { id: 'sino-grave', label: 'Executive Alert', description: 'Corporativo e premium.', file: require('../../../assets/sounds/sino-grave.wav') },
  { id: 'alerta-suave', label: 'Night Shift', description: 'Ideal para operação noturna.', file: require('../../../assets/sounds/alerta-suave.wav') },
  { id: 'cascata', label: 'City Runner', description: 'Alerta dinâmico.', file: require('../../../assets/sounds/cascata.wav') },
  { id: 'pulso', label: 'Instant Match', description: 'Resposta rápida.', file: require('../../../assets/sounds/pulso.wav') },
  { id: 'toque-rapido', label: 'Golden Driver', description: 'Som premium e exclusivo.', file: require('../../../assets/sounds/toque-rapido.wav') },
];

export const DEFAULT_SOUND_ID = NOTIFICATION_SOUNDS[0].id;

export function getSoundFile(id: string): number {
  return NOTIFICATION_SOUNDS.find((s) => s.id === id)?.file ?? NOTIFICATION_SOUNDS[0].file;
}

export function getSoundEntry(id: string): NotificationSound {
  return NOTIFICATION_SOUNDS.find((s) => s.id === id) ?? NOTIFICATION_SOUNDS[0];
}
