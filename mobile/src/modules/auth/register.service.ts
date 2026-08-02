import { api } from '@core/api/axios';
import { Endpoints } from '@core/api/endpoints';
import { RegisterPassengerForm } from './auth.schema';

// O registro de motorista tem service próprio — ver
// mobile/src/modules/driver-registration/services/driverRegistration.service.ts.
export const registerService = {
  async registerPassenger(form: RegisterPassengerForm) {
    const formData = new FormData();
    Object.entries(form).forEach(([key, value]) => {
      if (key === 'selfieUri') {
        formData.append('selfie', {
          uri: value as string,
          name: 'selfie.jpg',
          type: 'image/jpeg',
        } as any);
      } else {
        formData.append(key, String(value));
      }
    });
    const { data } = await api.post(Endpoints.PASSENGER_REGISTER, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return data.data;
  },
};
