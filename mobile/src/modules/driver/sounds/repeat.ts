// Repetição do alerta de Nova Corrida (BR-SOUND-010) — espelha vibration.ts
// (mesmo padrão de union type + array de opções + labels). 'until_interaction'
// nunca é de fato infinito: useNewOfferChime.ts arma um timeout de segurança
// (SAFETY_TIMEOUT_MS) que sempre para o som, mesmo sem interação nenhuma.
export type RepeatMode = 'once' | 'twice' | 'thrice' | 'until_interaction';

export const REPEAT_MODES: RepeatMode[] = ['once', 'twice', 'thrice', 'until_interaction'];

export const DEFAULT_REPEAT_MODE: RepeatMode = 'twice';

export const REPEAT_LABELS: Record<RepeatMode, string> = {
  once: '1 vez',
  twice: '2 vezes',
  thrice: '3 vezes',
  until_interaction: 'Até interação',
};

export const REPEAT_COUNT: Record<RepeatMode, number> = {
  once: 1,
  twice: 2,
  thrice: 3,
  until_interaction: Infinity,
};

// Nunca deixa o som tocando indefinidamente mesmo em 'until_interaction'
// (BR-SOUND-010) — ver useNewOfferChime.ts.
export const SAFETY_TIMEOUT_MS = 60000;
