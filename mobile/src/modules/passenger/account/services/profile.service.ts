import { api } from '@core/api/axios';
import { Endpoints } from '@core/api/endpoints';

export interface PassengerProfile {
  id: string;
  name: string;
  cpf: string | null;
  birthDate: string | null;
  phone: string | null;
  email: string;
  zipCode: string | null;
  address: string | null;
  addressNumber: string | null;
  addressComplement: string | null;
  neighborhood: string | null;
  city: string | null;
  state: string | null;
  profilePhotoUrl: string | null;
  photoUpdatedAt: string | null;
  status: 'ATIVO' | 'INATIVO' | 'BLOQUEADO' | 'PENDENTE';
  rating: number;
  totalRides: number;
  createdAt: string;
}

export interface PassengerStats {
  totalRides: number;
  kmPercorridos: number;
  cidade: string | null;
  memberSince: string;
  rating: number;
  ratingsCount: number;
}

export interface UpdateProfilePayload {
  name?: string;
  zipCode?: string;
  address?: string;
  addressNumber?: string;
  addressComplement?: string;
  neighborhood?: string;
  city?: string;
  state?: string;
}

// "Meu Perfil" — app passageiro (ver backend/src/passageiros/passenger-profile.controller.ts).
// Telefone/e-mail NUNCA passam por updateProfile — exigem o fluxo de OTP
// abaixo (BR-PERFIL-004/005), sem infraestrutura de SMS na plataforma: o
// código vai por e-mail (ao e-mail já cadastrado pra trocar telefone, ao
// e-mail novo pra confirmar posse na troca de e-mail).
export const profileService = {
  async getProfile(): Promise<PassengerProfile> {
    const { data } = await api.get(Endpoints.PASSENGER_ME_PROFILE);
    return data.data;
  },

  async updateProfile(payload: UpdateProfilePayload): Promise<PassengerProfile> {
    const { data } = await api.patch(Endpoints.PASSENGER_ME_PROFILE, payload);
    return data.data;
  },

  async updatePhoto(photoBase64: string): Promise<{ profilePhotoUrl: string; photoUpdatedAt: string }> {
    const { data } = await api.post(Endpoints.PASSENGER_ME_PROFILE_PHOTO, { photoBase64 });
    return data.data;
  },

  async deletePhoto(): Promise<void> {
    await api.delete(Endpoints.PASSENGER_ME_PROFILE_PHOTO);
  },

  async getStats(): Promise<PassengerStats> {
    const { data } = await api.get(Endpoints.PASSENGER_ME_STATS);
    return data.data;
  },

  async requestPhoneOtp(newPhone: string): Promise<{ sentTo: string }> {
    const { data } = await api.post(Endpoints.PASSENGER_ME_PHONE_REQUEST_OTP, { newPhone });
    return data.data;
  },

  async confirmPhoneOtp(code: string): Promise<PassengerProfile> {
    const { data } = await api.post(Endpoints.PASSENGER_ME_PHONE_CONFIRM_OTP, { code });
    return data.data;
  },

  async requestEmailOtp(newEmail: string): Promise<{ sentTo: string }> {
    const { data } = await api.post(Endpoints.PASSENGER_ME_EMAIL_REQUEST_OTP, { newEmail });
    return data.data;
  },

  async confirmEmailOtp(code: string): Promise<PassengerProfile> {
    const { data } = await api.post(Endpoints.PASSENGER_ME_EMAIL_CONFIRM_OTP, { code });
    return data.data;
  },

  async requestDataExport(): Promise<void> {
    await api.post(Endpoints.PASSENGER_ME_LGPD_DATA_REQUEST);
  },
};
