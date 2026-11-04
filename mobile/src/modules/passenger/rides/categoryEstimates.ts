import { RideBatchEstimateItemDto, RideEstimateDto } from '../types/rideRequest.types';

// P2-08 — resultado de POST /corridas/estimar/lote indexado por categoria,
// para a lista de categorias da tela de corrida (uma chamada só, em vez de um
// /estimar por categoria).
export function estimativasPorCategoria(itens: RideBatchEstimateItemDto[]): Record<string, RideEstimateDto> {
  const mapa: Record<string, RideEstimateDto> = {};
  for (const it of itens) if (it.estimativa) mapa[it.categoriaId] = it.estimativa;
  return mapa;
}
