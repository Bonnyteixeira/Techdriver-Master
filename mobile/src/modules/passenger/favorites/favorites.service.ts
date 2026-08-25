import { api } from '@core/api/axios';
import { Endpoints } from '@core/api/endpoints';
import { PassengerFavoritePlaceDto, CreateFavoritePlaceInput, UpdateFavoritePlaceInput } from './favorites.types';

export const favoritesService = {
  async list(): Promise<PassengerFavoritePlaceDto[]> {
    const { data } = await api.get(Endpoints.PASSENGER_FAVORITE_PLACES);
    return data.data;
  },

  async create(input: CreateFavoritePlaceInput): Promise<PassengerFavoritePlaceDto> {
    const { data } = await api.post(Endpoints.PASSENGER_FAVORITE_PLACES, input);
    return data.data;
  },

  async update(id: string, input: UpdateFavoritePlaceInput): Promise<PassengerFavoritePlaceDto> {
    const { data } = await api.patch(Endpoints.PASSENGER_FAVORITE_PLACE_BY_ID(id), input);
    return data.data;
  },

  async remove(id: string): Promise<void> {
    await api.delete(Endpoints.PASSENGER_FAVORITE_PLACE_BY_ID(id));
  },

  // "Utilizado N vezes" / "Última utilização" — chama sempre que o
  // favorito é escolhido como destino (Favoritos ou sugestões de Solicitar
  // Corrida), nunca só ao visualizar. Best-effort: nunca deve bloquear a
  // navegação pra Solicitar Corrida se falhar.
  async registrarUso(id: string): Promise<void> {
    await api.patch(Endpoints.PASSENGER_FAVORITE_PLACE_USAR(id));
  },
};
