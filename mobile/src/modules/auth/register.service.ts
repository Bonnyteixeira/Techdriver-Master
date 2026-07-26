import { api } from '@core/api/axios';
import { Endpoints } from '@core/api/endpoints';
import { RegisterPassengerForm, DriverRegisterForm } from './auth.schema';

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

  async registerDriver(form: Omit<DriverRegisterForm, 'contractAccepted'>) {
    const formData = new FormData();
    Object.entries(form).forEach(([key, value]) => {
      if (key === 'selfieUri') {
        formData.append('selfie', {
          uri: value as string,
          name: 'selfie.jpg',
          type: 'image/jpeg',
        } as any);
      } else if (key === 'documents') {
        const docs = value as Record<string, string>;
        Object.entries(docs).forEach(([docType, uri]) => {
          formData.append(`documents[${docType}]`, {
            uri,
            name: `${docType}.jpg`,
            type: 'image/jpeg',
          } as any);
        });
      } else {
        formData.append(key, String(value));
      }
    });
    const { data } = await api.post(Endpoints.DRIVER_REGISTER, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return data.data;
  },
};
