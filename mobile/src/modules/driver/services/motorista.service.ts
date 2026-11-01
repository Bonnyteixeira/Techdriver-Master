import { api } from '@core/api/axios';
import { Endpoints } from '@core/api/endpoints';

export type MotoristaStatus =
  | 'PENDENTE' | 'EM_ANALISE' | 'DOCUMENTACAO_PENDENTE' | 'AGUARDANDO_CORRECAO'
  | 'ATIVO' | 'REPROVADO' | 'SUSPENSO' | 'BLOQUEADO' | 'INATIVO';

export interface MotoristaMeDto {
  id: string;
  tenantId: string;
  name: string;
  status: MotoristaStatus;
  // P0-16 — estado online real no servidor (fonte do toggle da Home).
  onlineStatus?: 'ONLINE' | 'OFFLINE' | 'BUSY';
  // Selfie enviada pelo próprio motorista no autocadastro (data URI base64,
  // gravada em motoristas.profile_photo_url) — é a foto do avatar do menu.
  profilePhotoUrl: string | null;
}

export type Sexo = 'MASCULINO' | 'FEMININO' | 'PREFIRO_NAO_INFORMAR';

export interface DriverProfile {
  id: string;
  name: string;
  cpf: string;
  birthDate: string | null;
  sexo: Sexo | null;
  estadoCivil: string | null;
  nacionalidade: string | null;
  phone: string | null;
  phoneSecondary: string | null;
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
  categoriasAtivas: string[];
  modalidade: string | null;
  status: MotoristaStatus;
  rating: number;
  totalRides: number;
  createdAt: string;
}

export interface UpdateDriverProfilePayload {
  name?: string;
  phoneSecondary?: string;
  sexo?: Sexo;
  estadoCivil?: string;
  nacionalidade?: string;
  zipCode?: string;
  address?: string;
  addressNumber?: string;
  addressComplement?: string;
  neighborhood?: string;
  city?: string;
  state?: string;
}

// Perfil mínimo do próprio motorista logado — só o suficiente pro Home
// montar POST /tracking/location ({driverId, tenantId}) sozinho, enquanto
// só "Online" aguardando corrida (antes disso, o app só descobria essas
// duas informações de carona em telas que já dependiam de uma corrida
// existir, e por isso nunca reportava GPS enquanto ocioso).
export const motoristaService = {
  async getMe(): Promise<MotoristaMeDto> {
    const { data } = await api.get(Endpoints.MOTORISTA_ME);
    return data.data;
  },

  // "Editar Perfil" — BR-PROF-001, carrega os dados já existentes do wizard.
  async getMyProfile(): Promise<DriverProfile> {
    const { data } = await api.get(Endpoints.MOTORISTA_ME_PROFILE);
    return data.data;
  },

  async updateMyProfile(payload: UpdateDriverProfilePayload): Promise<DriverProfile> {
    const { data } = await api.patch(Endpoints.MOTORISTA_ME_PROFILE, payload);
    return data.data;
  },

  async updateMyPhoto(photoBase64: string): Promise<{ profilePhotoUrl: string; photoUpdatedAt: string; sizeBytes: number }> {
    const { data } = await api.post(Endpoints.MOTORISTA_ME_PROFILE_PHOTO, { photoBase64 });
    return data.data;
  },

  async deleteMyPhoto(): Promise<void> {
    await api.delete(Endpoints.MOTORISTA_ME_PROFILE_PHOTO);
  },

  // "Meu Perfil" — troca de telefone/e-mail (BR-PERFIL-004/005, achado de
  // auditoria: motorista não tinha a mesma proteção que o passageiro pro
  // mesmo tipo de dado sensível). Sem infra de SMS: o código vai por
  // e-mail (ao e-mail já cadastrado pra trocar telefone, ao e-mail novo
  // pra confirmar posse na troca de e-mail).
  async requestPhoneOtp(newPhone: string): Promise<{ sentTo: string }> {
    const { data } = await api.post(Endpoints.MOTORISTA_ME_PHONE_REQUEST_OTP, { newPhone });
    return data.data;
  },

  async confirmPhoneOtp(code: string): Promise<DriverProfile> {
    const { data } = await api.post(Endpoints.MOTORISTA_ME_PHONE_CONFIRM_OTP, { code });
    return data.data;
  },

  async requestEmailOtp(newEmail: string): Promise<{ sentTo: string }> {
    const { data } = await api.post(Endpoints.MOTORISTA_ME_EMAIL_REQUEST_OTP, { newEmail });
    return data.data;
  },

  async confirmEmailOtp(code: string): Promise<DriverProfile> {
    const { data } = await api.post(Endpoints.MOTORISTA_ME_EMAIL_CONFIRM_OTP, { code });
    return data.data;
  },
};
