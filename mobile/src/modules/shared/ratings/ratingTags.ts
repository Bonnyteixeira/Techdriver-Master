// F7-03 / RN-066 — rótulos das tags de avaliação. Os códigos são o catálogo
// fechado do servidor (backend/src/ratings/rating-tags.ts): o servidor recusa
// qualquer código fora dali, então esta lista só pode ter códigos de lá.
export type AlvoAvaliacao = 'DRIVER' | 'PASSENGER';

export interface RatingTag { codigo: string; rotulo: string; positiva: boolean }

export const RATING_TAGS: Record<AlvoAvaliacao, RatingTag[]> = {
  // Passageiro avaliando o motorista.
  DRIVER: [
    { codigo: 'DIRECAO_SEGURA', rotulo: 'Direção segura', positiva: true },
    { codigo: 'CARRO_LIMPO', rotulo: 'Carro limpo', positiva: true },
    { codigo: 'PONTUAL', rotulo: 'Pontual', positiva: true },
    { codigo: 'EDUCADO', rotulo: 'Educado', positiva: true },
    { codigo: 'BOA_ROTA', rotulo: 'Boa rota', positiva: true },
    { codigo: 'DIRECAO_PERIGOSA', rotulo: 'Direção perigosa', positiva: false },
    { codigo: 'CARRO_SUJO', rotulo: 'Carro sujo', positiva: false },
    { codigo: 'ATRASOU', rotulo: 'Atrasou', positiva: false },
    { codigo: 'ROTA_RUIM', rotulo: 'Rota ruim', positiva: false },
    { codigo: 'MAU_ATENDIMENTO', rotulo: 'Mau atendimento', positiva: false },
  ],
  // Motorista avaliando o passageiro.
  PASSENGER: [
    { codigo: 'EDUCADO', rotulo: 'Educado', positiva: true },
    { codigo: 'PONTUAL', rotulo: 'Pontual', positiva: true },
    { codigo: 'RESPEITOSO', rotulo: 'Respeitoso', positiva: true },
    { codigo: 'ATRASOU', rotulo: 'Atrasou', positiva: false },
    { codigo: 'DESRESPEITOSO', rotulo: 'Desrespeitoso', positiva: false },
    { codigo: 'SUJOU_VEICULO', rotulo: 'Sujou o veículo', positiva: false },
  ],
};

export const RATING_TAGS_MAX = 5;

/** Tags sugeridas para a nota: 4–5 estrelas mostram os elogios, 1–3 as reclamações. */
export function tagsParaNota(alvo: AlvoAvaliacao, nota: number): RatingTag[] {
  const positiva = nota >= 4;
  return RATING_TAGS[alvo].filter((t) => t.positiva === positiva);
}

/** Liga/desliga uma tag respeitando o limite do servidor. */
export function alternarTag(selecionadas: string[], codigo: string): string[] {
  if (selecionadas.includes(codigo)) return selecionadas.filter((c) => c !== codigo);
  if (selecionadas.length >= RATING_TAGS_MAX) return selecionadas;
  return [...selecionadas, codigo];
}

/** Ao trocar de nota (elogio ↔ reclamação) descarta as tags que não pertencem mais à faixa. */
export function filtrarTagsDaNota(alvo: AlvoAvaliacao, nota: number, selecionadas: string[]): string[] {
  const validas = new Set(tagsParaNota(alvo, nota).map((t) => t.codigo));
  return selecionadas.filter((c) => validas.has(c));
}
