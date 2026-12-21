import { api } from '@core/api/axios';
import { Endpoints } from '@core/api/endpoints';

/** Serviço personalizado da franquia, com o que o motorista já aceita oferecer. */
export interface MeuServicoDisponivel {
  id: string;
  nome: string;
  descricao: string | null;
  icone: string;
  cor: string;
  /** Preço fixo em reais que o passageiro paga a mais pelo serviço. */
  valor: number;
  aceito: boolean;
}

export const meusServicosService = {
  async listar(): Promise<MeuServicoDisponivel[]> {
    const { data } = await api.get(Endpoints.MOTORISTA_ME_SERVICOS_DISPONIVEIS);
    return data.data as MeuServicoDisponivel[];
  },

  /** Lista COMPLETA dos serviços aceitos (o que não vier é desligado). */
  async salvar(servicoIds: string[]): Promise<MeuServicoDisponivel[]> {
    const { data } = await api.put(Endpoints.MOTORISTA_ME_SERVICOS, { servicoIds });
    return data.data as MeuServicoDisponivel[];
  },
};
