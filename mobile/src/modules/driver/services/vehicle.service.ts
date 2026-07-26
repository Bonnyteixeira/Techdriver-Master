import { api } from '@core/api/axios';

export const vehicleService = {
  getVehicle: () => api.get('/driver/vehicle'),
  updateVehicle: (data: Record<string, unknown>) => api.put('/driver/vehicle', data),
  uploadPhoto: (file: FormData) =>
    api.post('/driver/vehicle/photos', file, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),
  getVehicleDocuments: () => api.get('/driver/vehicle/documents'),
};
