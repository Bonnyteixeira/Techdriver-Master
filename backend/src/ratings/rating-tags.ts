import { RatingTarget } from './entities/rating.entity';

// F7-03 / RN-066 — tags da avaliação. Catálogo fechado por alvo: o app mostra
// estes códigos como chips (rótulos em mobile/src/modules/shared/ratings/
// ratingTags.ts) e o servidor recusa qualquer código fora daqui — texto livre
// já tem o campo `comment`.
export const RATING_TAGS: Record<RatingTarget, readonly string[]> = {
  // Passageiro avaliando o motorista.
  [RatingTarget.DRIVER]: [
    'DIRECAO_SEGURA', 'CARRO_LIMPO', 'PONTUAL', 'EDUCADO', 'BOA_ROTA',
    'DIRECAO_PERIGOSA', 'CARRO_SUJO', 'ATRASOU', 'ROTA_RUIM', 'MAU_ATENDIMENTO',
  ],
  // Motorista avaliando o passageiro.
  [RatingTarget.PASSENGER]: [
    'EDUCADO', 'PONTUAL', 'RESPEITOSO',
    'ATRASOU', 'DESRESPEITOSO', 'SUJOU_VEICULO',
  ],
};

export const RATING_TAGS_MAX = 5;

/** Valida e normaliza (sem repetição, na ordem enviada). Devolve os códigos inválidos para a mensagem de erro. */
export function normalizarTags(target: RatingTarget, tags: string[] | undefined): { tags: string[]; invalidas: string[] } {
  const permitidas = new Set(RATING_TAGS[target]);
  const unicas = [...new Set((tags ?? []).map((t) => String(t).trim().toUpperCase()).filter(Boolean))];
  return { tags: unicas.filter((t) => permitidas.has(t)), invalidas: unicas.filter((t) => !permitidas.has(t)) };
}
