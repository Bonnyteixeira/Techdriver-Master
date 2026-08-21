import { api } from '@core/api/axios';
import { Endpoints } from '@core/api/endpoints';

export type PanicStatus = 'ATIVO' | 'RECONHECIDO' | 'ENCERRADO';

export interface PanicEvent {
  id: string;
  tenantId: string;
  motoristaId: string;
  motoristaNome: string;
  corridaId: string | null;
  lat: number;
  lng: number;
  dataHora: string;
  status: PanicStatus;
  observacoes: string | null;
}

export type OccurrenceType =
  | 'ASSALTO' | 'TENTATIVA_ASSALTO' | 'AMEACA' | 'AGRESSAO' | 'ACIDENTE'
  | 'FURTO' | 'ROUBO' | 'DANO_VEICULO' | 'PROBLEMA_PASSAGEIRO' | 'PROBLEMA_MOTORISTA'
  | 'FRAUDE' | 'OUTROS';

export const OCCURRENCE_TYPE_LABEL: Record<OccurrenceType, string> = {
  ASSALTO: 'Assalto',
  TENTATIVA_ASSALTO: 'Tentativa de Assalto',
  AMEACA: 'Ameaça',
  AGRESSAO: 'Agressão',
  ACIDENTE: 'Acidente',
  FURTO: 'Furto',
  ROUBO: 'Roubo',
  DANO_VEICULO: 'Dano ao Veículo',
  PROBLEMA_PASSAGEIRO: 'Problema com Passageiro',
  PROBLEMA_MOTORISTA: 'Problema Mecânico',
  FRAUDE: 'Fraude',
  OUTROS: 'Outros',
};

export type OccurrenceStatus = 'ABERTA' | 'EM_ANALISE' | 'EM_TRATATIVA' | 'RESOLVIDA' | 'ARQUIVADA';

export interface Occurrence {
  id: string;
  numero: string;
  tipo: OccurrenceType;
  data: string;
  hora: string;
  descricao: string | null;
  status: OccurrenceStatus;
  createdAt: string;
}

export interface EmergencyContact {
  id: string;
  nome: string;
  parentesco: string;
  telefone: string;
  createdAt: string;
}

export type SecurityTipCategoria = 'DICA' | 'BOA_PRATICA' | 'PROCEDIMENTO';

export interface SecurityTip {
  id: string;
  titulo: string;
  conteudo: string;
  categoria: SecurityTipCategoria;
}

export interface SosConfig {
  telefoneCentral: string | null;
  whatsappCentral: string | null;
  maxContatosEmergencia: number;
}

export const sosService = {
  async trigger(lat: number, lng: number, observacoes?: string): Promise<PanicEvent> {
    const { data } = await api.post(Endpoints.SOS_TRIGGER, { lat, lng, observacoes });
    return data.data;
  },

  async updateLocation(panicId: string, lat: number, lng: number): Promise<void> {
    await api.patch(Endpoints.SOS_UPDATE_LOCATION(panicId), { lat, lng });
  },

  async active(): Promise<PanicEvent | null> {
    const { data } = await api.get(Endpoints.SOS_ACTIVE);
    return data.data;
  },

  async history(): Promise<PanicEvent[]> {
    const { data } = await api.get(Endpoints.SOS_HISTORY);
    return data.data ?? [];
  },

  async config(): Promise<SosConfig> {
    const { data } = await api.get(Endpoints.SOS_CONFIG);
    return data.data;
  },

  async listOccurrences(): Promise<Occurrence[]> {
    const { data } = await api.get(Endpoints.SOS_OCCURRENCES);
    return data.data ?? [];
  },

  async createOccurrence(payload: {
    tipo: OccurrenceType; descricao: string; lat?: number; lng?: number;
    fotos?: string[]; audios?: string[]; videos?: string[];
  }): Promise<Occurrence> {
    const { data } = await api.post(Endpoints.SOS_OCCURRENCES, payload);
    return data.data;
  },

  async listContacts(): Promise<EmergencyContact[]> {
    const { data } = await api.get(Endpoints.SOS_CONTACTS);
    return data.data ?? [];
  },

  async createContact(payload: { nome: string; parentesco: string; telefone: string }): Promise<EmergencyContact> {
    const { data } = await api.post(Endpoints.SOS_CONTACTS, payload);
    return data.data;
  },

  async updateContact(id: string, payload: Partial<{ nome: string; parentesco: string; telefone: string }>): Promise<EmergencyContact> {
    const { data } = await api.patch(Endpoints.SOS_CONTACT_BY_ID(id), payload);
    return data.data;
  },

  async removeContact(id: string): Promise<void> {
    await api.delete(Endpoints.SOS_CONTACT_BY_ID(id));
  },

  async securityTips(): Promise<SecurityTip[]> {
    const { data } = await api.get(Endpoints.SOS_SECURITY_TIPS);
    return data.data ?? [];
  },
};
