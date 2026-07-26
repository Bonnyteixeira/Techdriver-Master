import { api } from '@core/api/axios';
import { Endpoints } from '@core/api/endpoints';
import { Country, State, City } from './onboarding.types';

export const onboardingService = {
  async getCountries(): Promise<Country[]> {
    const { data } = await api.get(Endpoints.COUNTRIES);
    return data.data;
  },

  async getStates(countryId: string): Promise<State[]> {
    const { data } = await api.get(Endpoints.STATES(countryId));
    return data.data;
  },

  async getCities(stateId: string): Promise<City[]> {
    const { data } = await api.get(Endpoints.CITIES(stateId));
    return data.data;
  },

  async detectFranchise(lat: number, lng: number) {
    const { data } = await api.get(Endpoints.FRANCHISE_DETECT, { params: { lat, lng } });
    return data.data;
  },
};
