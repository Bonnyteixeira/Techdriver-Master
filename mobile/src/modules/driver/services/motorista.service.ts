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
};
