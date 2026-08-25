import { api } from '@core/api/axios';
import { Endpoints, ActorBase } from '@core/api/endpoints';

export type PanicStatus = 'ATIVO' | 'RECONHECIDO' | 'ENCERRADO';

export interface PanicEvent {
  id: string;
  tenantId: string;
  motoristaId: string | null;
  motoristaNome: string | null;
  passageiroId: string | null;
  passageiroNome: string | null;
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

// Central SOS — tela compartilhada entre motorista e passageiro
// (SOSScreen/SOSHistoryScreen/ReportOccurrenceScreen/EmergencyContactsScreen).
// O backend tem um controller espelhado por perfil na mesma base de dados
// (security-driver.controller.ts / security-passenger.controller.ts) — só o
// prefixo da rota muda, por isso a factory em vez de um objeto fixo.
export function createSosService(base: ActorBase) {
  return {
    async trigger(lat: number, lng: number, observacoes?: string): Promise<PanicEvent> {
      const { data } = await api.post(Endpoints.SOS_TRIGGER(base), { lat, lng, observacoes });
      return data.data;
    },

    async updateLocation(panicId: string, lat: number, lng: number): Promise<void> {
      await api.patch(Endpoints.SOS_UPDATE_LOCATION(base, panicId), { lat, lng });
    },

    async active(): Promise<PanicEvent | null> {
      const { data } = await api.get(Endpoints.SOS_ACTIVE(base));
      return data.data;
    },

    async history(): Promise<PanicEvent[]> {
      const { data } = await api.get(Endpoints.SOS_HISTORY(base));
      return data.data ?? [];
    },

    async config(): Promise<SosConfig> {
      const { data } = await api.get(Endpoints.SOS_CONFIG(base));
      return data.data;
    },

    async listOccurrences(): Promise<Occurrence[]> {
      const { data } = await api.get(Endpoints.SOS_OCCURRENCES(base));
      return data.data ?? [];
    },

    async createOccurrence(payload: {
      tipo: OccurrenceType; descricao: string; lat?: number; lng?: number;
      fotos?: string[]; audios?: string[]; videos?: string[];
    }): Promise<Occurrence> {
      const { data } = await api.post(Endpoints.SOS_OCCURRENCES(base), payload);
      return data.data;
    },

    async listContacts(): Promise<EmergencyContact[]> {
      const { data } = await api.get(Endpoints.SOS_CONTACTS(base));
      return data.data ?? [];
    },

    async createContact(payload: { nome: string; parentesco: string; telefone: string }): Promise<EmergencyContact> {
      const { data } = await api.post(Endpoints.SOS_CONTACTS(base), payload);
      return data.data;
    },

    async updateContact(id: string, payload: Partial<{ nome: string; parentesco: string; telefone: string }>): Promise<EmergencyContact> {
      const { data } = await api.patch(Endpoints.SOS_CONTACT_BY_ID(base, id), payload);
      return data.data;
    },

    async removeContact(id: string): Promise<void> {
      await api.delete(Endpoints.SOS_CONTACT_BY_ID(base, id));
    },

    async securityTips(): Promise<SecurityTip[]> {
      const { data } = await api.get(Endpoints.SOS_SECURITY_TIPS(base));
      return data.data ?? [];
    },
  };
}
