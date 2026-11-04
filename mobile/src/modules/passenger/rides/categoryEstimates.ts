import { RideBatchEstimateItemDto, RideEstimateDto } from '../types/rideRequest.types';

// P2-08 — resultado de POST /corridas/estimar/lote indexado por categoria,
// para a lista de categorias da tela de corrida (uma chamada só, em vez de um
// /estimar por categoria).
export function estimativasPorCategoria(itens: RideBatchEstimateItemDto[]): Record<string, RideEstimateDto> {
  const mapa: Record<string, RideEstimateDto> = {};
  for (const it of itens) if (it.estimativa) mapa[it.categoriaId] = it.estimativa;
  return mapa;
}

// F2-08 — antes a falha da estimativa de uma categoria era engolida
// (`.catch(() => null)`) e o card só mostrava a descrição, sem dizer que a
// categoria não atende aquele trajeto. Agora o motivo do servidor vai para o card.
export function indisponiveisPorCategoria(itens: RideBatchEstimateItemDto[]): Record<string, string> {
  const mapa: Record<string, string> = {};
  for (const it of itens) if (!it.estimativa && it.erro) mapa[it.categoriaId] = it.erro.mensagem || 'Indisponível para este trajeto';
  return mapa;
}

export const MENSAGEM_FALHA_CATEGORIAS = 'Não foi possível carregar as categorias. Verifique a conexão e tente novamente.';
