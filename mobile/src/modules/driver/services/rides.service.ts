import { api } from '@core/api/axios';

export const driverRidesService = {
  acceptRide: (rideId: string) => api.post(`/rides/${rideId}/accept`),
  rejectRide: (rideId: string) => api.post(`/rides/${rideId}/reject`),
  startRide: (rideId: string) => api.post(`/rides/${rideId}/start`),
  finishRide: (rideId: string) => api.post(`/rides/${rideId}/finish`),
  getRideHistory: () => api.get('/driver/rides/history'),
};
