import { api } from '@core/api/axios';
import { Endpoints } from '@core/api/endpoints';

export type MotoristaOnlineStatus = 'ONLINE' | 'OFFLINE' | 'BUSY';

export const driverService = {
  // POST /motoristas/:id/status — persiste o status real e (no backend)
  // abre/fecha a sessão que alimenta o card "Tempo Online" do Histórico.
  async setOnlineStatus(motoristaId: string, status: MotoristaOnlineStatus): Promise<void> {
    await api.post(Endpoints.MOTORISTA_STATUS(motoristaId), { status });
  },

  async acceptRide(rideId: string): Promise<void> {
    await api.post(Endpoints.RIDE_ACCEPT(rideId));
  },

  async startRide(rideId: string): Promise<void> {
    await api.post(Endpoints.RIDE_START(rideId));
  },

  async completeRide(rideId: string): Promise<void> {
    await api.post(Endpoints.RIDE_COMPLETE(rideId));
  },

  async getChargingModel() {
    const { data } = await api.get(Endpoints.DRIVER_CHARGING_MODEL);
    return data.data;
  },

  async getDocumentStatus() {
    const { data } = await api.get(Endpoints.DRIVER_DOCUMENTS);
    return data.data;
  },

  async uploadDocument(documentTypeId: string, fileUri: string): Promise<void> {
    const formData = new FormData();
    formData.append('documentTypeId', documentTypeId);
    formData.append('file', { uri: fileUri, name: 'document.jpg', type: 'image/jpeg' } as any);
    await api.post(Endpoints.DRIVER_DOCUMENTS, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },

  async getProfile() {
    const { data } = await api.get('/driver/profile');
    return data.data;
  },

  async updateProfile(payload: Record<string, unknown>) {
    const { data } = await api.put('/driver/profile', payload);
    return data.data;
  },

  async deleteAccount(): Promise<void> {
    await api.delete('/driver/account');
  },
};
