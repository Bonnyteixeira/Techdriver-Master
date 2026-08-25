// Tela Favoritos — espelha backend/src/passenger-favorites (self-service
// sobre PassengerFavoritePlace), mesma fonte já usada pelas sugestões de
// Solicitar Corrida (ride-request.service.ts) — nunca um serviço paralelo.

export type FavoritePlaceTipo = 'CASA' | 'TRABALHO' | 'OUTRO';

// Só relevante quando tipo='OUTRO' — CASA/TRABALHO já são a própria
// categoria (ver comentário no backend, passenger-favorite-place.entity.ts).
export type FavoriteCategoria = 'FAMILIA' | 'LAZER' | 'COMPRAS' | 'SAUDE' | 'OUTROS';

export interface PassengerFavoritePlaceDto {
  id: string;
  tipo: FavoritePlaceTipo;
  label: string;
  address: string;
  lat: number;
  lng: number;
  categoria: FavoriteCategoria | null;
  observacoes: string | null;
  usageCount: number;
  lastUsedAt: string | null;
  createdAt: string;
}

export interface CreateFavoritePlaceInput {
  tipo: FavoritePlaceTipo;
  label?: string;
  address: string;
  lat: number;
  lng: number;
  categoria?: FavoriteCategoria;
  observacoes?: string;
}

export type UpdateFavoritePlaceInput = Partial<Omit<CreateFavoritePlaceInput, 'tipo'>>;
