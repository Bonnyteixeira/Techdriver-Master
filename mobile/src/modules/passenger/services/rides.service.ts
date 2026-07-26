import { api } from '@core/api/axios';

export const ridesService = {
  requestRide: (data: Record<string, unknown>) => api.post('/rides/request', data),
  cancelRide: (rideId: string) => api.post(`/rides/${rideId}/cancel`),
  getRideHistory: () => api.get('/rides/history'),
  trackRide: (rideId: string) => api.get(`/rides/${rideId}/track`),
};
