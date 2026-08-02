import { api } from '@core/api/axios';
import { Endpoints } from '@core/api/endpoints';
import { FranchiseLocation } from './onboarding.types';

export const onboardingService = {
  async getFranchiseLocations(): Promise<FranchiseLocation[]> {
    const { data } = await api.get(Endpoints.PUBLIC_FRANCHISE_LOCATIONS);
    return data.data;
  },
};
